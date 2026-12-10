// Dev-only building viewer: loads the map, terrain and buildings (no gameplay) and renders named
// buildings from fixed angles into one contact sheet. Driven by tools/portrait.cjs; not part of the
// production build (vite only bundles index.html).
import * as THREE from 'three';
import { loadCampusData } from '../world/data.js';
import { Terrain } from '../world/terrain.js';
import { Collision } from '../world/collision.js';
import { Dynamics } from '../world/dynamics.js';
import { createGroundMaterial } from '../world/ground.js';
import { createBuildings } from '../world/buildings.js';
import { assignDoors, loadDoorData } from '../world/doors.js';
import { loadSurfaceData } from '../world/surfaces.js';
import { applyAuthoredMassing, authoredFor } from '../world/facade/authored.js';
import { createLandmarks } from '../world/landmarks/index.js';
import { Sky } from '../world/sky.js';
import { createBuildingSigns } from '../world/buildingSigns.js';
import { prepareInteriors } from '../world/interiors/prepare.js';
import { createInteriors } from '../world/interiors/index.js';

const params = new URLSearchParams(location.search);
const msg = document.getElementById('msg');
const canvas = document.getElementById('gl');
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));

const TW = parseInt(params.get('tw') || '640', 10), TH = parseInt(params.get('th') || '440', 10);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(TW, TH);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.onShaderError = (gl, program, vs, fs) => {
  const log = `${gl.getProgramInfoLog(program)}\n${gl.getShaderInfoLog(vs)}\n${gl.getShaderInfoLog(fs)}`;
  errors.push(`shader: ${log}`);
  console.error(log);
};

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, TW / TH, 0.5, 6000);

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function boot() {
  const data = await loadCampusData(() => {});
  // path paving (brick, concrete) as the game has it
  await loadSurfaceData(data);
  await loadDoorData(data);
  const terrain = new Terrain(data.meta, data.heights);
  applyAuthoredMassing(data, terrain);
  assignDoors(data);
  const collision = new Collision(terrain, data.bounds);
  for (const b of data.buildings) collision.addBuilding(b);
  data.interiors = prepareInteriors(data, terrain, collision);
  const world = {
    data, meta: data.meta, bounds: data.bounds, buildings: data.buildings, terrain, collision, dynamics: new Dynamics(),
    scene, camera, renderer, canvas, params, isMobile: false,
    time: { elapsed: 0, dt: 0, hour: 15.5, dayLength: 0, frame: 0, scale: 1 },
    settings: { shadows: true, cycle: false },
  };
  let groundMat;
  try {
    groundMat = createGroundMaterial(data, terrain, renderer, true).material;
  } catch (err) {
    errors.push(`ground: ${err.message}`);
    groundMat = new THREE.MeshLambertMaterial({ color: '#8f9c7d' });
  }
  scene.add(terrain.buildMesh(groundMat));
  const sky = new Sky(scene, renderer, { shadows: true, shadowMapSize: 2048, shadowRange: 260 });
  scene.fog.near = 900;
  scene.fog.far = 5000;
  world.sky = sky;

  let built = null;
  let landmarks = null;
  let interiors = null;
  const build = (cx, cz, radius) => {
    if (built) {
      scene.remove(built.group);
      built.group.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const subset = radius > 0 ? data.buildings.filter((b) => Math.hypot(b.x - cx, b.z - cz) < radius + b.radius) : data.buildings;
    built = createBuildings({ ...data, buildings: subset }, { terrain, anisotropy: renderer.capabilities.getMaxAnisotropy() });
    built.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(built.group);
    world.buildingUniforms = built.uniforms;
    interiors ||= createInteriors(world, data.interiors);
  };
  if (params.get('landmarks') !== '0') {
    try {
      landmarks = await createLandmarks(world);
    } catch (err) {
      errors.push(`landmarks: ${err.message}`);
    }
  }

  try {
    const bs = createBuildingSigns(world);
    window.__signs = bs ? bs.signs : [];
  } catch (err) {
    errors.push(`signs: ${err.message}`);
  }

  const find = (q) => {
    const nq = norm(q);
    const named = data.buildings.filter((b) => b.name && !b.partOf);
    let hits = named.filter((b) => norm(b.name) === nq);
    if (!hits.length) hits = named.filter((b) => norm(b.name).includes(nq));
    if (hits.length > 1) {
      // several different names matched: keep the shortest name (closest match), all footprints of it
      const best = hits.map((b) => b.name).sort((a, b) => a.length - b.length)[0];
      hits = hits.filter((b) => b.name === best);
    }
    return hits;
  };

  const setHour = (h) => {
    sky.setHour(h);
    world.time.hour = h;
    if (world.buildingUniforms) world.buildingUniforms.uNight.value = sky.night;
  };

  // near: a cutaway (the plan view clips everything above the room's ceiling)
  const renderView = (cam, target, fov = 40, near = 0.5) => {
    camera.fov = fov;
    camera.aspect = TW / TH;
    camera.near = near;
    camera.position.set(cam[0], cam[1], cam[2]);
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
    sky.update(0, new THREE.Vector3(target[0], target[1], target[2]), 0);
    if (world.buildingUniforms) world.buildingUniforms.uNight.value = sky.night;
    if (interiors) {
      interiors._t = 0;
      interiors.update(0);
    }
    renderer.render(scene, camera);
  };

  /**
   * Render a contact sheet. spec: { name } or { at: [x, z], r }, plus views (default S,E,N,W,aerial,top),
   * hour, context (metres of surroundings to build), cols, elev (degrees), dist (multiplier), custom: [{cam, target, fov, label}]
   */
  const sheet = async (spec) => {
    let cx, cz, r, top, ground, label, info = null;
    if (spec.name) {
      const hits = find(spec.name);
      if (!hits.length) return { error: `no building matching "${spec.name}"` };
      const all = hits.concat(data.buildings.filter((b) => b.partOf && hits.includes(b.partOf)));
      // frame what is drawn: a footprint rebuilt from parts keeps its hidden placeholder outline
      const seen = all.filter((b) => !b.hidden);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      top = -Infinity;
      ground = Infinity;
      for (const b of seen.length ? seen : all) {
        minX = Math.min(minX, b.minX); maxX = Math.max(maxX, b.maxX);
        minZ = Math.min(minZ, b.minZ); maxZ = Math.max(maxZ, b.maxZ);
        top = Math.max(top, b.top + (b.roofApex || 0));
        ground = Math.min(ground, b.ground);
      }
      cx = (minX + maxX) / 2; cz = (minZ + maxZ) / 2;
      r = Math.max(8, 0.5 * Math.hypot(maxX - minX, maxZ - minZ));
      label = hits[0].name;
      info = {
        name: hits[0].name, footprints: hits.length, parts: all.length - hits.length, centre: [+cx.toFixed(1), +cz.toFixed(1)],
        bbox: [minX, minZ, maxX, maxZ].map((v) => +v.toFixed(1)), height: +(top - ground).toFixed(1), ground: +ground.toFixed(1),
        style: hits[0].look ? hits[0].look.style : null, authored: !!authoredFor(hits[0]),
        ids: hits.map((b) => b.id),
      };
    } else {
      [cx, cz] = spec.at;
      r = spec.r || 40;
      ground = terrain.heightAt(cx, cz);
      top = ground + (spec.h || 20);
      label = `(${cx}, ${cz})`;
    }
    build(cx, cz, spec.context ?? 220);
    // walkable interiors: shown as in the game (by distance), or forced on / off
    interiors.forced = spec.interior === undefined ? null : !!spec.interior;
    if (spec.name && info) info.style = find(spec.name)[0].look?.style ?? null;
    setHour(spec.hour ?? 15.5);
    const H = top - ground;
    const mid = ground + H * 0.45;
    const elev = ((spec.elev ?? 16) * Math.PI) / 180;
    const dist = (Math.max(r, H * 0.9) / Math.tan((40 * Math.PI) / 360)) * 1.18 * (spec.dist ?? 1);
    const dirs = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0], NE: [0.707, -0.707], SE: [0.707, 0.707], SW: [-0.707, 0.707], NW: [-0.707, -0.707] };
    const views = [];
    for (const v of spec.views || ['S', 'E', 'N', 'W', 'aerial', 'top']) {
      if (dirs[v]) {
        const [dx, dz] = dirs[v];
        const d = dist * Math.cos(elev);
        views.push({ label: `from ${v}`, cam: [cx + dx * d, mid + dist * Math.sin(elev), cz + dz * d], target: [cx, mid, cz] });
      } else if (v === 'aerial') {
        const e = (42 * Math.PI) / 180, d = dist * 1.05;
        views.push({ label: 'aerial from SW', cam: [cx - 0.707 * d * Math.cos(e), mid + d * Math.sin(e), cz + 0.707 * d * Math.cos(e)], target: [cx, mid, cz] });
      } else if (v === 'top') {
        views.push({ label: 'top (north up)', cam: [cx, top + dist * 1.05, cz + 0.01], target: [cx, ground, cz] });
      } else if (v === 'plan') {
        // the nearest interior from above, cut away just under its ceiling
        let I = null;
        for (const o of data.interiors) if (!I || Math.hypot(o.x - cx, o.z - cz) < Math.hypot(I.x - cx, I.z - cz)) I = o;
        if (I) {
          const h = (I.radius * 1.15) / Math.tan((40 * Math.PI) / 360);
          views.push({ label: `plan · ${I.name}`, cam: [I.x, I.ceilY - 0.4 + h, I.z + 0.01], target: [I.x, I.floorY, I.z], near: h, interior: true });
        }
      }
    }
    for (const c of spec.custom || []) {
      // heights over the ground, or over the floor of a walkable interior
      const gnd = (x, z) => data.interiors.find((I) => I.collider.inRing(x, z))?.floorY ?? terrain.heightAt(x, z);
      const g0 = gnd(c.cam[0], c.cam[2]), g1 = gnd(c.target[0], c.target[2]);
      views.push({ label: c.label || 'custom', cam: [c.cam[0], g0 + c.cam[1], c.cam[2]], target: [c.target[0], g1 + c.target[1], c.target[2]], fov: c.fov });
    }
    const cols = spec.cols || Math.min(3, views.length);
    const rows = Math.ceil(views.length / cols);
    const out = document.createElement('canvas');
    out.width = cols * TW;
    out.height = rows * TH;
    const g = out.getContext('2d');
    views.forEach((v, i) => {
      if (v.interior) interiors.forced = true;
      renderView(v.cam, v.target, v.fov || 40, v.near || 0.5);
      if (v.interior) interiors.forced = spec.interior === undefined ? null : !!spec.interior;
      const x = (i % cols) * TW, y = Math.floor(i / cols) * TH;
      g.drawImage(canvas, x, y);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(x, y, g.measureText(v.label).width + 76, 22);
      g.fillStyle = '#fff';
      g.font = '14px system-ui, sans-serif';
      g.fillText(v.label, x + 6, y + 16);
    });
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, out.height - 22, out.width, 22);
    g.fillStyle = '#fff';
    g.fillText(`${label}   centre (${cx.toFixed(0)}, ${cz.toFixed(0)})   r ${r.toFixed(0)} m   height ${H.toFixed(1)} m   +x east, +z south`, 6, out.height - 6);
    return { image: out.toDataURL('image/jpeg', spec.quality ?? 0.88), info, errors: errors.splice(0) };
  };

  window.__viewer = { sheet, find, data, world, errors, build, renderView, setHour, interiors: () => interiors };
  msg.textContent = '';
  document.title = 'viewer ready';
}

boot().catch((err) => {
  errors.push(String(err && err.stack || err));
  msg.textContent = String(err && err.stack || err);
  window.__viewer = { error: String(err && err.stack || err), errors };
  document.title = 'viewer failed';
});
