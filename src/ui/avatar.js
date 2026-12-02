// Avatar editor: a live, rotating 3D preview (its own small renderer + Character) next to style
// pickers and swatches. Used by the start screen ("Create your Yellow Jacket") and the pause menu.
// The look is stored in localStorage `gtsim.avatar` and applied with character.applyAvatar().
import * as THREE from 'three';
import { AVATAR_OPTIONS, Character, DEFAULT_AVATAR, normalizeAvatar } from '../player/character.js';
import { icon } from './icons.js';
import './avatar.css';

const KEY = 'gtsim.avatar';

/** The saved avatar, or null for a first-time player. */
export function loadAvatar() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeAvatar(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveAvatar(a) {
  try {
    localStorage.setItem(KEY, JSON.stringify(normalizeAvatar(a)));
  } catch { /* private mode: the look lasts for this session only */ }
}

export const PRESETS = [
  { name: 'Freshman', look: DEFAULT_AVATAR },
  { name: 'Game day', look: { skin: '#a86c45', hair: 'buzz', hairColor: '#14100d', top: 'jersey', topColor: '#eaaa00', bottom: 'shorts', bottomColor: '#003057', shoes: '#f2f2f2', backpack: false, cap: true, capColor: '#003057', glasses: false, headphones: false } },
  { name: 'Night owl', look: { skin: '#efc4a2', hair: 'long', hairColor: '#6a4428', top: 'hoodie', topColor: '#003057', bottom: 'jeans', bottomColor: '#1d1f24', shoes: '#1d1f24', backpack: true, packColor: '#b3a369', cap: false, capColor: '#003057', glasses: true, headphones: true } },
  { name: 'Studio', look: { skin: '#7d4c2e', hair: 'curly', hairColor: '#14100d', top: 'longsleeve', topColor: '#d0643c', bottom: 'skirt', bottomColor: '#1d1f24', shoes: '#eaaa00', backpack: false, packColor: '#003057', cap: false, capColor: '#003057', glasses: true, headphones: false } },
  { name: 'Grad', look: { skin: '#c98f63', hair: 'ponytail', hairColor: '#e0bf7a', top: 'tee', topColor: '#f4f4f1', bottom: 'jeans', bottomColor: '#5276a3', shoes: '#003057', backpack: true, packColor: '#2f6b4f', cap: false, capColor: '#003057', glasses: false, headphones: true } },
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function randomAvatar() {
  const o = AVATAR_OPTIONS;
  return normalizeAvatar({
    skin: pick(o.skin), hair: pick(o.hair), hairColor: pick(o.hairColor),
    top: pick(o.top), topColor: pick(o.topColor), bottom: pick(o.bottom), bottomColor: pick(o.bottomColor),
    shoes: pick(o.shoes), backpack: Math.random() < 0.55, packColor: pick(o.accColor), cap: Math.random() < 0.25,
    capColor: pick(o.accColor), glasses: Math.random() < 0.3, headphones: Math.random() < 0.2,
  });
}

const LABELS = {
  none: 'None', buzz: 'Buzz', short: 'Short', curly: 'Curly', long: 'Long', ponytail: 'Ponytail', bun: 'Bun',
  tee: 'Tee', longsleeve: 'Long sleeve', hoodie: 'Hoodie', jersey: 'Jersey', jeans: 'Jeans', shorts: 'Shorts', skirt: 'Skirt',
  backpack: 'Backpack', cap: 'Cap', glasses: 'Glasses', headphones: 'Headphones',
};

// editor sections: [id, title, rows]; a row is ['style', key] | ['color', key, label] | ['toggles']
const TABS = [
  ['body', 'Skin', [['color', 'skin', 'Skin tone']]],
  ['hair', 'Hair', [['style', 'hair'], ['color', 'hairColor', 'Colour']]],
  ['top', 'Top', [['style', 'top'], ['color', 'topColor', 'Colour']]],
  ['bottom', 'Bottoms', [['style', 'bottom'], ['color', 'bottomColor', 'Colour']]],
  ['shoes', 'Shoes', [['color', 'shoes', 'Sneakers']]],
  ['extras', 'Extras', [['toggles'], ['color', 'packColor', 'Backpack'], ['color', 'capColor', 'Cap']]],
];

/**
 * new AvatarEditor(container, { title, subtitle, confirm, onChange(look), onDone(look), onCancel })
 * Builds into `container`; call dispose() when it is removed (frees the preview's WebGL context).
 */
export class AvatarEditor {
  constructor(container, opts = {}) {
    this.opts = opts;
    this.look = normalizeAvatar(opts.look || loadAvatar() || DEFAULT_AVATAR);
    this.tab = 'body';
    const el = document.createElement('div');
    el.className = 'avatared';
    el.innerHTML = `
      <div class="av-stage">
        <canvas class="av-canvas"></canvas>
        <div class="av-pad"></div>
        <div class="av-drag">${icon('swap')} Drag to turn</div>
      </div>
      <div class="av-side">
        <div class="av-head">
          <div><h2>${opts.title || 'Your Yellow Jacket'}</h2>${opts.subtitle ? `<p>${opts.subtitle}</p>` : ''}</div>
        </div>
        <div class="av-presets">
          ${PRESETS.map((p, i) => `<button class="chipbtn" data-preset="${i}">${p.name}</button>`).join('')}
          <button class="chipbtn rnd" data-random>${icon('shuffle')} Randomise</button>
        </div>
        <div class="av-tabs" role="tablist">${TABS.map(([id, t]) => `<button role="tab" data-tab="${id}">${t}</button>`).join('')}</div>
        <div class="av-body"></div>
        <div class="av-foot">
          ${opts.onCancel ? '<button class="btn ghost av-cancel">Back</button>' : ''}
          ${opts.onDone ? `<button class="btn av-done">${icon('check')} ${opts.confirm || 'Save look'}</button>` : ''}
        </div>
      </div>`;
    container.appendChild(el);
    this.el = el;
    this.body = el.querySelector('.av-body');
    el.querySelector('.av-presets').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.set(b.dataset.random != null ? randomAvatar() : PRESETS[+b.dataset.preset].look);
      this._spin = 1.2; // a little twirl to show the new look
    });
    el.querySelector('.av-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) this.showTab(b.dataset.tab);
    });
    this.body.addEventListener('click', (e) => this._onPick(e));
    el.querySelector('.av-done')?.addEventListener('click', () => {
      saveAvatar(this.look);
      opts.onDone(this.look);
    });
    el.querySelector('.av-cancel')?.addEventListener('click', () => opts.onCancel());
    this.showTab(this.tab);
    this._initPreview(el.querySelector('.av-canvas'));
  }

  /** Replace the whole look. */
  set(look) {
    this.look = normalizeAvatar(look);
    this.char?.applyAvatar(this.look);
    this.showTab(this.tab);
    this.opts.onChange?.(this.look);
  }

  showTab(id) {
    this.tab = id;
    for (const b of this.el.querySelectorAll('.av-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === id));
    const rows = TABS.find((t) => t[0] === id)[2];
    const L = this.look;
    this.body.innerHTML = rows
      .map(([kind, key, label]) => {
        if (kind === 'style') {
          return `<div class="av-row"><div class="styles">${AVATAR_OPTIONS[key]
            .map((v) => `<button class="chipbtn${L[key] === v ? ' on' : ''}" data-key="${key}" data-val="${v}">${LABELS[v]}</button>`)
            .join('')}</div></div>`;
        }
        if (kind === 'toggles') {
          return `<div class="av-row"><div class="styles">${['backpack', 'cap', 'glasses', 'headphones']
            .map((k) => `<button class="chipbtn tog${L[k] ? ' on' : ''}" data-toggle="${k}">${L[k] ? icon('check') : ''}${LABELS[k]}</button>`)
            .join('')}</div></div>`;
        }
        const opts = key === 'packColor' || key === 'capColor' ? AVATAR_OPTIONS.accColor : AVATAR_OPTIONS[key];
        const off = (key === 'packColor' && !L.backpack) || (key === 'capColor' && !L.cap);
        return `<div class="av-row${off ? ' off' : ''}"><label>${label}</label><div class="swatches">${opts
          .map((c) => `<button class="sw${L[key] === c ? ' on' : ''}" style="--c:${c}" data-key="${key}" data-val="${c}" aria-label="${c}"></button>`)
          .join('')}</div></div>`;
      })
      .join('');
  }

  _onPick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const next = { ...this.look };
    if (b.dataset.toggle) next[b.dataset.toggle] = !next[b.dataset.toggle];
    else next[b.dataset.key] = b.dataset.val;
    this.set(next);
  }

  _initPreview(canvas) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      canvas.replaceWith(Object.assign(document.createElement('div'), { className: 'av-nogl', textContent: 'Preview unavailable' }));
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff6e0', '#2a3d55', 2.2));
    const key = new THREE.DirectionalLight('#ffffff', 2.4);
    key.position.set(2, 3.5, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#eaaa00', 1.6);
    rim.position.set(-3, 2, -2.5);
    scene.add(rim);
    const char = new Character();
    char.applyAvatar(this.look);
    char.setAnim('idle');
    scene.add(char.group);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 1.15, 4.6);
    camera.lookAt(0, 0.92, 0);
    this.renderer = renderer;
    this.char = char;
    this.camera = camera;
    this._spin = 0;

    // drag to turn (mouse / touch); it keeps turning slowly on its own
    let yaw = 0.5, vel = 0.35, drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drag == null) return;
      yaw += (e.clientX - drag) * 0.012;
      vel = (e.clientX - drag) * 0.6;
      drag = e.clientX;
    });
    const up = () => (drag = null);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    const loop = () => {
      if (!this.renderer) return;
      this._raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (drag == null) {
        vel += ((reduce ? 0 : 0.35) - vel) * Math.min(1, dt * 1.5);
        yaw += vel * dt + this._spin * dt * 6;
        this._spin = Math.max(0, this._spin - dt);
      }
      char.group.rotation.y = yaw;
      char.update(dt);
      this._resize();
      renderer.render(scene, camera);
    };
    loop();
  }

  _resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h || (w === this._w && h === this._h)) return;
    this._w = w;
    this._h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // framed by height; only very narrow stages pull back to keep the arms in view
    this.camera.position.z = 4.6 * Math.max(1, 0.32 / this.camera.aspect);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    if (this.renderer) {
      // geometries / materials are shared with the in-game character: only free the context
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
    this.el.remove();
  }
}
