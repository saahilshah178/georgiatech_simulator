import * as THREE from 'three';

// Pooled speech bubbles: a few canvas-texture sprites that follow an NPC's head and fade out.
const POOL = 4;
const W = 512, H = 128;
const LIFE = 3.2;

export class Bubbles {
  constructor(scene) {
    this.items = [];
    for (let i = 0; i < POOL; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false });
      const sprite = new THREE.Sprite(mat);
      sprite.center.set(0.5, 0);
      sprite.visible = false;
      sprite.renderOrder = 10;
      scene.add(sprite);
      this.items.push({ sprite, canvas, tex, mat, owner: null, t: 0, life: 0, aspect: 4, x: 0, y: 0, z: 0 });
    }
  }

  get active() {
    let n = 0;
    for (const it of this.items) if (it.owner) n++;
    return n;
  }

  /** Is `owner` currently speaking? */
  speaking(owner) {
    for (const it of this.items) if (it.owner === owner) return true;
    return false;
  }

  /** Show `text` above `owner` ({x,y,z,headY}). `force` replaces the oldest bubble when all are busy. */
  say(owner, text, force = false) {
    let slot = null;
    for (const it of this.items) {
      if (it.owner === owner) {
        slot = it;
        break;
      }
    }
    if (!slot) slot = this.items.find((it) => !it.owner);
    if (!slot && force) slot = this.items.reduce((a, b) => (a.t > b.t ? a : b));
    if (!slot) return false;
    this._draw(slot, text);
    slot.owner = owner;
    slot.t = 0;
    slot.life = LIFE + Math.min(1.5, text.length * 0.02);
    slot.sprite.visible = true;
    return true;
  }

  release(owner) {
    for (const it of this.items) {
      if (it.owner === owner) {
        it.owner = null;
        it.sprite.visible = false;
      }
    }
  }

  _draw(it, text) {
    const ctx = it.canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    let size = 34;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    let tw = ctx.measureText(text).width;
    while (tw > W - 50 && size > 20) {
      size -= 2;
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      tw = ctx.measureText(text).width;
    }
    const bw = Math.min(W - 8, tw + 40);
    const bh = size + 30;
    const x0 = (W - bw) / 2, y0 = H - bh - 22;
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeStyle = 'rgba(0,48,87,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x0, y0, bw, bh, 18);
    ctx.moveTo(W / 2 - 14, y0 + bh);
    ctx.lineTo(W / 2, H - 4);
    ctx.lineTo(W / 2 + 14, y0 + bh);
    ctx.fill();
    ctx.stroke();
    // cover the stroke between bubble and tail
    ctx.fillRect(W / 2 - 12, y0 + bh - 4, 24, 6);
    ctx.fillStyle = '#0b2540';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // truncate if still too long
    let t = text;
    while (ctx.measureText(t).width > bw - 24 && t.length > 4) t = t.slice(0, -2);
    if (t !== text) t = t.slice(0, -1) + '…';
    ctx.fillText(t, W / 2, y0 + bh / 2 + 1);
    it.tex.needsUpdate = true;
    // world size (canvas is 4:1): readable at ~10 m without dominating the view
    it.sprite.scale.set(3.2, 3.2 / 4, 1);
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.owner) continue;
      it.t += dt;
      const o = it.owner;
      if (it.t >= it.life || o.gone) {
        it.owner = null;
        it.sprite.visible = false;
        continue;
      }
      const fade = Math.min(1, it.t / 0.2, (it.life - it.t) / 0.5);
      it.mat.opacity = fade;
      it.sprite.position.set(o.x, o.y + (o.headY || 1.9) + 0.15 * (1 - Math.min(1, it.t / 0.2)), o.z);
    }
  }
}
