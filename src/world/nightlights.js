import * as THREE from 'three';

// Pools of light under street lamps and in front of headlights after dark, without real lights.
//  - Street / path lamps (world.landmarks.lampPools) and the lights over doors (world.doorLights)
//    are baked once into a low-resolution light map
//    over the whole map (one RG8 texture, ~1.6 m per texel; G holds the tree contact shade).
//  - Headlights: the HEADS vehicles nearest the camera (plus the player's ride) are passed as a small
//    uniform array and evaluated as soft cones.
// Ground, road and building shaders include NIGHT_LIGHT_GLSL and add nightLight(worldPos) to their light.

const HEADS = 10;
const TEXEL = 1.6; // metres per light-map texel
const VEHICLE_MODES = new Set(['scooter', 'bike', 'wreck', 'car']);

const blank = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat);
blank.needsUpdate = true;

/** Shared uniforms; materials built before the system exists hold these same objects. */
export const nightUniforms = {
  uLampMap: { value: blank },
  uLampRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // x0, z0, 1/width, 1/depth
  uLampNight: { value: 0 },
  uHeads: { value: Array.from({ length: HEADS }, () => new THREE.Vector4()) },
};

export const NIGHT_LIGHT_GLSL = /* glsl */ `
  uniform sampler2D uLampMap;
  uniform vec4 uLampRect;
  uniform float uLampNight;
  uniform vec4 uHeads[${HEADS}];
  float groundShade(vec3 p) { return texture2D(uLampMap, (p.xz - uLampRect.xy) * uLampRect.zw).g; }
  // Light (linear RGB, roughly irradiance) falling on a surface at world position p.
  vec3 nightLight(vec3 p) {
    if (uLampNight < 0.01) return vec3(0.0);
    vec2 uv = (p.xz - uLampRect.xy) * uLampRect.zw;
    float lamp = texture2D(uLampMap, uv).r;
    vec3 c = vec3(1.0, 0.72, 0.4) * (lamp * lamp * 1.6 + lamp * 0.25);
    float hl = 0.0;
    for (int i = 0; i < ${HEADS}; i++) {
      vec4 h = uHeads[i];
      float k = length(h.zw);
      if (k < 0.001) continue;
      vec2 d = p.xz - h.xy;
      vec2 f = h.zw / k;
      float along = dot(d, f);
      float side = abs(d.x * f.y - d.y * f.x);
      float cone = 1.0 - smoothstep(0.1 * along + 0.2, 0.36 * along + 1.4, side);
      float reach = smoothstep(0.3, 4.0, along) * (1.0 - smoothstep(3.0, 24.0, along));
      hl += cone * reach * k;
    }
    c += vec3(0.95, 0.95, 1.0) * hl * 0.9;
    return c * uLampNight;
  }`;

/** Patch a Lambert material's shader so its surfaces receive the night lights. `scale` is a GLSL expression. */
export function injectNightLight(shader, worldPosExpr, scale = '1.0') {
  Object.assign(shader.uniforms, nightUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${NIGHT_LIGHT_GLSL}`)
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * nightLight(${worldPosExpr}) * (${scale});`
    );
}

/** Add a smooth bell (1 - r²)² of the given strength around (x, z) into channel `ch` of an accumulator. */
function splat(acc, w, d, x, z, radius, strength, ch, B) {
  const cx = (x - B.minX) / TEXEL, cz = (z - B.minZ) / TEXEL, rr = radius / TEXEL;
  const x0 = Math.max(0, Math.floor(cx - rr)), x1 = Math.min(w - 1, Math.ceil(cx + rr));
  const z0 = Math.max(0, Math.floor(cz - rr)), z1 = Math.min(d - 1, Math.ceil(cz + rr));
  for (let pz = z0; pz <= z1; pz++) {
    for (let px = x0; px <= x1; px++) {
      const dx = (px + 0.5 - cx) / rr, dz = (pz + 0.5 - cz) / rr;
      const q = 1 - (dx * dx + dz * dz);
      if (q > 0) acc[(pz * w + px) * 2 + ch] += q * q * strength;
    }
  }
}

// R: lamp light, G: soft contact shade under tree canopies (read by the ground shader in daylight too)
function bakeGroundMap(world) {
  const B = world.bounds;
  const w = Math.ceil((B.maxX - B.minX) / TEXEL);
  const d = Math.ceil((B.maxZ - B.minZ) / TEXEL);
  const acc = new Float32Array(w * d * 2);
  const pools = world.landmarks?.lampPools || [];
  for (let i = 0; i < pools.length; i += 4) splat(acc, w, d, pools[i], pools[i + 2], pools[i + 3] * 1.35, 0.75, 0, B);
  // the lights over doors (world/buildings.js): smaller and dimmer than a lamp post's
  const doors = world.doorLights || [];
  for (let i = 0; i < doors.length; i += 4) splat(acc, w, d, doors[i], doors[i + 2], doors[i + 3], 0.45, 0, B);
  for (const t of world.vegetation?.trees || []) splat(acc, w, d, t.x, t.z, (t.type === 1 ? 2.4 : 3.6) * t.s, 0.8, 1, B);
  const data = new Uint8Array(w * d * 2);
  for (let i = 0; i < acc.length; i++) data[i] = Math.round(255 * (1 - Math.exp(-acc[i] * 1.4)));
  const tex = new THREE.DataTexture(data, w, d, THREE.RGFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  nightUniforms.uLampMap.value = tex;
  nightUniforms.uLampRect.value.set(B.minX, B.minZ, 1 / (w * TEXEL), 1 / (d * TEXEL));
}

export function createNightLights(world) {
  bakeGroundMap(world);

  const heads = nightUniforms.uHeads.value;
  const bestD = new Float32Array(HEADS);
  const bestV = new Array(HEADS).fill(null);

  return {
    update(dt, w) {
      const night = w.sky ? w.sky.night : 0;
      nightUniforms.uLampNight.value = night;
      if (w.buildingUniforms?.uTime) w.buildingUniforms.uTime.value = w.time.elapsed; // flickering TVs
      for (let i = 0; i < HEADS; i++) heads[i].set(0, 0, 0, 0);
      if (night < 0.01) return;
      const cam = w.camera.position;
      let slot = 0;
      // the player's own ride always gets a beam
      const p = w.player;
      if (p && VEHICLE_MODES.has(p.modeName)) {
        const s = Math.sin(p.heading), c = Math.cos(p.heading);
        heads[slot++].set(p.pos.x + s * 0.8, p.pos.z + c * 0.8, s, c);
      }
      // nearest traffic within 160 m of the camera (insertion into a small sorted list, no allocation)
      const vs = w.traffic?.vehicles;
      if (vs) {
        const room = HEADS - slot;
        let n = 0;
        for (let i = 0; i < vs.length; i++) {
          const v = vs[i];
          const dd = (v.x - cam.x) * (v.x - cam.x) + (v.z - cam.z) * (v.z - cam.z);
          if (dd > 25600 || (n === room && dd >= bestD[n - 1])) continue;
          let j = n < room ? n++ : n - 1;
          while (j > 0 && bestD[j - 1] > dd) {
            bestD[j] = bestD[j - 1];
            bestV[j] = bestV[j - 1];
            j--;
          }
          bestD[j] = dd;
          bestV[j] = v;
        }
        for (let i = 0; i < n; i++) {
          const v = bestV[i];
          const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
          const front = (v.hz || 2.2) + 0.3;
          heads[slot++].set(v.x + s * front, v.z + c * front, s, c);
          bestV[i] = null;
        }
      }
    },
  };
}
