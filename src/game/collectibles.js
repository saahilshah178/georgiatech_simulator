// ~70 spinning golden "T" tokens (a nod to stealing the T from Tech Tower). Placed
// deterministically from map data; one InstancedMesh for the letters + one for the glow halos.
// Spin and bob happen in the vertex shader, so nothing is updated per frame except a uniform.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { findArea, pointInArea, rng, roofPoint } from './geo.js';

const PICKUP_R = 1.8;
const HOVER = 1.3;

function tGeometry() {
  // a chunky serif-less T, 1.1 m tall, extruded
  const s = new THREE.Shape();
  const w = 0.9, h = 1.1, bar = 0.28, stem = 0.3;
  s.moveTo(-w / 2, h);
  s.lineTo(w / 2, h);
  s.lineTo(w / 2, h - bar);
  s.lineTo(stem / 2, h - bar);
  s.lineTo(stem / 2, 0);
  s.lineTo(-stem / 2, 0);
  s.lineTo(-stem / 2, h - bar);
  s.lineTo(-w / 2, h - bar);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
  g.translate(0, -h / 2, -0.08);
  return g;
}

/** Inject spin + bob (phase from the instance position) into a built-in material. */
function animate(material, uTime) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float tPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
        float tA = uTime * 2.2 + tPh;
        mat2 tRot = mat2(cos(tA), -sin(tA), sin(tA), cos(tA));
        objectNormal.xz = tRot * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.xz = tRot * transformed.xz;
        transformed.y += sin(uTime * 2.6 + tPh) * 0.16;`);
  };
}

export class Collectibles {
  constructor(world, progress) {
    this.world = world;
    this.progress = progress;
    this.uTime = { value: 0 };
    this.items = this._place(world);
    this.total = this.items.length;
    this.found = new Set(progress.data.tokens.filter((i) => i < this.total));

    const mat = new THREE.MeshStandardMaterial({ color: 0xeaaa00, emissive: 0x8a6400, emissiveIntensity: 0.9, metalness: 0.75, roughness: 0.28 });
    animate(mat, this.uTime);
    this.mesh = new THREE.InstancedMesh(tGeometry(), mat, this.total);
    this.mesh.frustumCulled = false;
    world.scene.add(this.mesh);

    // additive camera-facing glow quads
    const halo = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = instanceMatrix[1].y; // 0 when collected
          c.xy += position.xy * 2.6 * s * (0.92 + 0.08 * sin(uTime * 3.0 + instanceMatrix[3].x));
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.2);
          gl_FragColor = vec4(vec3(1.0, 0.78, 0.25) * a, a * 0.85);
        }`,
    });
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), halo, this.total);
    this.halo.frustumCulled = false;
    world.scene.add(this.halo);
    this._writeMatrices();
  }

  get count() {
    return this.found.size;
  }

  _writeMatrices() {
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.total; i++) {
      const it = this.items[i];
      const s = this.found.has(i) ? 0 : 1;
      m.makeScale(s, s, s).setPosition(it.x, it.y, it.z);
      this.mesh.setMatrixAt(i, m);
      this.halo.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
  }

  reset() {
    this.found.clear();
    this._writeMatrices();
    this.onChange?.(0, this.total);
  }

  /** Deterministic placement: walkways, lawns, the stadium, rooftops, and a few sky-high ones. */
  _place(world) {
    const rand = rng(1885);
    const col = world.collision;
    const out = [];
    const spaced = (x, z, y) => out.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 + (o.y - y) ** 2 > 18 * 18);
    const push = (x, z, y, kind) => {
      if (!isFinite(y) || !spaced(x, z, y)) return false;
      out.push({ x, y: y + HOVER, z, kind });
      return true;
    };
    const core = (x, z) => x > -720 && x < 520 && z > -620 && z < 520;

    // 1) walkways in the campus core (weighted by length)
    const walks = world.data.paths.filter((p) => ['footway', 'pedestrian', 'cycleway', 'path'].includes(p.kind) && !p.bridge);
    const ground = (x, z) => col.groundAt(x, z, world.terrain.heightAt(x, z) + 1.5);
    for (let tries = 0; out.length < 22 && tries < 600; tries++) {
      const w = walks[Math.floor(rand() * walks.length)];
      if (!w || w.pts.length < 4) continue;
      const i = Math.floor(rand() * (w.pts.length / 2 - 1)) * 2;
      const t = rand();
      const x = w.pts[i] + (w.pts[i + 2] - w.pts[i]) * t;
      const z = w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * t;
      if (!core(x, z) || col.buildingAt(x, z)) continue;
      push(x, z, ground(x, z), 'walkway');
    }
    // 2) named lawns
    const lawns = world.data.areas.filter((a) => a.kind === 'grass' && a.name && core(a.ring[0], a.ring[1]));
    const lawnList = lawns.length ? lawns : world.data.areas.filter((a) => a.kind === 'grass');
    for (let tries = 0, n = 0; n < 10 && tries < 200; tries++) {
      const a = lawnList[tries % lawnList.length];
      const p = a && pointInArea(a.ring, rand);
      if (p && !col.buildingAt(p.x, p.z) && push(p.x, p.z, ground(p.x, p.z), 'lawn')) n++;
    }
    // 3) inside Bobby Dodd Stadium (on the field and in the stands)
    const stadium = findArea(world, 'Bobby Dodd Stadium');
    if (stadium) {
      for (let tries = 0, n = 0; n < 5 && tries < 100; tries++) {
        const p = pointInArea(stadium.ring, rand);
        if (p && push(p.x, p.z, col.groundAt(p.x, p.z, Infinity), 'stadium')) n++;
      }
    }
    // 4) rooftops of named campus buildings (swing targets)
    const roofs = world.data.buildings.filter((b) => b.name && !b.hidden && b.height >= 10 && b.area > 300 && core(b.x, b.z));
    shuffle(roofs, rand);
    for (let i = 0, n = 0; n < 25 && i < roofs.length; i++) {
      const r = roofPoint(world, roofs[i]);
      if (r.y > world.terrain.heightAt(r.x, r.z) + 6 && push(r.x, r.z, r.y, 'roof')) n++;
    }
    // 5) sky-high in Midtown
    const towers = world.data.buildings.filter((b) => !b.hidden && b.height > 100 && b.x > 600 && b.area > 300).sort((a, b) => b.height - a.height);
    for (let i = 0, n = 0; n < 5 && i < towers.length; i++) {
      const r = roofPoint(world, towers[i]);
      if (push(r.x, r.z, r.y, 'sky')) n++;
    }
    // top up to 70 with more walkway tokens anywhere on the map
    for (let tries = 0; out.length < 70 && tries < 800; tries++) {
      const w = walks[Math.floor(rand() * walks.length)];
      if (!w) break;
      const x = w.pts[0], z = w.pts[1];
      if (!col.buildingAt(x, z)) push(x, z, ground(x, z), 'walkway');
    }
    return out;
  }

  update(dt, world) {
    this.uTime.value = world.time.elapsed;
    if (!world.started) return;
    const p = world.player.pos;
    const py = p.y + 0.9;
    for (let i = 0; i < this.total; i++) {
      const it = this.items[i];
      const dx = it.x - p.x, dz = it.z - p.z;
      if (dx * dx + dz * dz > PICKUP_R * PICKUP_R) continue;
      const dy = it.y - py;
      if (dy * dy > 2.2 * 2.2 || this.found.has(i)) continue;
      this.collect(i);
    }
  }

  collect(i) {
    this.found.add(i);
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    this.mesh.setMatrixAt(i, m);
    this.halo.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
    const prog = this.progress;
    prog.data.tokens = [...this.found];
    prog.save();
    const it = this.items[i];
    bus.emit('sfx', { name: 'pickup' });
    this.onChange?.(this.count, this.total);
    if (this.count >= 10) prog.unlock('tokens_10');
    if (this.count >= this.total) {
      prog.unlock('tokens_all');
      bus.emit('toast', { text: 'Every T on campus is yours. The Institute would like a word.', icon: '🏆', big: true, time: 5 });
    } else if (it.kind === 'sky') {
      bus.emit('toast', { text: 'A sky-high T! Great swing.', icon: '🕸️', time: 2.5 });
    }
  }

  /** Uncollected tokens near (x,z) — used by the big map's "radar". */
  near(x, z, r) {
    const out = [];
    for (let i = 0; i < this.total; i++) {
      if (this.found.has(i)) continue;
      const it = this.items[i];
      if ((it.x - x) ** 2 + (it.z - z) ** 2 < r * r) out.push(it);
    }
    return out;
  }
}

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}
