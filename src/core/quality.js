// Adaptive render resolution: keeps the frame rate up on weak GPUs by trading pixels (and shadows).
export class Quality {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, opts.maxRatio ?? 1.75);
    this.minRatio = opts.minRatio ?? 0.6;
    this.ratio = Math.min(this.maxRatio, opts.startRatio ?? 1.25);
    this.auto = true;
    this.acc = 0;
    this.frames = 0;
    this.fps = 60;
    this.cool = 2.5;
    this.onLow = opts.onLow || (() => {});
    this.lowTriggered = false;
    renderer.setPixelRatio(this.ratio);
  }

  setRatio(r) {
    r = Math.max(this.minRatio, Math.min(this.maxRatio, r));
    if (Math.abs(r - this.ratio) < 0.01) return;
    this.ratio = r;
    this.renderer.setPixelRatio(r);
  }

  update(dt) {
    this.acc += dt;
    this.frames++;
    if (this.acc < 0.75) return;
    this.fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    if (!this.auto) return;
    this.cool -= 0.75;
    if (this.cool > 0) return;
    if (this.fps < 44) {
      if (this.ratio <= this.minRatio + 0.01 || this.fps < 26) {
        if (!this.lowTriggered) {
          this.lowTriggered = true;
          this.onLow();
        }
      }
      this.setRatio(this.ratio - (this.fps < 30 ? 0.25 : 0.12));
      this.cool = 1.5;
    } else if (this.fps > 57 && this.ratio < this.maxRatio) {
      this.setRatio(this.ratio + 0.08);
      this.cool = 3;
    }
  }
}
