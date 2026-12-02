import * as THREE from 'three';
import { clamp01, lerp, smoothstep } from '../core/math.js';

// Sky dome, sun / moon light, fog and time of day.
// world.time.hour (0..24) drives everything; call sky.update(dt, focusPosition, elapsed) each frame.
// `skyEnv` holds uniforms other shaders read (glass reflections, water): the sky colours and sun direction.

// Keyframes by hour. zen / hor: sky at zenith / horizon; glow: horizon glow around the sun; sun: key light colour
// (the moon at night); si: key light intensity; sky / gnd / ai: hemisphere light; night: lamps + windows on;
// exp: tone-mapping exposure; cl / cd: cloud lit / shadow colour; haze: fog distance multiplier.
const KEYS = [
  { h: 0, zen: '#0a1332', hor: '#22305a', glow: '#2a3866', sun: '#9fb6ff', si: 0.75, sky: '#6f86c8', gnd: '#2b3550', ai: 1.45, night: 1, exp: 1.3, cl: '#3a4870', cd: '#141c34', haze: 0.85 },
  { h: 4.9, zen: '#0b1435', hor: '#26345e', glow: '#34406e', sun: '#9fb6ff', si: 0.7, sky: '#6f86c8', gnd: '#2b3550', ai: 1.45, night: 1, exp: 1.3, cl: '#3a4870', cd: '#141c34', haze: 0.85 },
  { h: 5.9, zen: '#1d2c66', hor: '#59628f', glow: '#c27a86', sun: '#9fb6ff', si: 0.3, sky: '#7a88c0', gnd: '#3a3a50', ai: 1.25, night: 0.75, exp: 1.25, cl: '#a77d98', cd: '#2d3058', haze: 0.8 },
  { h: 6.6, zen: '#4669ad', hor: '#f1b48c', glow: '#ff9a56', sun: '#ffa868', si: 1.3, sky: '#a3b2d4', gnd: '#5a4a40', ai: 0.95, night: 0.3, exp: 1.1, cl: '#ffc49a', cd: '#7a6a8a', haze: 0.75 },
  { h: 7.8, zen: '#4b84cf', hor: '#d4e1ec', glow: '#ffd2a2', sun: '#ffe0bc', si: 2.4, sky: '#bcd2ee', gnd: '#6e6656', ai: 0.95, night: 0, exp: 1.0, cl: '#fff4e6', cd: '#a5b0c4', haze: 0.95 },
  { h: 11, zen: '#2f6fd0', hor: '#bcd8f2', glow: '#f4f4f0', sun: '#fff6e8', si: 3.1, sky: '#c4dcf6', gnd: '#79735f', ai: 1.0, night: 0, exp: 0.95, cl: '#ffffff', cd: '#aab8cc', haze: 1 },
  { h: 15.5, zen: '#3070cc', hor: '#c2dbf0', glow: '#fbf2e2', sun: '#fff2dc', si: 3.0, sky: '#c2d8f2', gnd: '#77705c', ai: 1.0, night: 0, exp: 0.96, cl: '#ffffff', cd: '#a9b5c8', haze: 1 },
  { h: 17.6, zen: '#3c72c0', hor: '#d6dde4', glow: '#ffdcae', sun: '#ffe2b4', si: 2.8, sky: '#bccfe6', gnd: '#766a54', ai: 0.95, night: 0, exp: 1.02, cl: '#fff0da', cd: '#a4a8bc', haze: 0.95 },
  { h: 18.75, zen: '#4067ad', hor: '#f4c08e', glow: '#ffa24e', sun: '#ffb45a', si: 3.2, sky: '#a3aed0', gnd: '#5e4a3a', ai: 0.7, night: 0.02, exp: 1.05, cl: '#ffc887', cd: '#8a7c96', haze: 1.0 },
  { h: 19.45, zen: '#2f4688', hor: '#f08f62', glow: '#ff6a38', sun: '#ff8048', si: 1.0, sky: '#8f8eb4', gnd: '#4a3a38', ai: 0.85, night: 0.25, exp: 1.12, cl: '#ff9a72', cd: '#58486e', haze: 0.7 },
  { h: 20.05, zen: '#1a2862', hor: '#5d5f93', glow: '#c86c66', sun: '#9fb6ff', si: 0.25, sky: '#7484c2', gnd: '#333650', ai: 1.2, night: 0.7, exp: 1.25, cl: '#8a6a8c', cd: '#262b52', haze: 0.75 },
  { h: 20.8, zen: '#0d1638', hor: '#28365f', glow: '#3c3f72', sun: '#9fb6ff', si: 0.7, sky: '#6f86c8', gnd: '#2b3550', ai: 1.45, night: 1, exp: 1.3, cl: '#3a4870', cd: '#141c34', haze: 0.85 },
  { h: 24, zen: '#0a1332', hor: '#22305a', glow: '#2a3866', sun: '#9fb6ff', si: 0.75, sky: '#6f86c8', gnd: '#2b3550', ai: 1.45, night: 1, exp: 1.3, cl: '#3a4870', cd: '#141c34', haze: 0.85 },
];
const COLOR_FIELDS = ['zen', 'hor', 'glow', 'sun', 'sky', 'gnd', 'cl', 'cd'];
for (const k of KEYS) for (const f of COLOR_FIELDS) k[f] = new THREE.Color(k[f]);

/** Uniforms shared with other world shaders (buildings, ground). Values are updated by Sky.setHour. */
export const skyEnv = {
  uSkyZenith: { value: new THREE.Color('#2f6fd0') },
  uSkyHorizon: { value: new THREE.Color('#bcd8f2') },
  uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
  uSunTint: { value: new THREE.Color('#fff6e8') },
};

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = modelViewMatrix * vec4(position, 0.0);
    gl_Position = projectionMatrix * vec4(p.xyz, 1.0);
    gl_Position.z = gl_Position.w;
  }`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uSunColor;
  uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform vec3 uFogColor;
  uniform float uNight; uniform float uTime; uniform float uSunVis;
  varying vec3 vDir;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    float sd = dot(d, uSunDir);
    float sdp = max(sd, 0.0);
    // analytic gradient: an optical-depth style curve keeps the horizon band thin and bright
    float t = 1.0 - exp(-max(y, 0.0) * 3.2);
    vec3 col = mix(uHorizon, uZenith, t);
    // Mie-like glow around the sun, strongest near the horizon
    float horizonW = exp(-max(y, 0.0) * 4.0);
    col += uGlow * (pow(sdp, 6.0) * 0.55 + pow(sdp, 2.0) * 0.18) * horizonW * uSunVis;
    col = mix(col, uGlow, pow(sdp, 3.0) * horizonW * 0.45 * uSunVis);
    // sun disc + soft halo (HDR so the bloom pass catches it)
    float sunUp = smoothstep(-0.03, 0.02, uSunDir.y);
    col += uSunColor * (smoothstep(0.99955, 0.9998, sd) * 18.0 + pow(sdp, 600.0) * 2.0 + pow(sdp, 60.0) * 0.25) * sunUp;

    float starVis = smoothstep(0.55, 1.0, uNight);
    if (y > 0.0) {
      // stars: hashed cells on a sphere-ish grid, a few twinkle
      if (starVis > 0.0) {
        vec2 sp = vec2(atan(d.z, d.x) * 95.0, asin(y) * 95.0);
        vec2 cell = floor(sp);
        float rnd = h21(cell);
        float r2 = h21(cell + 17.0);
        float s = step(0.972, rnd) * (1.0 - smoothstep(0.0, 0.22 + r2 * 0.12, length(fract(sp) - 0.5 - (vec2(rnd, r2) - 0.5) * 0.5)));
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r2 * 3.0) + rnd * 60.0);
        col += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.75), r2) * s * tw * starVis * smoothstep(0.0, 0.25, y) * (0.6 + 1.6 * r2);
      }
      // moon: a lit disc with a gentle phase terminator and a halo
      float md = dot(d, uMoonDir);
      if (uMoonDir.y > -0.05) {
        float disc = smoothstep(0.99935, 0.99955, md);
        vec3 side = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 0.001, 0.0));
        float phase = smoothstep(-0.012, 0.018, dot(d - uMoonDir, side) + 0.012);
        float mottle = 0.82 + 0.18 * noise(d.xz * 900.0);
        float vis = smoothstep(0.15, 0.6, uNight) * smoothstep(-0.05, 0.05, uMoonDir.y);
        col = mix(col, vec3(1.6, 1.62, 1.55) * mottle * (0.25 + 0.75 * phase), disc * vis);
        col += vec3(0.35, 0.42, 0.6) * (pow(max(md, 0.0), 900.0) * 0.6 + pow(max(md, 0.0), 40.0) * 0.12) * vis;
      }
      // two drifting cloud layers projected on a flat ceiling; they take the sun's colour
      vec2 uv = d.xz / (y + 0.1);
      vec2 wind = vec2(uTime * 0.0035, uTime * 0.0012);
      float base = fbm(uv * 0.9 + wind);
      float cover = smoothstep(0.5, 0.82, base);
      float wisps = smoothstep(0.55, 0.9, fbm(uv * vec2(0.35, 1.6) + wind * 1.7 + 4.0)) * 0.55;
      float c = max(cover, wisps) * smoothstep(0.015, 0.2, y);
      // thicker parts are darker underneath, edges toward the sun light up (silver lining)
      float thick = smoothstep(0.55, 0.95, base);
      vec3 cc = mix(uCloudLit, uCloudDark, thick * 0.75);
      cc += uCloudLit * pow(sdp, 8.0) * (1.0 - thick) * 0.9 * uSunVis;
      col = mix(col, cc, c * 0.88);
    }
    // below the horizon fade into the fog colour so the ground meets the sky seamlessly
    col = mix(col, uHorizon, 1.0 - smoothstep(-0.06, 0.02, y));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // a thin band at the horizon uses exactly the scene fog colour (fog is applied after tone mapping)
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, 1.0 - smoothstep(-0.005, 0.05, y));
  }`;

export class Sky {
  constructor(scene, renderer, opts = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.hour = 15.5;
    this.night = 0;
    this.shadowRange = opts.shadowRange ?? 170;

    this.uniforms = {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uCloudLit: { value: new THREE.Color() },
      uCloudDark: { value: new THREE.Color() },
      uFogColor: { value: new THREE.Color() },
      uNight: { value: 0 },
      uSunVis: { value: 1 },
      uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    this.dome.scale.setScalar(4000);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x777766, 1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = !!opts.shadows;
    const sr = this.shadowRange;
    const sm = opts.shadowMapSize || 2048;
    this.sun.shadow.mapSize.set(sm, sm);
    Object.assign(this.sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 10, far: 1000 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.5;
    scene.add(this.sun);
    scene.add(this.sun.target);

    scene.fog = new THREE.Fog(0xbfd8ee, 350, 2600);
    this.sunDir = new THREE.Vector3(); // direction toward the key light (sun by day, moon by night)
    this.trueSun = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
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
    const t = smoothstep(0, 1, clamp01((this.hour - a.h) / (b.h - a.h)));
    const u = this.uniforms;
    const mix = (field, out) => out.copy(a[field]).lerp(b[field], t);
    mix('zen', u.uZenith.value);
    mix('hor', u.uHorizon.value);
    mix('glow', u.uGlow.value);
    mix('cl', u.uCloudLit.value);
    mix('cd', u.uCloudDark.value);
    mix('sun', this.sun.color);
    mix('sky', this.hemi.color);
    mix('gnd', this.hemi.groundColor);
    this.night = lerp(a.night, b.night, t);
    u.uNight.value = this.night;
    this.hemi.intensity = lerp(a.ai, b.ai, t);
    this.renderer.toneMappingExposure = lerp(a.exp, b.exp, t);

    // the sun rises in the east (+x) at 6:30, culminates to the south (+z) and sets in the west at 19:30
    const ang = ((this.hour - 6.5) / 13) * Math.PI;
    this.trueSun.set(Math.cos(ang), Math.sin(ang) * 1.45, Math.sin(ang) * 0.7 + 0.2).normalize();
    // the moon follows a lower arc about eleven hours behind
    const mAng = ((((this.hour - 18.2 + 24) % 24)) / 13) * Math.PI;
    this.moonDir.set(Math.cos(mAng) * 0.9, Math.sin(mAng) * 1.1, Math.sin(mAng) * 0.8 + 0.25).normalize();
    u.uSunDir.value.copy(this.trueSun);
    u.uMoonDir.value.copy(this.moonDir);
    u.uSunVis.value = smoothstep(-0.22, 0.02, this.trueSun.y);
    u.uSunColor.value.copy(this.sun.color);

    // key light: the sun while it is up, the moon after dusk; the switch happens while both are dim
    const sunK = smoothstep(-0.03, 0.12, this.trueSun.y);
    const useSun = this.trueSun.y > -0.03;
    const key = useSun ? this.trueSun : this.moonDir.y > 0.05 ? this.moonDir : _overhead;
    this.sunDir.copy(key);
    if (this.sunDir.y < 0.16) this.sunDir.setY(0.16).normalize(); // keep shadows from stretching to infinity
    const keyK = useSun ? sunK : smoothstep(-0.03, -0.18, this.trueSun.y);
    this.sun.intensity = lerp(a.si, b.si, t) * keyK;
    this.sun.shadow.intensity = useSun ? 0.78 : 0.55; // the sky still lights what the sun cannot reach

    const fog = this.scene.fog;
    fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.2);
    u.uFogColor.value.copy(fog.color);
    const haze = lerp(a.haze, b.haze, t);
    fog.near = 320 * haze;
    fog.far = 3400 * haze;

    skyEnv.uSkyZenith.value.copy(u.uZenith.value);
    skyEnv.uSkyHorizon.value.copy(u.uHorizon.value);
    skyEnv.uSunDirW.value.copy(this.trueSun);
    skyEnv.uSunTint.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / 3);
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
    this.sun.position.set(fx + this.sunDir.x * 450, focus.y + this.sunDir.y * 450, fz + this.sunDir.z * 450);
    this.sun.target.updateMatrixWorld();
  }
}

const _overhead = new THREE.Vector3(0.2, 1, 0.3).normalize();

export { smoothstep };
