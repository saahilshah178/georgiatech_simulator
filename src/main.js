import * as THREE from 'three';
import { bus } from './core/events.js';
import { attachInput, input } from './core/input.js';
import { Quality } from './core/quality.js';
import { loadCampusData } from './world/data.js';
import { Terrain } from './world/terrain.js';
import { Collision } from './world/collision.js';
import { Dynamics } from './world/dynamics.js';
import { createGroundMaterial } from './world/ground.js';
import { loadSurfaceData } from './world/surfaces.js'; // ground surfaces: OSM surface / bike-lane tags
import { createBuildings } from './world/buildings.js';
import { prepareInteriors } from './world/interiors/prepare.js';
import { assignDoors, loadDoorData } from './world/doors.js';
import { applyAuthoredMassing } from './world/facade/authored.js';
import { createRoads } from './world/roads.js';
import { createVegetation } from './world/vegetation.js';
import { buildGraphs } from './world/graph.js';
import { createStreetSigns } from './world/signs.js';
import { Sky } from './world/sky.js';
import { createPost } from './world/post.js';
import { loadResume } from './game/resume.js';
import { Player } from './player/player.js';
import { ChaseCamera } from './player/camera.js';
import { registerModes } from './player/modes/index.js';
import { createSystems } from './systems.js';
import { Hud } from './ui/hud.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 1000);

async function boot() {
  const hud = new Hud(document.getElementById('ui'));
  hud.setLoading(0.02, 'Waking up Buzz');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance', stencil: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 5200);

  const data = await loadCampusData((p, msg) => hud.setLoading(p, msg));
  await loadSurfaceData(data); // ground surfaces: tags from public/data/surfaces.json onto data.roads / data.paths
  await loadDoorData(data); // mapped entrances and the furniture round them, from public/data/doors.json
  hud.setLoading(0.35, 'Grading The Hill');
  await nextFrame();

  const terrain = new Terrain(data.meta, data.heights);
  applyAuthoredMassing(data, terrain);
  assignDoors(data);
  const collision = new Collision(terrain, data.bounds);
  const dynamics = new Dynamics();
  for (const b of data.buildings) collision.addBuilding(b);
  // walkable interiors: their rooms, doorways and furniture go into collision; their doors and glass
  // into the buildings meshed below
  data.interiors = prepareInteriors(data, terrain, collision, { lowres: isMobile || params.has('lowres') });

  /** The shared world object handed to every system. */
  const world = {
    data,
    meta: data.meta,
    bounds: data.bounds,
    buildings: data.buildings,
    terrain,
    collision,
    dynamics,
    scene,
    camera,
    renderer,
    canvas,
    isMobile,
    params,
    time: { elapsed: 0, dt: 0, hour: 15.5, dayLength: 0, frame: 0, scale: 1 },
    player: null,
    cameraRig: null,
    sky: null,
    graph: null,
    hud,
    paused: false,
    started: false,
    settings: { shadows: !isMobile && params.get('shadows') !== '0', cycle: true },
    freeze: false, // debug: stop simulating + rendering (used by automated screenshots)
  };

  // returning player: same spot, same time of day
  world.resumed = loadResume(params, world.bounds);
  if (world.resumed) world.time.hour = world.resumed.hour;

  const ground = createGroundMaterial(data, terrain, renderer, isMobile || params.has('lowres'));
  scene.add(terrain.buildMesh(ground.material));
  scene.add(terrain.buildApron(new THREE.MeshLambertMaterial({ color: '#8f9c7d', side: THREE.DoubleSide })));
  world.groundCanvas = ground.canvas;
  hud.setLoading(0.5, 'Laying brick');
  await nextFrame();

  const buildings = createBuildings(data, { lowres: isMobile || params.has('lowres'), anisotropy: renderer.capabilities.getMaxAnisotropy(), terrain, collision });
  scene.add(buildings.group);
  world.buildingUniforms = buildings.uniforms;
  world.doorLights = buildings.doorLights;
  hud.setLoading(0.62, 'Paving Ferst Drive');
  await nextFrame();

  const roads = createRoads(data, terrain, collision);
  scene.add(roads.group);
  world.bridges = roads.bridges;
  world.graph = buildGraphs(data, terrain);
  const signs = createStreetSigns(world);
  if (signs) scene.add(signs);
  hud.setLoading(0.72, 'Planting trees');
  await nextFrame();

  const vegetation = createVegetation(data, terrain, collision);
  scene.add(vegetation.group);
  world.vegetation = vegetation;

  const sky = new Sky(scene, renderer, { shadows: world.settings.shadows, shadowMapSize: isMobile ? 1024 : 2048 });
  world.sky = sky;
  sky.setHour(world.time.hour);

  const player = new Player(world);
  world.player = player;
  const rig = new ChaseCamera(camera, world);
  world.cameraRig = rig;
  registerModes(player, world);

  // spawn on Tech Green facing the Campanile / Student Center
  const spawn = pickSpawn(world);
  player.teleport(spawn.x, spawn.z, spawn.heading, spawn.y ?? null);
  player.setMode('walk');

  hud.setLoading(0.82, 'Releasing students');
  await nextFrame();
  const systems = await createSystems(world);
  world.systems = systems;
  hud.attach(world);

  const quality = new Quality(renderer, {
    maxRatio: isMobile ? 1.25 : 1.75,
    startRatio: isMobile ? 1 : 1.25,
    onLow: () => {
      if (world.settings.shadows) {
        world.settings.shadows = false;
        sky.setShadows(false);
        bus.emit('toast', { text: 'Shadows off to keep things smooth', icon: '⚡' });
      }
    },
  });
  world.quality = quality;
  if (params.has('ratio')) {
    const r = parseFloat(params.get('ratio'));
    if (Number.isFinite(r)) {
      quality.auto = false;
      quality.minRatio = 0.25;
      quality.setRatio(r);
    }
  }

  // optional post-processing chain ({ render(), setSize(w, h) }); null = plain forward rendering
  world.post = createPost(world);
  const draw = () => {
    if (world.post) world.post.render();
    else renderer.render(scene, camera);
  };

  attachInput(canvas);
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    world.post?.setSize?.(window.innerWidth, window.innerHeight);
  });

  hud.setLoading(1, 'Ready');
  hud.showStart(() => {
    world.started = true;
    bus.emit('game:start', {});
  });

  /** Advance the simulation by dt seconds (no rendering). */
  function simulate(dt) {
    const t = world.time;
    t.dt = dt;
    t.elapsed += dt;
    t.frame++;
    if (world.started) player.update(dt);
    else {
      player.character.update(dt);
      player.syncVisual();
    }
    for (let i = 0; i < systems.length; i++) systems[i].update(dt, world);
    rig.update(dt, player);
    sky.update(dt, player.pos, t.elapsed);
    world.buildingUniforms.uNight.value = sky.night;
    vegetation.update(t.elapsed, camera.position);
    terrain.updateLod(camera.position);
    hud.update(dt, world);
    input.endFrame();
  }

  // expose for debugging / automated tests:
  //   __gt.step(n, dt)  run n fixed simulation steps instantly (deterministic, no rendering)
  //   __gt.input.press('KeyW') / release(...)  drive the controls
  //   __gt.world.freeze = true  stop the real-time loop (then call __gt.render() yourself)
  // (dev server and ?debug only: the public build keeps its internals to itself)
  if (import.meta.env.DEV || params.has('debug')) {
    window.__gt = {
      world, player, bus, input, THREE,
      step(n = 1, dt = 1 / 60) {
        for (let i = 0; i < n; i++) simulate(dt);
      },
      render() {
        draw();
      },
    };
  }

  let last = performance.now();
  function frame() {
    requestAnimationFrame(frame);
    if (world.freeze) {
      last = performance.now();
      return;
    }
    const now = performance.now();
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    quality.update(dt);
    if (world.paused) {
      // the world is frozen; whoever paused it (photo mode, a menu) may still move the camera
      world.pausedTick?.(dt);
      input.endFrame();
      draw();
      return;
    }
    simulate(dt * world.time.scale);
    draw();
  }
  frame();
}

function pickSpawn(world) {
  const p = world.params;
  // a spawn point in the link counts only if it is a real spot on the map
  const x = parseFloat(p.get('x'));
  const z = parseFloat(p.get('z'));
  const b = world.bounds;
  if (Number.isFinite(x) && Number.isFinite(z) && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) {
    const h = parseFloat(p.get('h'));
    return { x, z, heading: Number.isFinite(h) ? h : 0 };
  }
  const r = world.resumed;
  if (r) return { x: r.x, z: r.z, heading: r.h, y: world.collision.groundAt(r.x, r.z, r.y + 0.6) };
  const green = world.data.areas.find((a) => a.name === 'Tech Green');
  if (green) {
    let x = 0, z = 0;
    const n = green.ring.length / 2;
    for (let i = 0; i < n; i++) {
      x += green.ring[i * 2];
      z += green.ring[i * 2 + 1];
    }
    return { x: x / n, z: z / n, heading: Math.PI * 0.75 };
  }
  return { x: 0, z: 0, heading: 0 };
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('ui');
  el.innerHTML = `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#003057;color:#fff;font:16px system-ui;padding:24px;text-align:center">
    <div><h2>Couldn't start the simulator</h2><p data-err></p><p>WebGL 2 is required. Try a recent Chrome, Edge, Firefox or Safari.</p></div></div>`;
  // as text, never as markup: an error message can carry anything
  el.querySelector('[data-err]').textContent = String(err.message || err).slice(0, 300);
});
