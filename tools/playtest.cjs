#!/usr/bin/env node
/*
 * Headless play-test harness (Playwright + software WebGL).
 *
 *   node tools/playtest.cjs --port 5173 --out /tmp/shots/run1 [--script steps.cjs] [--query "x=10&z=20"] [--ratio 0.6] [--boot 120]
 *
 * Needs a running dev server (`npx vite --port 5173 --strictPort`). Without --script it saves one
 * screenshot (<out>.png). A script exports `async (ctx) => {}` where ctx has:
 *
 *   ctx.page                     the Playwright page
 *   ctx.eval(fn, arg)            run code in the page; `window.__gt` = { world, player, bus, input, THREE, step, render }
 *   ctx.step(n, dt)              advance the simulation n fixed steps (fast + deterministic; does not render)
 *   ctx.press(code) / release(code)   hold / release a key (KeyboardEvent.code, e.g. 'KeyW', 'Space', 'ShiftLeft', 'Digit5')
 *   ctx.tap(code)                press for one step
 *   ctx.snap(name)               render the current state and save <out>_<name>.png
 *   ctx.view(name, cam, target)  render from a free camera: cam/target = [x, yAboveGround, z]; saves <out>_<name>.png
 *   ctx.state()                  { pos, vel, speed, mode, onGround, heading }
 *   ctx.log(...)                 console.log passthrough
 *
 * The real-time loop is frozen while a script runs, so all motion comes from ctx.step().
 * Software rendering is slow: keep --ratio low (default 0.6) and take few screenshots.
 * At most GT_PLAYTEST_SLOTS (default 2) runs hold a browser at once; others queue (see acquireSlot).
 * The ground texture is loaded at half size (?lowres) to save memory unless --hires 1 is passed.
 * --boot is how many seconds to wait for the game to start (raise it on a busy machine). Against a
 * production build the test hook only exists with `--query debug`.
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

// The whole game in software-rendered Chromium takes 6-7 GB. When several test runs share one
// machine, only GT_PLAYTEST_SLOTS (default 2) may hold a browser at a time; the rest wait their turn.
async function acquireSlot() {
  const dir = process.env.GT_PLAYTEST_SLOT_DIR || path.join(os.tmpdir(), 'gtsim-playtest-slots');
  const slots = parseInt(process.env.GT_PLAYTEST_SLOTS || '2', 10);
  fs.mkdirSync(dir, { recursive: true });
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return false;
    }
  };
  for (let waited = 0; waited < 1800; waited += 2) {
    for (let i = 0; i < slots; i++) {
      const f = path.join(dir, `slot-${i}`);
      try {
        fs.writeFileSync(f, String(process.pid), { flag: 'wx' });
        process.on('exit', () => {
          try {
            fs.unlinkSync(f);
          } catch (e) { /* already gone */ }
        });
        return;
      } catch (e) {
        const pid = parseInt(fs.readFileSync(f, 'utf8').trim() || '0', 10);
        if (!pid || !alive(pid)) {
          try {
            fs.unlinkSync(f);
          } catch (e2) { /* someone else cleaned it */ }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

(async () => {
  const port = arg('port', '5173');
  const out = arg('out', 'playtest');
  const script = arg('script');
  const query = arg('query', '');
  const ratio = arg('ratio', '0.6');
  const w = parseInt(arg('width', '1280'), 10);
  const h = parseInt(arg('height', '720'), 10);
  await acquireSlot();
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/GL Driver Message/.test(t)) errors.push(`[console.error] ${t}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack || ''}`));
  await page.goto(`http://localhost:${port}/?autostart&fps&shadows=${arg('shadows', '0')}&ratio=${ratio}${arg('hires') ? '' : '&lowres'}${query ? '&' + query : ''}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__gt && window.__gt.world.started, null, { timeout: parseFloat(arg('boot', '120')) * 1000 });
  } catch (e) {
    errors.push('game did not start: ' + e.message);
  }
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__gt.world.freeze = true; });

  const ctx = {
    page,
    eval: (fn, a) => page.evaluate(fn, a),
    step: (n = 1, dt = 1 / 60) => page.evaluate(([n, dt]) => window.__gt.step(n, dt), [n, dt]),
    press: (code) => page.evaluate((c) => window.__gt.input.press(c), code),
    release: (code) => page.evaluate((c) => window.__gt.input.release(c), code),
    tap: async (code) => {
      await page.evaluate((c) => { window.__gt.input.press(c); window.__gt.step(1); window.__gt.input.release(c); }, code);
    },
    snap: async (name) => {
      await page.evaluate(() => { window.__gt.step(1, 1e-4); window.__gt.render(); });
      await page.screenshot({ path: `${out}_${name}.png`, timeout: 90000 });
    },
    view: async (name, cam, target) => {
      await page.evaluate(([cam, target]) => {
        const { world, THREE } = window.__gt;
        const c = world.camera;
        c.position.set(cam[0], world.terrain.heightAt(cam[0], cam[2]) + cam[1], cam[2]);
        c.lookAt(target[0], world.terrain.heightAt(target[0], target[2]) + target[1], target[2]);
        c.updateMatrixWorld();
        world.sky.update(0, new THREE.Vector3(target[0], 0, target[2]), world.time.elapsed);
        window.__gt.render();
      }, [cam, target]);
      await page.screenshot({ path: `${out}_${name}.png`, timeout: 90000 });
    },
    state: () => page.evaluate(() => {
      const p = window.__gt.player;
      const r = (v) => +v.toFixed(2);
      return { pos: p.pos.toArray().map(r), vel: p.vel.toArray().map(r), speed: r(p.speed), mode: p.modeName, onGround: p.onGround, heading: r(p.heading) };
    }),
    log: (...a) => console.log(...a),
  };

  try {
    if (script) {
      const steps = require(path.resolve(script));
      await steps(ctx);
    } else {
      await ctx.snap('shot');
    }
  } catch (e) {
    errors.push('script failed: ' + (e.stack || e.message));
  }
  const info = await page.evaluate(() => {
    const g = window.__gt;
    if (!g) return null;
    const r = g.world.renderer.info;
    return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures };
  }).catch(() => null);
  console.log('render info:', JSON.stringify(info));
  if (errors.length) {
    console.log(`ERRORS (${errors.length}):\n` + errors.slice(0, 20).join('\n'));
    process.exitCode = 1;
  } else {
    console.log('no page errors');
  }
  await browser.close();
})();
