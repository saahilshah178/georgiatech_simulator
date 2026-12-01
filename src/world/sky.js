import * as THREE from 'three';
import { clamp01, lerp, smoothstep } from '../core/math.js';

// Sky dome, sun/moon light, fog and time of day.
// world.time.hour (0..24) drives everything; call sky.update(dt, focusPosition) each frame.

const KEYS = [
  // hour, zenith, horizon, sun colour, sun intensity, ambient (sky, ground), ambient intensity, night factor
  { h: 0, zen: '#070c20', hor: '#16213f', sun: '#a9bcff', si: 0.95, sky: '#5a70ac', gnd: '#323c58', ai: 1.5, night: 1 },
  { h: 5.2, zen: '#0b1230', hor: '#27304f', sun: '#a9bcff', si: 0.95, sky: '#5c72ac', gnd: '#323c58', ai: 1.5, night: 1 },
  { h: 6.6, zen: '#3d5f9e', hor: '#f3a66b', sun: '#ffb27a', si: 1.3, sky: '#8fa3c8', gnd: '#4a4138', ai: 0.8, night: 0.35 },
  { h: 8.5, zen: '#3f7fd0', hor: '#c2ddf2', sun: '#fff0d6', si: 2.5, sky: '#bcd4f0', gnd: '#6f6a5c', ai: 0.95, night: 0 },
  { h: 13, zen: '#2f74cf', hor: '#b9d9f5', sun: '#fff8ea', si: 3.0, sky: '#c6dcf5', gnd: '#77715f', ai: 1.0, night: 0 },
  { h: 17.2, zen: '#3b76c6', hor: '#c9ddee', sun: '#ffe9c4', si: 2.6, sky: '#bdd2ec', gnd: '#6f6857', ai: 0.95, night: 0 },
  { h: 19.3, zen: '#3a4f93', hor: '#ff9a5a', sun: '#ff9d5c', si: 1.5, sky: '#9a94b4', gnd: '#4b3f3a', ai: 0.8, night: 0.3 },
  { h: 20.4, zen: '#121c44', hor: '#4a4068', sun: '#a9bcff', si: 0.9, sky: '#5870a8', gnd: '#2e3852', ai: 1.35, night: 0.9 },
  { h: 24, zen: '#070c20', hor: '#16213f', sun: '#a9bcff', si: 0.95, sky: '#5a70ac', gnd: '#323c58', ai: 1.5, night: 1 },
];
for (const k of KEYS) for (const f of ['zen', 'hor', 'sun', 'sky', 'gnd']) k[f] = new THREE.Color(k[f]);

export class Sky {
  constructor(scene, renderer, opts = {}) {
    this.scene = scene;
    this.hour = 15.5;
    this.night = 0;
    this.shadowRange = opts.shadowRange ?? 190;

    this.uniforms = {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uNight: { value: 0 },
      uTime: { value: 0 },
    };
    const geo = new THREE.SphereGeometry(1, 32, 16);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = modelViewMatrix * vec4(position, 0.0);
          gl_Position = projectionMatrix * vec4(p.xyz, 1.0);
          gl_Position.z = gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor;
        uniform float uNight; uniform float uTime;
        varying vec3 vDir;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          float t = pow(clamp(d.y, 0.0, 1.0), 0.45);
          vec3 col = mix(uHorizon, uZenith, t);
          col = mix(col, uHorizon * 0.9, smoothstep(0.0, -0.25, d.y));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 350.0) * 2.5 + pow(sd, 12.0) * 0.18) * (1.0 - uNight * 0.6);
          // clouds on a plane above
          if (d.y > 0.02) {
            vec2 uv = d.xz / (d.y + 0.12) * 1.1 + uTime * 0.004;
            float c = smoothstep(0.52, 0.86, fbm(uv * 1.3));
            float fade = smoothstep(0.02, 0.22, d.y);
            vec3 cc = mix(vec3(1.0), uHorizon * 1.15, 0.35) * (1.0 - uNight * 0.82);
            col = mix(col, cc, c * fade * 0.75);
          }
          // stars
          float starVis = smoothstep(0.55, 1.0, uNight);
          if (starVis > 0.0 && d.y > 0.0) {
            vec2 sp = d.xz / (d.y + 0.35) * 110.0;
            vec2 cellId = floor(sp);
            float rnd = h21(cellId);
            float s = step(0.985, rnd) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.0, 0.3, d.y);
            col += vec3(s) * starVis * (0.55 + 0.45 * sin(uTime * 2.0 + rnd * 40.0));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.scale.setScalar(4000);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x777766, 1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = !!opts.shadows;
    const sr = this.shadowRange;
    this.sun.shadow.mapSize.set(opts.shadowMapSize || 2048, opts.shadowMapSize || 2048);
    this.sun.shadow.camera.left = -sr;
    this.sun.shadow.camera.right = sr;
    this.sun.shadow.camera.top = sr;
    this.sun.shadow.camera.bottom = -sr;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 900;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun);
    scene.add(this.sun.target);

    scene.fog = new THREE.Fog(0xbfd8ee, 350, 2600);
    this.sunDir = new THREE.Vector3();
    this._c = new THREE.Color();
    this.setHour(this.hour);
  }

  setShadows(on) {
    this.sun.castShadow = on;
  }

  setHour(hour) {
    this.hour = ((hour % 24) + 24) % 24;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= this.hour) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = clamp01((this.hour - a.h) / (b.h - a.h));
    const u = this.uniforms;
    u.uZenith.value.copy(a.zen).lerp(b.zen, t);
    u.uHorizon.value.copy(a.hor).lerp(b.hor, t);
    this.night = lerp(a.night, b.night, t);
    u.uNight.value = this.night;
    this.sun.color.copy(a.sun).lerp(b.sun, t);
    this.sun.intensity = lerp(a.si, b.si, t);
    this.hemi.color.copy(a.sky).lerp(b.sky, t);
    this.hemi.groundColor.copy(a.gnd).lerp(b.gnd, t);
    this.hemi.intensity = lerp(a.ai, b.ai, t) * 1.15;
    u.uSunColor.value.copy(this.sun.color);

    // sun path: rises east (+x), culminates toward the south (+z), sets west. At night the "sun" is the moon.
    const dayT = (this.hour - 6) / 13.5; // 0 at sunrise, 1 at sunset
    let ang;
    let elevMax = 1.05;
    if (dayT >= 0 && dayT <= 1) {
      ang = dayT * Math.PI;
    } else {
      const nt = this.hour < 6 ? (this.hour + 4.5) / 10.5 : (this.hour - 19.5) / 10.5;
      ang = clamp01(nt) * Math.PI;
      elevMax = 0.8;
    }
    const elev = Math.max(0.12, Math.sin(ang) * elevMax);
    const az = Math.cos(ang);
    this.sunDir.set(az * Math.cos(elev), Math.sin(elev), 0.45 * Math.cos(elev) + 0.12).normalize();
    u.uSunDir.value.copy(this.sunDir);

    const fog = this.scene.fog;
    fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.15);
    fog.near = lerp(380, 220, this.night);
    fog.far = lerp(2700, 1900, this.night);
  }

  /** @param focus THREE.Vector3 the shadow frustum follows (the player). */
  update(dt, focus, elapsed) {
    this.uniforms.uTime.value = elapsed;
    this.dome.position.copy(focus);
    const sr = this.shadowRange;
    // snap the shadow frustum to texels to avoid shimmering
    const texel = (sr * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel;
    const fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + this.sunDir.x * 420, focus.y + this.sunDir.y * 420, fz + this.sunDir.z * 420);
    this.sun.target.updateMatrixWorld();
  }
}

export { smoothstep };
