import * as THREE from 'three';

// Post-processing: the scene renders into a multisampled half-float target (so antialiasing is kept and
// bright things stay > 1), then a small bloom (bright pass at 1/4 resolution, blurred at 1/4 and 1/8) and
// one composite pass (bloom + gentle colour grade + vignette + tone mapping + dithering) draw to the screen.
// Cost: 8 tiny passes + 1 full-screen pass with 3 texture reads. Falls back to plain forward rendering
// when the "effects" setting is off, when adaptive quality has given up on shadows, and on mobile.

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const BRIGHT = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    // 4 bilinear taps = a 4x4 box: downsample and pick out what is brighter than the threshold (soft knee)
    vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
           + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
    c *= 0.25;
    float l = max(c.r, max(c.g, c.b));
    float soft = clamp(l - uThreshold + 0.5, 0.0, 1.0);
    soft = soft * soft * 0.5;
    float w = uThreshold <= 0.0 ? 1.0 : max(soft, l - uThreshold) / max(l, 1e-4);
    gl_FragColor = vec4(min(c * w, vec3(24.0)), 1.0);
  }`;

const BLUR = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    // 9-tap gaussian folded into 5 bilinear reads
    vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
    vec2 o1 = uDir * 1.3846154, o2 = uDir * 3.2307692;
    c += (texture2D(tSrc, vUv + o1).rgb + texture2D(tSrc, vUv - o1).rgb) * 0.3162162;
    c += (texture2D(tSrc, vUv + o2).rgb + texture2D(tSrc, vUv - o2).rgb) * 0.0702703;
    gl_FragColor = vec4(c, 1.0);
  }`;

const COMPOSITE = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tBloomWide;
  uniform float uBloom; uniform float uAspect; uniform float uNight;
  varying vec2 vUv;
  #include <common>
  #include <dithering_pars_fragment>
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    c += (texture2D(tBloom, vUv).rgb * 0.55 + texture2D(tBloomWide, vUv).rgb * 0.6) * uBloom;
    // grade: a little extra saturation, cool shadows and warm highlights (cooler at night)
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.05);
    float sh = 1.0 - smoothstep(0.0, 0.35, l);
    c *= mix(vec3(1.0), mix(vec3(0.96, 0.99, 1.06), vec3(0.92, 0.97, 1.1), uNight), sh);
    c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), smoothstep(0.5, 1.5, l) * (1.0 - uNight));
    // soft vignette
    vec2 q = vUv - 0.5;
    q.x *= uAspect;
    c *= 1.0 - smoothstep(0.35, 1.05, length(q)) * 0.28;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }`;

export function createPost(world) {
  const { renderer, scene, camera } = world;
  if (world.isMobile) return null;
  const ext = renderer.extensions;
  if (!ext.has('EXT_color_buffer_float') && !ext.has('EXT_color_buffer_half_float')) return null;

  const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const quarterA = new THREE.WebGLRenderTarget(1, 1, hdr);
  const quarterB = new THREE.WebGLRenderTarget(1, 1, hdr);
  const eighthA = new THREE.WebGLRenderTarget(1, 1, hdr);
  const eighthB = new THREE.WebGLRenderTarget(1, 1, hdr);

  const pass = (fragmentShader, uniforms, toneMapped = false) =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped });
  const bright = pass(BRIGHT, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.2 } });
  const blur = pass(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const composite = pass(COMPOSITE, {
    tScene: { value: sceneRT.texture },
    tBloom: { value: quarterA.texture },
    tBloomWide: { value: eighthA.texture },
    uBloom: { value: 0.5 },
    uAspect: { value: 1 },
    uNight: { value: 0 },
  }, true);
  composite.dithering = true;

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri, bright);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const size = new THREE.Vector2();
  let w = 0, h = 0;
  const draw = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };
  const blurInto = (src, tmp, sw, sh) => {
    blur.uniforms.tSrc.value = src.texture;
    blur.uniforms.uDir.value.set(1 / sw, 0);
    draw(blur, tmp);
    blur.uniforms.tSrc.value = tmp.texture;
    blur.uniforms.uDir.value.set(0, 1 / sh);
    draw(blur, src);
  };

  return {
    get active() {
      return world.settings?.effects !== false && !world.quality?.lowTriggered;
    },
    render() {
      if (!this.active) {
        renderer.info.autoReset = true;
        renderer.render(scene, camera);
        return;
      }
      // count every pass of the frame in renderer.info (the HUD's perf readout)
      renderer.info.autoReset = false;
      renderer.info.reset();
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) {
        w = size.x;
        h = size.y;
        sceneRT.setSize(w, h);
        quarterA.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
        quarterB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
        eighthA.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
        eighthB.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
        composite.uniforms.uAspect.value = w / h;
      }
      const night = world.sky?.night ?? 0;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);

      const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
      bright.uniforms.tSrc.value = sceneRT.texture;
      bright.uniforms.uTexel.value.set(1 / w, 1 / h);
      bright.uniforms.uThreshold.value = 1.15 - 0.45 * night;
      draw(bright, quarterA);
      blurInto(quarterA, quarterB, qw, qh);
      // wider, softer halo from a further downsample of the blurred quarter
      bright.uniforms.tSrc.value = quarterA.texture;
      bright.uniforms.uTexel.value.set(0.5 / qw, 0.5 / qh);
      bright.uniforms.uThreshold.value = 0;
      draw(bright, eighthA);
      blurInto(eighthA, eighthB, Math.max(1, w >> 3), Math.max(1, h >> 3));

      composite.uniforms.uBloom.value = 0.35 + 0.35 * night;
      composite.uniforms.uNight.value = night;
      draw(composite, prev);
    },
    setSize() {
      w = h = 0; // resized lazily from the drawing buffer (the adaptive pixel ratio changes it too)
    },
  };
}
