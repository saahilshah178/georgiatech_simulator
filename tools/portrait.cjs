#!/usr/bin/env node
/*
 * Render buildings to contact sheets (JPEG) with the dev viewer, to check authored building specs
 * against reference photos without loading the whole game.
 *
 *   node tools/portrait.cjs --out /tmp/p "Tech Tower" "Klaus Advanced Computing Building"
 *   node tools/portrait.cjs --out /tmp/p --at -120,40 --r 60          # a spot instead of a named building
 *   node tools/portrait.cjs --out /tmp/p --views S,SE,aerial "Skiles"  # choose views (N E S W NE SE SW NW aerial top)
 *   node tools/portrait.cjs --out /tmp/p --eye "-200,1.7,80>-150,8,40" "Skiles"   # extra street-level view: cam x,h,z > target x,h,z
 *   node tools/portrait.cjs --list core                                # names of buildings matching a word
 *   node tools/portrait.cjs --out /tmp/p --views plan,SE --interior 1 --at -949.8,-478.8 --r 20   # walkable interior: plan cutaway, shown
 *
 * Options: --port 5173 (a running `npx vite`), --hour 15.5, --elev 16 (camera elevation, degrees),
 * --dist 1 (distance multiplier), --context 220 (metres of surroundings), --tw 640 --th 440 (tile size),
 * --interior 1|0 (show / hide walkable interiors; default: as in the game, by camera distance; the
 * `plan` view always shows the nearest one, cut away under its ceiling).
 * Each sheet is <out>/<slug>.jpg; facts about the building (centre, bbox, height, style) print as JSON.
 * Shares the play-test slot limit (software WebGL is heavy): at most 3 browsers at once.
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

async function acquireSlot() {
  const dir = process.env.GT_PLAYTEST_SLOT_DIR || path.join(os.tmpdir(), 'gtsim-playtest-slots');
  const slots = parseInt(process.env.GT_PLAYTEST_SLOTS || '2', 10);
  fs.mkdirSync(dir, { recursive: true });
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
  for (let waited = 0; waited < 1800; waited += 2) {
    for (let i = 0; i < slots; i++) {
      const f = path.join(dir, `slot-${i}`);
      try {
        fs.writeFileSync(f, String(process.pid), { flag: 'wx' });
        process.on('exit', () => { try { fs.unlinkSync(f); } catch (e) { /* gone */ } });
        return;
      } catch (e) {
        let pid = 0;
        try { pid = parseInt(fs.readFileSync(f, 'utf8').trim() || '0', 10); } catch (e2) { /* raced */ }
        if (!pid || !alive(pid)) { try { fs.unlinkSync(f); } catch (e2) { /* raced */ } }
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('no free render slot after 30 minutes');
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

(async () => {
  const args = process.argv.slice(2);
  const opt = { port: '5173', out: '.', tw: '640', th: '440' };
  const names = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
    else names.push(args[i]);
  }
  await acquireSlot();
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
  });
  let failed = false;
  try {
    const page = await browser.newPage({ viewport: { width: +opt.tw, height: +opt.th } });
    page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && (m.text().includes('[buildings]') || m.text().includes('[interiors]')))) console.error('[page]', m.text().slice(0, 1500)); });
    page.on('pageerror', (e) => console.error('[pageerror]', String(e).slice(0, 1500)));
    await page.goto(`http://localhost:${opt.port}/viewer.html?tw=${opt.tw}&th=${opt.th}${opt.landmarks === '0' ? '&landmarks=0' : ''}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__viewer, null, { timeout: 180000 });
    const bootErr = await page.evaluate(() => window.__viewer.error || null);
    if (bootErr) throw new Error(`viewer failed to start: ${bootErr}`);

    if (opt.list !== undefined) {
      const q = String(opt.list || '').toLowerCase();
      const rows = await page.evaluate((qq) => {
        const seen = new Map();
        for (const b of window.__viewer.data.buildings) {
          if (!b.name || b.partOf || !b.name.toLowerCase().includes(qq)) continue;
          const e = seen.get(b.name) || { name: b.name, n: 0, x: b.x, z: b.z, h: 0 };
          e.n++; e.h = Math.max(e.h, b.height);
          seen.set(b.name, e);
        }
        return [...seen.values()];
      }, q);
      for (const r of rows) console.log(`${r.name}\t(${r.x.toFixed(0)}, ${r.z.toFixed(0)})\t${r.h.toFixed(0)} m\t${r.n} footprint(s)`);
      return;
    }

    const jobs = names.map((name) => ({ name }));
    if (opt.at) {
      const [x, z] = opt.at.split(',').map(Number);
      jobs.push({ at: [x, z], r: +(opt.r || 40), h: +(opt.h || 20) });
    }
    fs.mkdirSync(opt.out, { recursive: true });
    for (const job of jobs) {
      if (opt.views) job.views = opt.views.split(',');
      if (opt.hour) job.hour = +opt.hour;
      if (opt.elev) job.elev = +opt.elev;
      if (opt.dist) job.dist = +opt.dist;
      if (opt.context) job.context = +opt.context;
      if (opt.cols) job.cols = +opt.cols;
      if (opt.interior !== undefined) job.interior = opt.interior !== '0';
      if (opt.eye) {
        job.custom = opt.eye.split(';').map((e, i) => {
          const [c, t] = e.split('>').map((p) => p.split(',').map(Number));
          return { cam: c, target: t, fov: 62, label: `eye ${i + 1}` };
        });
      }
      const res = await page.evaluate((j) => window.__viewer.sheet(j), job);
      if (res.error) {
        console.error(`✗ ${job.name || job.at}: ${res.error}`);
        failed = true;
        continue;
      }
      const file = path.join(opt.out, `${opt.as || slug(job.name || `at-${job.at.join('_')}`)}.jpg`);
      fs.writeFileSync(file, Buffer.from(res.image.split(',')[1], 'base64'));
      console.log(`✓ ${file}`);
      if (res.info) console.log(JSON.stringify(res.info));
      for (const e of res.errors || []) { console.error('[viewer error]', e.slice(0, 3000)); failed = true; }
    }
  } finally {
    await browser.close();
  }
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
