import * as THREE from 'three';
import { makeRng, pointInRing } from '../core/math.js';

// Trees: every mapped OSM tree plus procedurally scattered ones in woods, lawns and along streets.
// Rendered as a few InstancedMeshes (one per region) so thousands of trees cost almost nothing.

const REGION = 450;

function occupancyMask(data, terrain) {
  // 1 px = 2 m bitmap of "do not plant here" (roads, paths, buildings, pitches, water, parking)
  const S = 0.5;
  const w = Math.ceil((terrain.maxX - terrain.x0) * S);
  const h = Math.ceil((terrain.maxZ - terrain.z0) * S);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  const X = (x) => (x - terrain.x0) * S;
  const Z = (z) => (z - terrain.z0) * S;
  const poly = (ring, grow = 0) => {
    ctx.beginPath();
    for (let i = 0; i < ring.length; i += 2) {
      if (i === 0) ctx.moveTo(X(ring[i]), Z(ring[i + 1])); else ctx.lineTo(X(ring[i]), Z(ring[i + 1]));
    }
    ctx.closePath();
    ctx.fill();
    if (grow) {
      ctx.lineWidth = grow * 2 * S;
      ctx.stroke();
    }
  };
  for (const b of data.buildings) poly(b.ring, 2.5);
  for (const a of data.areas) if (['pitch', 'water', 'parking', 'track', 'plaza', 'sand', 'playground'].includes(a.kind)) poly(a.ring, 1);
  for (const r of data.roads) {
    ctx.lineWidth = (r.width + 2.4) * S;
    ctx.beginPath();
    for (let i = 0; i < r.pts.length; i += 2) {
      if (i === 0) ctx.moveTo(X(r.pts[i]), Z(r.pts[i + 1])); else ctx.lineTo(X(r.pts[i]), Z(r.pts[i + 1]));
    }
    ctx.stroke();
  }
  for (const p of data.paths) {
    ctx.lineWidth = (p.width + 1.6) * S;
    ctx.beginPath();
    for (let i = 0; i < p.pts.length; i += 2) {
      if (i === 0) ctx.moveTo(X(p.pts[i]), Z(p.pts[i + 1])); else ctx.lineTo(X(p.pts[i]), Z(p.pts[i + 1]));
    }
    ctx.stroke();
  }
  const img = ctx.getImageData(0, 0, w, h).data;
  return (x, z) => {
    const px = Math.floor(X(x)), pz = Math.floor(Z(z));
    if (px < 0 || pz < 0 || px >= w || pz >= h) return true;
    return img[(pz * w + px) * 4] > 60;
  };
}

function makeCanopyGeometry(rng) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // lumpy, slightly flattened blob; hash by position so shared vertices stay welded
    const k = 0.82 + 0.3 * Math.abs(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453 % 1);
    p.setXYZ(i, x * k, y * k * 0.82 + 0.1, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function createVegetation(data, terrain, collision) {
  const rng = makeRng(20241);
  const blocked = occupancyMask(data, terrain);
  const B = data.bounds;
  const trees = []; // {x,z,y,s (scale), type 0 broadleaf / 1 pine, tint}
  const tooClose = new Map();
  const cellKey = (x, z) => `${Math.floor(x / 5)},${Math.floor(z / 5)}`;
  const add = (x, z, s, type, force = false) => {
    if (x < B.minX + 2 || x > B.maxX - 2 || z < B.minZ + 2 || z > B.maxZ - 2) return false;
    if (!force && blocked(x, z)) return false;
    const k = cellKey(x, z);
    if (tooClose.has(k)) return false;
    tooClose.set(k, 1);
    trees.push({ x, z, y: terrain.heightAt(x, z), s, type, tint: rng() });
    return true;
  };

  // mapped trees
  for (let i = 0; i < data.trees.length; i += 2) add(data.trees[i], data.trees[i + 1], 0.85 + rng() * 0.5, rng() < 0.12 ? 1 : 0, true);

  // woods, lawns, parks
  for (const a of data.areas) {
    let density = 0;
    if (a.kind === 'wood') density = 1 / 45;
    else if (a.kind === 'grass') density = /Tech Green|Field|Lawn|Bowl/i.test(a.name || '') ? 1 / 1400 : 1 / 260;
    else if (a.kind === 'shrub') density = 1 / 160;
    if (!density) continue;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) {
      minX = Math.min(minX, a.ring[i]); maxX = Math.max(maxX, a.ring[i]);
      minZ = Math.min(minZ, a.ring[i + 1]); maxZ = Math.max(maxZ, a.ring[i + 1]);
    }
    const n = Math.min(900, Math.round((maxX - minX) * (maxZ - minZ) * density));
    for (let i = 0; i < n; i++) {
      const x = minX + rng() * (maxX - minX), z = minZ + rng() * (maxZ - minZ);
      if (!pointInRing(x, z, a.ring)) continue;
      add(x, z, (a.kind === 'wood' ? 0.9 : 0.75) + rng() * 0.7, rng() < (a.kind === 'wood' ? 0.3 : 0.1) ? 1 : 0);
    }
  }

  // street trees
  for (const r of data.roads) {
    if (r.bridge || !['residential', 'tertiary', 'secondary', 'unclassified', 'primary'].includes(r.kind)) continue;
    const p = r.pts;
    let carry = rng() * 16;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      let d = carry;
      while (d < len) {
        const t = d / len;
        const off = r.width / 2 + 3.4 + rng() * 1.4;
        const side = rng() < 0.5 ? 1 : -1;
        add(ax + (bx - ax) * t + nx * off * side, az + (bz - az) * t + nz * off * side, 0.8 + rng() * 0.45, 0);
        if (rng() < 0.6) add(ax + (bx - ax) * t - nx * off * side, az + (bz - az) * t - nz * off * side, 0.8 + rng() * 0.45, 0);
        d += 15 + rng() * 14;
      }
      carry = d - len;
    }
  }

  // yard trees in the residential blocks north of 10th St and west of Northside
  for (let i = 0; i < 1500; i++) {
    const x = B.minX + rng() * (B.maxX - B.minX), z = B.minZ + rng() * (B.maxZ - B.minZ);
    const residential = (z < -640 && x < 560) || x < -1010;
    if (residential) add(x, z, 0.8 + rng() * 0.6, rng() < 0.2 ? 1 : 0);
  }

  // ---- instancing -----------------------------------------------------------
  const group = new THREE.Group();
  group.name = 'vegetation';
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 6, 1, true);
  trunkGeo.translate(0, 0.5, 0);
  const canopyGeo = makeCanopyGeometry(rng);
  const pineGeo = new THREE.ConeGeometry(1, 2.6, 7, 2); // centred: the canopy shading uses local height
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b5440' });
  const leafMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  // gentle wind sway in the vertex shader
  const windUniform = { value: 0 };
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying float vLeafH;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLeafH = position.y;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
          transformed.x += sin(uWind * 1.3 + ph + position.y * 0.8) * 0.06 * position.y;
          transformed.z += cos(uWind * 1.1 + ph * 1.3) * 0.05 * position.y;
        #endif`
      );
    // canopies darken toward their undersides (self-shadowing), so the blobs read as volumes
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeafH;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.12, smoothstep(-0.7, 0.85, vLeafH));');
  };

  // far regions swap to a 20-triangle canopy and drop their trunks
  const canopyLoGeo = new THREE.IcosahedronGeometry(1, 0);
  canopyLoGeo.scale(1.02, 0.86, 1.02);
  canopyLoGeo.translate(0, 0.1, 0);
  const lodRegions = [];
  const regions = new Map();
  for (const t of trees) {
    const key = `${Math.floor(t.x / REGION)},${Math.floor(t.z / REGION)}`;
    let arr = regions.get(key);
    if (!arr) regions.set(key, (arr = []));
    arr.push(t);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const leafCols = ['#4f8a3c', '#5b9645', '#467d38', '#6aa24d', '#3f7436', '#7aa850', '#5d8f3a', '#86a94e', '#3d6e3a'];
  const pineCols = ['#2f5f3a', '#356b40', '#2a5533'];
  for (const [key, arr] of regions) {
    const [rx, rz] = key.split(',').map(Number);
    const region = { x: (rx + 0.5) * REGION, z: (rz + 0.5) * REGION, near: [], far: [], isNear: true };
    lodRegions.push(region);
    const broad = arr.filter((t) => t.type === 0);
    const pines = arr.filter((t) => t.type === 1);
    const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, arr.length);
    arr.forEach((t, i) => {
      const th = (t.type === 1 ? 3.2 : 2.6) * t.s + 0.6;
      q.setFromAxisAngle(up, t.tint * 6.28);
      m.compose(v.set(t.x, t.y - 0.3, t.z), q, s.set(t.s * 1.1, th, t.s * 1.1));
      trunk.setMatrixAt(i, m);
      collision.addCircle(t.x, t.z, 0.32 * t.s, t.y + th + 1.5, 'tree');
      t.top = t.y + (t.type === 1 ? 3.2 + 2.6 * 3.0 : 2.6 + 3.3 * 1.6) * t.s; // approx canopy top (web anchor height)
    });
    trunk.castShadow = true;
    trunk.matrixAutoUpdate = false;
    trunk.computeBoundingSphere();
    group.add(trunk);
    region.near.push(trunk);
    if (broad.length) {
      const mesh = new THREE.InstancedMesh(canopyGeo, leafMat, broad.length);
      broad.forEach((t, i) => {
        const r = 3.3 * t.s;
        q.setFromAxisAngle(up, t.tint * 6.28);
        m.compose(v.set(t.x, t.y + 2.4 * t.s + r * 0.75, t.z), q, s.set(r * (0.9 + t.tint * 0.3), r * (0.85 + (1 - t.tint) * 0.3), r * (0.9 + t.tint * 0.25)));
        mesh.setMatrixAt(i, m);
        col.set(leafCols[Math.floor(t.tint * leafCols.length) % leafCols.length]).multiplyScalar(0.85 + t.tint * 0.3);
        mesh.setColorAt(i, col);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      group.add(mesh);
      region.near.push(mesh);
      const lo = new THREE.InstancedMesh(canopyLoGeo, leafMat, broad.length);
      lo.instanceMatrix.copy(mesh.instanceMatrix);
      lo.instanceColor = mesh.instanceColor;
      lo.matrixAutoUpdate = false;
      lo.computeBoundingSphere();
      lo.visible = false;
      group.add(lo);
      region.far.push(lo);
    }
    if (pines.length) {
      const mesh = new THREE.InstancedMesh(pineGeo, leafMat, pines.length);
      pines.forEach((t, i) => {
        q.setFromAxisAngle(up, t.tint * 6.28);
        m.compose(v.set(t.x, t.y + 6.1 * t.s, t.z), q, s.set(2.1 * t.s, 3.0 * t.s, 2.1 * t.s));
        mesh.setMatrixAt(i, m);
        col.set(pineCols[Math.floor(t.tint * pineCols.length) % pineCols.length]);
        mesh.setColorAt(i, col);
      });
      mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  return {
    group,
    trees,
    blocked,
    /** @param t elapsed seconds (wind)  @param cam camera position (level of detail) */
    update(t, cam) {
      windUniform.value = t;
      if (!cam) return;
      for (let i = 0; i < lodRegions.length; i++) {
        const r = lodRegions[i];
        const d = Math.hypot(cam.x - r.x, cam.z - r.z);
        const near = d < (r.isNear ? 560 : 500);
        if (near !== r.isNear) {
          r.isNear = near;
          for (const m of r.near) m.visible = near;
          for (const m of r.far) m.visible = !near;
        }
      }
    },
  };
}
