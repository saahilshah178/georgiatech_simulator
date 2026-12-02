// Thin street furniture vs. cars: light poles, hydrants, bins and bollards give way to a car (a
// jolt, then it drives on); trees, statues, parked cars and anything thick stay solid.

const BREAKABLE = new Set(['pole', 'hydrant', 'bin', 'bollard', 'meter', 'post', 'lamp', 'bench', 'sign']);
const MAX_BREAKABLE_R = 0.4;
const _near = [];
// circles smashed recently: one pole is one jolt, not one per frame of overlap
const _smashedAt = new WeakMap();

export const isBreakable = (c) => BREAKABLE.has(c.kind) && c.r <= MAX_BREAKABLE_R;
export const isSolidForCars = (c) => !isBreakable(c);

/**
 * Push `pos` (feet at pos.y) out of the thin obstacles `solid(c)` accepts. Fills `out`:
 *   { hit, nx, nz, circle } for the deepest solid contact, and `smashed` = a non-solid circle the body
 *   newly overlaps (null if none). `now` = game time (s).
 */
export function resolveThin(collision, pos, radius, solid, now, out) {
  out.hit = false;
  out.circle = null;
  out.smashed = null;
  let best = 0;
  const list = collision.circlesNear(pos.x, pos.z, radius + 1.5, _near);
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (pos.y >= o.top) continue;
    const dx = pos.x - o.x;
    const dz = pos.z - o.z;
    const rr = radius + o.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr) continue;
    if (!solid(o)) {
      const t = _smashedAt.get(o);
      _smashedAt.set(o, now);
      if (t === undefined || now - t > 1) out.smashed = o;
      continue;
    }
    const d = Math.sqrt(d2) || 1e-4;
    const push = rr - d;
    pos.x += (dx / d) * push;
    pos.z += (dz / d) * push;
    if (push > best) {
      best = push;
      out.hit = true;
      out.nx = dx / d;
      out.nz = dz / d;
      out.circle = o;
    }
  }
  return out;
}
