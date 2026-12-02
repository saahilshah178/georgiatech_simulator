// Keyboard / mouse / touch input state. Read it from update(); call input.endFrame() once per frame.
const down = new Set();
const pressedThisFrame = new Set();
const releasedThisFrame = new Set();

export const input = {
  enabled: true,
  /** dx/dy: pixels moved this frame (pointer lock, or dragging with either button); wheel: pixels scrolled. */
  mouse: { dx: 0, dy: 0, wheel: 0, left: false, right: false, leftPressed: false, rightPressed: false, leftReleased: false },
  pointerLocked: false,
  /** Virtual axes written by touch controls (added to the keyboard axes). */
  touch: { x: 0, y: 0, lookX: 0, lookY: 0, active: false },
  virtual: new Set(), // virtual key codes held by on-screen buttons

  down(code) {
    return this.enabled && (down.has(code) || this.virtual.has(code));
  },
  pressed(code) {
    return this.enabled && pressedThisFrame.has(code);
  },
  released(code) {
    return releasedThisFrame.has(code);
  },
  any(...codes) {
    for (const c of codes) if (this.down(c)) return true;
    return false;
  },
  /** -1..1 : A/D or arrows (right positive). */
  get axisX() {
    if (!this.enabled) return 0;
    let v = 0;
    if (down.has('KeyD') || down.has('ArrowRight')) v += 1;
    if (down.has('KeyA') || down.has('ArrowLeft')) v -= 1;
    v += this.touch.x;
    return Math.max(-1, Math.min(1, v));
  },
  /** -1..1 : W/S or arrows (forward positive). */
  get axisY() {
    if (!this.enabled) return 0;
    let v = 0;
    if (down.has('KeyW') || down.has('ArrowUp')) v += 1;
    if (down.has('KeyS') || down.has('ArrowDown')) v -= 1;
    v += this.touch.y;
    return Math.max(-1, Math.min(1, v));
  },
  get sprint() {
    return this.down('ShiftLeft') || this.down('ShiftRight');
  },
  /** Simulate a key press (used by touch buttons and tests). */
  press(code) {
    if (!down.has(code)) pressedThisFrame.add(code);
    down.add(code);
  },
  release(code) {
    if (down.has(code)) releasedThisFrame.add(code);
    down.delete(code);
  },
  endFrame() {
    pressedThisFrame.clear();
    releasedThisFrame.clear();
    const m = this.mouse;
    m.dx = 0;
    m.dy = 0;
    m.wheel = 0;
    m.leftPressed = false;
    m.rightPressed = false;
    m.leftReleased = false;
  },
  releaseAll() {
    down.clear();
    this.virtual.clear();
    this.mouse.left = false;
    this.mouse.right = false;
  },
};

const MAX_EVENT_DELTA = 400;
const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

export function attachInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.metaKey || e.ctrlKey) return;
    input.press(e.code);
  });
  window.addEventListener('keyup', (e) => {
    input.release(e.code);
  });
  window.addEventListener('blur', () => input.releaseAll());

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouse.left = true;
      input.mouse.leftPressed = true;
    }
    if (e.button === 2) {
      input.mouse.right = true;
      input.mouse.rightPressed = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      if (input.mouse.left) input.mouse.leftReleased = true;
      input.mouse.left = false;
    }
    if (e.button === 2) input.mouse.right = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!(input.pointerLocked || input.mouse.left || input.mouse.right)) return;
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    // some browsers report a bogus jump of several hundred px when pointer lock engages
    if (dx * dx + dy * dy > MAX_EVENT_DELTA * MAX_EVENT_DELTA) return;
    input.mouse.dx += dx;
    input.mouse.dy += dy;
  });
  canvas.addEventListener('wheel', (e) => {
    // in pixels, so a notched wheel (≈100 per notch) and a trackpad (many small deltas) zoom alike
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    input.mouse.wheel += Math.max(-300, Math.min(300, e.deltaY * unit));
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    input.pointerLocked = document.pointerLockElement === canvas;
  });
}

export function requestPointerLock(canvas) {
  if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignored: not allowed without a gesture */ }
  }
}
