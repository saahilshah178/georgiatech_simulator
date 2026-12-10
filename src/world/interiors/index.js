import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { esc } from '../../ui/html.js';
import { ChunkBuilder, KIND } from '../facade/mesh.js';
import { interiorSlots, patchFacadeShader } from '../facade/shader.js';
import { groundCuts } from '../ground.js';
import { buildInterior } from './build.js';

// Walkable interiors: the rooms prepared at boot (prepare.js), drawn when the camera comes near.
//
// Each interior is two meshes (opaque + glass) built the first time the camera comes within reach,
// shown inside SHOW metres and hidden beyond HIDE. Showing one flips its slot in the building
// shader (the glass of its outer walls and the leaves of its doors open up), cuts the ground away
// under its floor and shows the meshes; hidden, the building looks exactly as it always did.
// Also tracks which room the player is in: `room` / `current`, the `player:interior` event.

const SHOW = { desktop: 110, low: 60 };
const HIDE = { desktop: 130, low: 75 };
const _day = new THREE.Color(), _night = new THREE.Color();

export function createInteriors(world, list, { lowres = false } = {}) {
  const uIndoor = { value: new THREE.Color(1, 1, 1) };
  const indoorLight = (shader) => {
    shader.uniforms.uIndoorLight = uIndoor;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uIndoorLight;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // rooms are lit from inside: an even fill (daylight by day, lamps at night), tops a little
          // brighter than sides and undersides a little darker, so boxes still read as boxes
          vec3 n = normalize(vWNrm);
          float k = 0.84 + 0.16 * n.y + 0.06 * n.x - 0.03 * n.z;
          reflectedLight.directDiffuse = vec3(0.0);
          reflectedLight.indirectDiffuse = diffuseColor.rgb * uIndoorLight * k;
        }`
      );
  };
  const opaque = new THREE.MeshLambertMaterial({ vertexColors: true });
  opaque.onBeforeCompile = (shader) => {
    patchFacadeShader(shader, world.buildingUniforms);
    indoorLight(shader);
  };
  opaque.customProgramCacheKey = () => 'interior';
  const glass = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  glass.onBeforeCompile = (shader) => {
    patchFacadeShader(shader, world.buildingUniforms);
    // seen from inside, the glass reflects as it does from outside; little at a glance, more at a slant
    shader.fragmentShader = shader.fragmentShader
      .replace('vec3 vW = normalize(cameraPosition - vWPos);', 'vec3 vW = normalize(cameraPosition - vWPos);\n    if (dot(nW, vW) < 0.0) nW = -nW;')
      .replace(
        '#include <emissivemap_fragment>',
        `{
          float fr = 1.0 - abs(dot(normalize(vWNrm), normalize(cameraPosition - vWPos)));
          diffuseColor.a = mix(0.1, 0.6, fr * fr * fr);
        }
        #include <emissivemap_fragment>`
      );
  };
  glass.customProgramCacheKey = () => 'interior-glass';
  // one draw: three draws a double-sided transparent mesh twice (back faces, then front) otherwise
  glass.forceSinglePass = true;

  const group = new THREE.Group();
  group.name = 'interiors';
  world.scene.add(group);
  const showR = lowres ? SHOW.low : SHOW.desktop, hideR = lowres ? HIDE.low : HIDE.desktop;

  // compile both programs now, off a tiny stand-in, so the first room that comes near does not stall a frame
  {
    const cb = new ChunkBuilder();
    cb.box(0, -1e4, 0, 0.1, 0.1, 0.1, new THREE.Color(), 0, 0, KIND.SOLID);
    const g = new THREE.Group();
    g.add(cb.build(opaque), cb.build(glass));
    world.renderer.compileAsync?.(g, world.camera, world.scene).catch(() => {}).finally(() => g.traverse((o) => o.geometry?.dispose()));
  }

  const build = (I) => {
    const t0 = performance.now();
    const { opaque: ob, glass: gb } = buildInterior(I, { lowres });
    I.meshes = [ob.build(opaque), gb.build(glass)].filter(Boolean);
    for (const m of I.meshes) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.visible = false;
      group.add(m);
    }
    I.tris = I.meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0);
    I.buildMs = performance.now() - t0;
  };
  const free = (I) => {
    for (const m of I.meshes || []) {
      group.remove(m);
      m.geometry.dispose();
    }
    I.meshes = null;
  };
  const show = (I, on) => {
    if (on && !I.meshes) build(I);
    I.shown = on;
    for (const m of I.meshes || []) m.visible = on;
    interiorSlots[I.slot - 1].set(on ? 1 : 0, I.floorY - 0.05, I.ceilY + 0.05, 0);
    const c = I.cut;
    groundCuts.uCutA.value[I.slot - 1].set(c.cx, c.cz, c.ax, c.az);
    groundCuts.uCutB.value[I.slot - 1].set(c.hl, c.hw, c.y, on ? 1 : 0);
  };
  for (const I of list) show(I, false);

  const sys = {
    list,
    group,
    /** the interior the player is in (also `room`, for the camera), the area of it (main room or a wing) and its name */
    current: null,
    room: null,
    area: null,
    name: '',
    /** true / false: show every interior regardless of distance (dev viewer); null: by distance */
    forced: null,
    _t: 0,
    update(dt) {
      const cam = world.camera.position;
      const p = world.player;
      // where the player is: every frame, a handful of point-in-room tests
      let cur = null;
      if (p) for (const I of list) if (I.collider.inRoom(p.pos.x, p.pos.z, p.pos.y)) cur = I;
      const ca = cur ? cur.areas[cur.collider.areaAt(p.pos.x, p.pos.z)?.index ?? 0] : null;
      if (cur !== sys.current || ca !== sys.area) {
        const prev = sys.current, was = sys.name;
        sys.current = cur;
        sys.room = cur;
        sys.area = ca;
        sys.name = ca ? ca.name : '';
        if (prev && prev !== cur) bus.emit('player:interior', { id: prev.id, name: was, inside: false });
        if (cur) {
          bus.emit('player:interior', { id: cur.id, name: sys.name, inside: true });
          if (prev !== cur) bus.emit('hint', { text: `🚪 <b>${esc(sys.name)}</b>`, time: 2.2 });
        }
      }
      sys._t -= dt;
      if (sys._t > 0 && !(cur && !cur.shown)) return;
      sys._t = 0.25;
      for (const I of list) {
        const d = Math.hypot(cam.x - I.x, cam.z - I.z) - I.radius;
        let on = I.shown ? d < hideR : d < showR;
        if (I === cur) on = true;
        if (sys.forced !== null) on = sys.forced;
        if (on !== I.shown) show(I, on);
        // build a little ahead of need; on a phone give the memory back once well away
        if (!on && !I.meshes && d < showR * 1.5 && !lowres) build(I);
        if (!on && I.meshes && lowres && d > hideR * 2) free(I);
      }
      const night = world.sky ? world.sky.night : 0;
      for (const I of list) {
        if (!I.shown) continue;
        const L = I.spec.finish?.light || {};
        _day.set(L.day || '#f2efe8').multiplyScalar(L.dayK ?? 1.05);
        _night.set(L.night || '#ffd29a').multiplyScalar(L.nightK ?? 0.8);
        uIndoor.value.copy(_day).lerp(_night, night);
        break;
      }
    },
    /** Show every interior (true), hide them all (false) or go by distance (null), now. */
    force(on) {
      sys.forced = on;
      sys._t = 0;
      sys.update(0);
    },
  };
  return sys;
}
