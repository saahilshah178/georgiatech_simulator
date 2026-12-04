// What the athletes on each sports surface do: one small state machine per venue, written in the
// venue's own frame (u along the long axis of the painted court, v across it, metres, ground = 0).
// npc/sports.js owns the athletes (spawning, moving, posing, drawing); a game only sets targets,
// facings, actions and ball flights, so it never touches meshes or the wider world.
//
// Pickup games (src/game/pickup.js): when the player plays, `play.you` is their athlete and
// `play.ctl` their input ({ swing, swungT, aim, kick, du, dv }); every game checks them where a
// person would decide (the swing, the kick, the shot, the tackle) and reports through
// `play.onScore(team or side, points)`, `play.onNote(text)`, and for the batter and the race
// `play.onAtBat(result)` and `play.onFinish(place, seconds)`.

export const ACT = { NONE: 0, READY: 1, SWING: 2, THROW: 3, BAT: 4, CROUCH: 5, KICK: 6, BUMP: 7, REACH: 8, DIVE: 9, CHEER: 10, LOOK: 11 };

// sizes are a little larger than life so the ball can still be followed from the stands or a roof
export const BALLS = {
  tennis: { r: 0.06, color: '#d9f24a' },
  pingpong: { r: 0.035, color: '#ff9c33' },
  soccer: { r: 0.15, color: '#f6f6f2' },
  basket: { r: 0.15, color: '#d2621c' },
  volley: { r: 0.14, color: '#f4efdc' },
  base: { r: 0.07, color: '#faf8f0' },
  football: { r: 0.12, long: 1.65, color: '#7a3c1a' },
};

/** A ball in a venue: held by an athlete, resting, or flying along a chain of parabolic segments. */
export class Ball {
  constructor(kind) {
    this.kind = kind;
    this.r = BALLS[kind].r;
    this.u = 0;
    this.v = 0;
    this.h = this.r;
    this.on = false;
    this.holder = null;
    this.mode = 'carry';
    this.segs = [];
    this.t = 0;
  }

  place(u, v, h = this.r) {
    this.segs.length = 0;
    this.holder = null;
    this.u = u;
    this.v = v;
    this.h = h;
    this.on = true;
    return this;
  }

  hold(a, mode = 'carry') {
    this.segs.length = 0;
    this.holder = a;
    this.mode = mode;
    this.on = true;
    return this;
  }

  /** Fly to (u, v, h) in T seconds, rising `apex` metres above the straight line; chains after earlier flights. */
  to(u, v, h, T, apex = 0) {
    const last = this.segs[this.segs.length - 1];
    if (!last) this.t = 0;
    this.holder = null;
    this.on = true;
    this.segs.push({ u0: last ? last.u1 : this.u, v0: last ? last.v1 : this.v, h0: last ? last.h1 : this.h, u1: u, v1: v, h1: Math.max(this.r, h), T: Math.max(0.05, T), apex });
    return this;
  }

  get flying() {
    return this.segs.length > 0;
  }

  /** Seconds until the current chain of flights ends. */
  get left() {
    let s = -this.t;
    for (const g of this.segs) s += g.T;
    return Math.max(0, s);
  }

  /** Where the current chain of flights ends. */
  get end() {
    const g = this.segs[this.segs.length - 1];
    return g ? { u: g.u1, v: g.v1 } : { u: this.u, v: this.v };
  }

  update(dt) {
    if (this.holder || !this.segs.length) return;
    this.t += dt;
    let g = this.segs[0];
    while (g && this.t >= g.T) {
      this.t -= g.T;
      this.u = g.u1;
      this.v = g.v1;
      this.h = g.h1;
      this.segs.shift();
      g = this.segs[0];
    }
    if (!g) {
      this.t = 0;
      return;
    }
    const s = this.t / g.T;
    this.u = g.u0 + (g.u1 - g.u0) * s;
    this.v = g.v0 + (g.v1 - g.v0) * s;
    this.h = g.h0 + (g.h1 - g.h0) * s + 4 * g.apex * s * (1 - s);
  }
}

// ── looks ───────────────────────────────────────────────────────────────────────────────────
const TOPS = ['#f4f4f0', '#f4f4f0', '#003057', '#b3a369', '#eaaa00', '#2a8a8a', '#d98aa8', '#8fb7d9', '#e0773a', '#24272c', '#4c7a3f', '#a83232', '#6a5acd'];
const SHORTS = ['#f4f4f0', '#25272b', '#25272b', '#003057', '#3a4f73', '#6a6d72'];
const SHOES = ['#f2f2f2', '#f2f2f2', '#222222', '#2a4a8a', '#e0563a', '#c9d63a'];
const GOLD = '#b3a369', NAVY = '#003057', WHITE = '#f4f4f0';

/** Casual sports kit: a T-shirt or tank top, shorts, bare shins. */
function casual(r, extra = {}) {
  const shirt = r.pick(TOPS);
  return { shirt, sleeve: r() < 0.4 ? 'skin' : shirt, thigh: r.pick(SHORTS), shin: 'skin', shoe: r.pick(SHOES), ...extra };
}

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const dist = (a, u, v) => Math.hypot(a.u - u, a.v - v);
function nearest(list, u, v, skip) {
  let best = null, bd = Infinity;
  for (const a of list) {
    if (a === skip || a.down) continue;
    const d = dist(a, u, v);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

// ── tennis and table tennis ─────────────────────────────────────────────────────────────────
class Tennis {
  constructor(v, sys, table = false) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    this.table = table;
    const doubles = !table && !sys.lite && this.r() < 0.4;
    this.hl = v.hl;
    this.hw = doubles || table ? v.hw : v.hw * 0.75;
    this.floor = table ? 0.78 : 0;
    this.hitH = table ? 1.0 : 0.95;
    this.p = [];
    const n = doubles ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = sys.spawn(v, casual(this.r, { item: table ? 0 : 1, gear: this.r() < 0.3 ? 1 : 0 }));
      a.side = i % 2 ? -1 : 1;
      a.slot = doubles ? (i < 2 ? -1 : 1) : 0;
      this.p.push(a);
    }
    this.ball = sys.ball(v, table ? 'pingpong' : 'tennis');
    this.server = 0;
    this.wide = 0;
    this.reset();
  }

  home(a) {
    return [a.side * (this.hl + (this.table ? 0.7 : 0.9)), a.slot * this.hw * 0.5];
  }

  reset() {
    this.state = 'serve';
    this.t = 0;
    this.rally = 0;
    this.recv = null;
    this.server = (this.server + 1) % this.p.length;
    const s = this.p[this.server];
    this.serveV = this.table ? 0 : (this.r() < 0.5 ? -1 : 1) * this.hw * 0.3;
    this.serveAt = s.you ? Infinity : 1.6; // the player serves when they swing
    this.ball.hold(s, 'hand');
    for (const a of this.p) a.follow = 0;
  }

  update(dt) {
    const r = this.r;
    this.t += dt;
    for (const a of this.p) {
      a.look(-a.side * this.hl, 0);
      if (a.follow > 0) {
        a.follow -= dt;
        a.set(ACT.SWING, 1 - Math.max(0, a.follow) / 0.35, a.backhand);
      } else a.set(ACT.READY);
      if (a !== this.recv) {
        const [hu, hv] = this.home(a);
        a.go(hu, hv + (this.state === 'rally' ? this.ball.v * 0.3 : 0), 4);
      }
    }
    if (this.state === 'serve') {
      const s = this.p[this.server];
      s.go(s.side * (this.hl + (this.table ? 0.5 : 0.3)), this.serveV, 3);
      if (s.you && this.serveAt === Infinity && this.t > 0.6 && this.ctl?.swing) this.serveAt = this.t;
      const at = this.serveAt;
      if (this.t > at && this.ball.holder === s) {
        this.ball.place(this.ball.u, this.ball.v, this.ball.h).to(this.ball.u, this.ball.v, this.table ? 1.3 : 2.8, 0.55);
      }
      if (this.t > at) s.set(ACT.THROW, (this.t - at) / 0.6);
      if (this.t > at + 0.55) {
        s.follow = 0;
        this.shot(s);
        this.state = 'rally';
      }
    } else if (this.state === 'rally') {
      const a = this.recv;
      const left = this.ball.left;
      if (left < 0.45) a.set(ACT.SWING, -1 + (0.45 - left) / 0.45, a.backhand);
      if (!this.ball.flying) {
        let miss;
        if (a.you) {
          // the player has to be there and swing in time
          const ctl = this.ctl;
          miss = !(ctl && ctl.swungT < 0.7 && dist(a, this.ball.u, this.ball.v) < (this.table ? 1.1 : 1.9));
          if (ctl && !miss) ctl.swungT = 99;
        } else miss = r() < Math.min(0.45, 0.06 + this.rally * 0.03 + this.wide);
        a.follow = 0.35;
        if (miss) {
          this.onScore?.(-a.side);
          const toNet = r() < 0.5;
          const b = this.ball;
          if (toNet) b.to(-a.side * 0.15, b.v + r.range(-1, 1), this.floor + 0.5, 0.45, 0.4).to(-a.side * 0.6, b.v, this.floor + this.ball.r, 0.3, 0);
          else b.to(-a.side * (this.hl + r.range(3, 6)), clamp(b.v + r.range(-4, 4), -this.hw - 2, this.hw + 2), this.floor, 0.9, 1.2);
          this.state = 'point';
          this.t = 0;
          this.recv = null;
        } else this.shot(a);
      }
    } else if (this.state === 'point') {
      if (this.t > 2.6) this.reset();
    }
  }

  shot(hitter) {
    const r = this.r, side = -hitter.side;
    const cu = side * (this.hl + (this.table ? r.range(0.15, 0.45) : r.range(-1.6, 0.8)));
    const rivals = this.p.filter((a) => a.side === side);
    const guess = rivals[Math.floor(r() * rivals.length)];
    let cv = clamp(guess.v + r.range(-3.5, 3.5) * (this.table ? 0.15 : 1), -this.hw * 0.92, this.hw * 0.92);
    this.wide = 0;
    if (hitter.you && this.ctl) {
      // the player aims where they look; the wider the angle, the harder to return (and the likelier to miss)
      const aim = clamp(this.ctl.aim, -1, 1);
      cv = clamp(aim * this.hw * 0.88 + r.range(-0.6, 0.6) * (this.table ? 0.2 : 1), -this.hw * 0.95, this.hw * 0.95);
      this.wide = Math.max(0, Math.abs(aim) - 0.4) * 0.35;
    }
    const recv = nearest(rivals, cu, cv) || guess;
    const b = this.ball;
    if (b.holder) b.place(b.u, b.v, b.h);
    const d = Math.hypot(cu - b.u, cv - b.v);
    const T = d / (this.table ? r.range(5, 7) : r.range(15, 21));
    const f = 0.68;
    const bu = b.u + (cu - b.u) * f, bv = b.v + (cv - b.v) * f;
    b.to(bu, bv, this.floor + b.r, T * f, this.table ? 0.2 : 1.3).to(cu, cv, this.hitH, T * (1 - f), this.table ? 0.12 : 0.8);
    recv.backhand = r() < 0.3;
    // stand so the ball passes on the racket side (right for a forehand)
    recv.go(cu + side * 0.2, cv + (recv.backhand ? -1 : 1) * side * 0.75, this.table ? 3 : 6);
    this.recv = recv;
    this.rally++;
  }
}

// ── volleyball (beach 2 v 2 on sand, 3 v 3 on a hard court) ─────────────────────────────────
class Volley {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    const r = this.r;
    const n = v.sand || sys.lite ? 2 : 3;
    this.hl = v.hl;
    this.hw = v.hw;
    this.p = [];
    const teamTop = [r.pick(TOPS), r.pick(TOPS)];
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < n; i++) {
        const look = v.sand ? casual(r) : { shirt: teamTop[(side + 1) / 2], sleeve: 'skin', thigh: '#25272b', shin: 'skin', shoe: WHITE };
        if (v.sand) look.shoe = 'skin';
        const a = sys.spawn(v, look);
        a.side = side;
        a.slot = n === 2 ? (i ? 1 : -1) : i - 1;
        this.p.push(a);
      }
    }
    this.ball = sys.ball(v, 'volley');
    this.serveSide = 1;
    this.reset();
  }

  reset() {
    this.state = 'serve';
    this.t = 0;
    this.touch = 0;
    this.next = null;
    const team = this.p.filter((a) => a.side === this.serveSide);
    const me = team.find((a) => a.you);
    this.server = me && this.r() < 0.5 ? me : team[Math.floor(this.r() * team.length)];
    this.serveAt = this.server.you ? Infinity : 1.8; // the player serves when they swing
    this.ball.hold(this.server, 'hand');
  }

  /** The point is over: whoever let it drop loses it. */
  lost(a) {
    this.serveSide = -a.side;
    this.onScore?.(-a.side);
    this.state = 'point';
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    const b = this.ball;
    for (const a of this.p) {
      a.look(-a.side * this.hl, a.v * 0.5);
      a.set(ACT.READY);
      a.jump = 0;
      if (a !== this.next && a !== this.server) a.go(a.side * this.hl * 0.55, a.slot * this.hw * 0.5, 4);
    }
    if (this.state === 'serve') {
      const s = this.server;
      s.go(s.side * (this.hl + 1.2), s.slot * this.hw * 0.3, 3);
      if (s.you && this.serveAt === Infinity && this.t > 0.6 && this.ctl?.swing) this.serveAt = this.t;
      const at = this.serveAt;
      if (this.t > at && b.holder === s) b.place(s.u, s.v, 1.6).to(s.u, s.v, 3.2, 0.5);
      if (this.t > at) s.set(ACT.THROW, (this.t - at) / 0.55);
      if (this.t > at + 0.55) {
        this.over(s, 1.7, 3.5);
        this.state = 'rally';
        this.server = null;
      }
      return;
    }
    if (this.state === 'point') {
      if (this.t > 3) this.reset();
      return;
    }
    const a = this.next;
    const left = b.left;
    if (this.touch === 0) {
      if (left < 0.6) a.set(ACT.BUMP);
    } else if (this.touch === 1) {
      if (left < 0.7) a.set(ACT.REACH, 0);
    } else if (left < 0.55) {
      a.set(ACT.THROW, (0.55 - left) / 0.5);
      a.jump = Math.sin(Math.min(1, (0.75 - left) / 0.75) * Math.PI) * 0.7;
      a.go(a.side * 1.2, this.hitV, 4);
    }
    if (b.flying) return;
    // the player has to be under it and swing as it comes down
    const ctl = this.ctl;
    const miss = a.you ? !(ctl && ctl.swungT < 0.8 && dist(a, b.u, b.v) < (this.touch === 0 ? 1.8 : 2.2)) : this.r() < 0.13;
    if (a.you && ctl && !miss) ctl.swungT = 99;
    if (miss) {
      // shanked or never reached: the ball drops in and the rally is over
      b.to(b.u + this.r.range(-2, 2), b.v + this.r.range(-2, 2), b.r, 0.45, 0.3);
      a.set(ACT.BUMP);
      this.lost(a);
      return;
    }
    const side = a.side;
    const mates = this.p.filter((o) => o.side === side && o !== a);
    if (this.touch === 0) {
      // pass up to the setter's spot near the net (the player is left free to hit)
      const setter = mates.find((o) => !o.you) || mates[0] || a;
      this.touch = 1;
      this.next = setter;
      b.to(side * 1.6, 0, 2.4, 1.25, 2.6);
      setter.go(side * 1.8, 0.4 * side, 5);
    } else if (this.touch === 1) {
      const you = mates.find((o) => o.you);
      const hitter = you && this.r() < 0.7 ? you : mates.length ? mates[Math.floor(this.r() * mates.length)] : a;
      this.touch = 2;
      this.next = hitter;
      this.hitV = (hitter.slot || 1) * this.hw * 0.45;
      b.to(side * 1.3, this.hitV, 3.1, 1.0, 1.8);
      hitter.go(side * 3.2, this.hitV, 5);
    } else {
      this.over(a, 0.75, 0.25, 0.9);
    }
  }

  /** Send the ball over the net to a spot on the other side; whoever is nearest goes for it. */
  over(from, T, apex, h = 1.0) {
    const r = this.r, side = -from.side;
    const tu = side * this.hl * r.range(0.3, 0.9);
    // the player puts it where they look
    const tv = from.you && this.ctl ? clamp(this.ctl.aim * this.hw + r.range(-1, 1), -this.hw * 0.9, this.hw * 0.9) : this.hw * r.range(-0.85, 0.85);
    const b = this.ball;
    if (b.holder) b.place(b.u, b.v, 3.0);
    b.to(tu, tv, h, T, apex);
    const rivals = this.p.filter((o) => o.side === side);
    const recv = nearest(rivals, tu, tv) || rivals[0];
    recv.go(tu + side * 0.4, tv, 6);
    this.next = recv;
    this.touch = 0;
  }
}

// ── basketball: 2 v 2 to one hoop, a game at each end of a full-length court ────────────────
class Hoops {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    const r = this.r;
    const ends = v.hl * 2 >= 25 ? [1, -1] : [r() < 0.5 ? 1 : -1];
    this.games = ends.map((end) => {
      const tops = [[WHITE, '#25272b'], [r.pick(['#e8772e', '#2a6fb0', '#a83232', '#3a8a4a']), '#3a4f73']];
      const teams = tops.map(([shirt, shorts]) => [0, 1].map(() => sys.spawn(v, { shirt, sleeve: 'skin', thigh: shorts, shin: 'skin', shoe: r.pick(SHOES) })));
      const hu = end * (v.hl - 1.575);
      return { end, hu, teams, off: 0, ball: sys.ball(v, 'basket'), holder: null, t: 0, holdT: 2, passes: 0, state: 'check', target: null, spots: [0, 2] };
    });
    this.reset();
  }

  spot(g, i) {
    const a = (i / 4 - 0.5) * 2.2;
    const R = Math.min(5.8, this.v.hl * 0.6);
    return [g.hu - g.end * Math.cos(a) * R, clamp(Math.sin(a) * R, -this.v.hw + 0.8, this.v.hw - 0.8)];
  }

  reset() {
    for (const g of this.games) {
      g.state = 'check';
      g.t = 0;
      g.holder = g.teams[g.off][0];
      g.ball.hold(g.holder, 'dribble');
    }
  }

  update(dt) {
    for (const g of this.games) this.play(g, dt);
  }

  play(g, dt) {
    const r = this.r, b = g.ball;
    g.t += dt;
    const off = g.teams[g.off], def = g.teams[1 - g.off];
    const me = this.you && (off.includes(this.you) || def.includes(this.you)) ? this.you : null;
    const press = !!(me && this.ctl?.swing);
    const top = [g.hu - g.end * Math.min(7, this.v.hl * 0.65), 0];
    for (let i = 0; i < 2; i++) {
      const o = off[i], d = def[i];
      o.jump = 0;
      d.jump = 0;
      if (o !== g.holder && o !== g.target) {
        const [su, sv] = this.spot(g, g.spots[i]);
        o.go(su, sv, 3.5);
        o.look(b.u, b.v);
        o.set(ACT.READY);
      }
      // defenders sit between their man and the rim
      const dx = g.hu - o.u, dv = -o.v, l = Math.hypot(dx, dv) || 1;
      d.go(o.u + (dx / l) * 1.3, o.v + (dv / l) * 1.3, 5);
      d.look(o.u, o.v);
      d.set(ACT.READY);
    }
    if (g.t > 3 && r() < dt * 0.5) g.spots[r() < 0.5 ? 0 : 1] = Math.floor(r() * 5);
    const h = g.holder;
    // the player on defence: Space with the ball in reach is a swipe at it
    g.swipeT = (g.swipeT || 0) - dt;
    if (me && press && g.swipeT <= 0 && def.includes(me) && h && (g.state === 'play' || g.state === 'check') && dist(me, h.u, h.v) < 1.4) {
      // one swipe a second, and most of them miss
      g.swipeT = 1;
      if (r() < 0.3) {
        g.off = 1 - g.off;
        g.holder = me;
        b.hold(me, 'dribble');
        g.state = 'check';
        g.t = 0;
        g.passes = 0;
        this.onNote?.('Steal! Take it back to the top.');
      } else this.onNote?.('Swiped at air.');
      return;
    }
    if (g.state === 'check') {
      h.go(top[0], top[1], 3);
      h.look(g.hu, 0);
      h.set(ACT.NONE);
      if (dist(h, top[0], top[1]) < 1 || g.t > 5) {
        g.state = 'play';
        g.t = 0;
        g.holdT = r.range(1.2, 2.5);
        g.passes = 0;
      }
      return;
    }
    if (g.state === 'play' && h === me) {
      // the player's ball: facing the rim (or under it) Space shoots, otherwise it's a pass
      if (!press) return;
      const mate = off[0] === h ? off[1] : off[0];
      const tu = g.hu - h.u, tv = -h.v, l = Math.hypot(tu, tv) || 1;
      const ctl = this.ctl;
      if (l < 2.5 || (ctl.du * tu + ctl.dv * tv) / l > 0.75) {
        g.state = 'shoot';
        g.drive = false;
        g.t = 1.45;
      } else {
        b.place(h.u, h.v, 1.2).to(mate.u, mate.v, 1.2, Math.hypot(mate.u - h.u, mate.v - h.v) / 9 + 0.15, 0.3);
        g.holder = null;
        g.target = mate;
        g.passes++;
        g.state = 'pass';
      }
      return;
    }
    if (g.state === 'play') {
      const [su, sv] = this.spot(g, g.spots[off.indexOf(h)]);
      h.go(su, sv, 3);
      h.look(g.hu, 0);
      h.set(ACT.NONE);
      g.holdT -= dt;
      if (g.holdT > 0) return;
      const mate = off[0] === h ? off[1] : off[0];
      if (g.passes >= 2 && r() < 0.55) {
        g.state = 'shoot';
        g.t = 0;
        g.drive = r() < 0.35;
      } else {
        b.place(b.u, b.v, 1.2).to(mate.u, mate.v, 1.2, Math.hypot(mate.u - b.u, mate.v - b.v) / 9 + 0.15, 0.3);
        g.holder = null;
        g.target = mate;
        g.passes++;
        g.state = 'pass';
      }
      return;
    }
    if (g.state === 'pass') {
      const m = g.target;
      m.go(b.end.u, b.end.v, 3);
      m.look(b.u, b.v);
      if (!b.flying) {
        if (m === me && dist(me, b.u, b.v) > 1.8) {
          // a pass to the player that they weren't there for
          b.to(b.u + r.range(-1.5, 1.5), b.v + r.range(-1.5, 1.5), b.r, 0.5, 0.4);
          g.target = null;
          g.make = false;
          g.shooter = null;
          g.state = 'loose';
          g.t = 0;
          return;
        }
        g.holder = m;
        g.target = null;
        b.hold(m, 'dribble');
        g.state = 'play';
        g.holdT = r.range(1, 2.4);
      }
      return;
    }
    if (g.state === 'shoot') {
      // pull up (or drive to the rim), rise, release at the top of the jump
      if (g.drive && g.t < 1.2) {
        h.go(g.hu - g.end * 1.2, 0.4, 5);
        return;
      }
      if (g.drive) g.t = Math.max(g.t, 1.2);
      const k = (g.t - 1.2) / 0.6;
      h.go(h.u, h.v, 0);
      h.look(g.hu, 0);
      h.set(ACT.REACH, 0);
      h.jump = Math.sin(clamp(k, 0, 1) * Math.PI) * 0.45;
      if (k >= 0.5) {
        const d = Math.hypot(g.hu - h.u, h.v);
        b.place(h.u, h.v, 2.6).to(g.hu - g.end * 0.05, 0, 3.2, 0.5 + d * 0.06, 1 + d * 0.12);
        // closer is likelier; a hand in the face halves it
        let p = h === me ? clamp(0.85 - d * 0.075, 0.22, 0.8) : 0.5;
        const guard = nearest(def, h.u, h.v);
        if (guard && dist(guard, h.u, h.v) < (guard === me ? 1.5 : 1.1)) p *= guard === me ? 0.45 : 0.75;
        g.make = r() < p;
        if (g.make && me) this.onScore?.(g.teams.indexOf(off), d > 6.75 ? 2 : 1);
        if (g.make) b.to(g.hu, 0, 0.3, 0.45, 0).to(g.hu - g.end * r.range(0.5, 1.5), r.range(-1, 1), b.r, 0.45, 0.5);
        else b.to(g.hu - g.end * r.range(1.5, 3.5), r.range(-3, 3), 1.2, 0.6, 1.0).to(g.hu - g.end * r.range(3, 5), r.range(-3, 3), b.r, 0.4, 0.3);
        g.holder = null;
        g.state = 'loose';
        g.t = 0;
        g.shooter = h;
      }
      return;
    }
    if (g.state === 'loose') {
      // the rebound (or the made ball) goes to whoever reaches it first
      const all = off.concat(def).filter((a) => a !== me && (g.make || a !== g.shooter));
      const e = b.end;
      let chase = nearest(all, e.u, e.v);
      if (chase) {
        chase.go(e.u, e.v, 5.5);
        chase.look(b.u, b.v);
      }
      // the player gets it by getting there first
      if (me && g.t > 0.3 && !b.flying && dist(me, b.u, b.v) < 1.1) chase = me;
      if (g.t > 0.5 && !b.flying && chase && dist(chase, b.u, b.v) < (chase === me ? 1.1 : 0.8)) {
        const theirs = def.includes(chase);
        if (theirs || g.make) g.off = 1 - g.off;
        g.holder = g.make && !theirs ? g.teams[g.off][0] : chase;
        b.hold(g.holder, 'dribble');
        g.state = theirs || g.make ? 'check' : 'play';
        g.holdT = 1;
        g.passes = 0;
        g.t = 0;
      } else if (g.t > 8) {
        this.reset();
      }
    }
  }
}

// ── American football: an 11 v 11 scrimmage (7 v 7 on low settings) ─────────────────────────
const O11 = [['OL', 0.7, 0], ['OL', 0.7, -1.3], ['OL', 0.7, 1.3], ['OL', 0.8, -2.6], ['OL', 0.8, 2.6], ['QB', 4.5, 0], ['RB', 6.8, 1.0], ['WR', 0.8, -0.72], ['WR', 0.8, 0.72], ['WR', 1.6, -0.4], ['TE', 0.9, 3.9]];
const D11 = [['DL', 1.0, -3.4], ['DL', 1.0, -1.0], ['DL', 1.0, 1.0], ['DL', 1.0, 3.4], ['LB', 4.5, -4], ['LB', 4.5, 0], ['LB', 4.5, 4], ['CB', 6.5, -0.72], ['CB', 6.5, 0.72], ['S', 13, -8], ['S', 13, 8]];
const O7 = [O11[0], O11[1], O11[2], O11[5], O11[6], O11[7], O11[8]];
const D7 = [['DL', 1.0, -1.2], ['DL', 1.0, 1.2], ['LB', 4.5, -3], ['LB', 4.5, 3], ['CB', 6.5, -0.72], ['CB', 6.5, 0.72], ['S', 12, 0]];
const FB_KITS = [
  { shirt: WHITE, sleeve: WHITE, thigh: GOLD, shin: WHITE, shoe: '#1c1c1c', gear: 2, gearA: GOLD, gearB: NAVY },
  { shirt: '#8b1e2d', sleeve: '#8b1e2d', thigh: '#d9d6cf', shin: '#8b1e2d', shoe: '#1c1c1c', gear: 2, gearA: WHITE, gearB: '#8b1e2d' },
];

class Football {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    this.off = sys.lite ? O7 : O11;
    this.def = sys.lite ? D7 : D11;
    this.teams = FB_KITS.map((kit) => this.off.map(() => sys.spawn(v, { ...kit, scale: 1.04 + this.r() * 0.12 })));
    this.ball = sys.ball(v, 'football');
    this.hl = v.hl;
    this.hw = v.hw;
    this.ez = v.hl * 2 * 0.083;
    this.gl = v.hl - this.ez;
    this.poss = 0;
    this.dir = 1;
    this.los = -this.gl + 23;
    this.down = 1;
    this.reset();
  }

  reset() {
    this.state = 'huddle';
    this.t = 0;
    this.carrier = null;
    this.ball.place(this.los, 0, 0.13);
    this.ball.on = true;
  }

  /** Spot for formation entry [role, behind/ahead of the line, across], v given as a fraction of the half width when |v| < 1. */
  spot(e, attack) {
    const vv = Math.abs(e[2]) < 1 && e[2] !== 0 ? e[2] * Math.min(this.hw - 4, 22) : e[2];
    return [this.los + (attack ? -1 : 1) * this.dir * e[1], vv];
  }

  update(dt) {
    const b = this.ball, dir = this.dir;
    this.t += dt;
    const O = this.teams[this.poss], D = this.teams[1 - this.poss];
    for (const a of O.concat(D)) {
      a.set(ACT.READY);
      a.look(this.los + (O.includes(a) ? dir : -dir) * 30, a.v);
    }
    if (this.state === 'huddle') {
      const cu = this.los - dir * 8;
      O.forEach((a, i) => {
        const ang = (i / O.length) * Math.PI * 2;
        a.go(cu + Math.cos(ang) * 1.9, Math.sin(ang) * 1.9, 4);
        a.look(cu, 0);
        if (dist(a, cu, 0) < 2.6) a.set(ACT.BUMP);
      });
      D.forEach((a, i) => {
        const [u, v] = this.spot(this.def[i], false);
        a.go(u + dir * 2, v, 3);
        a.set(ACT.NONE);
      });
      if (this.t > 6) {
        this.state = 'line';
        this.t = 0;
      }
    } else if (this.state === 'line') {
      O.forEach((a, i) => {
        const e = this.off[i];
        const [u, v] = this.spot(e, true);
        a.go(u, v, 4);
        if (this.t > 3 && e[0] === 'OL') a.set(ACT.CROUCH, 0);
      });
      D.forEach((a, i) => {
        const e = this.def[i];
        const [u, v] = this.spot(e, false);
        a.go(u, v, 4);
        a.homeV = v;
        if (this.t > 3 && e[0] === 'DL') a.set(ACT.CROUCH, 0);
      });
      b.place(this.los, 0, 0.13);
      if (this.t > 4.5) this.snap();
    } else if (this.state === 'play') this.play(dt, O, D);
    else if (this.state === 'dead') {
      for (const a of O.concat(D)) {
        a.go(a.u, a.v, 0);
        a.set(this.td && O.includes(a) ? ACT.CHEER : ACT.NONE);
        a.look(b.u, b.v);
      }
      if (this.t > 3.5) {
        if (this.td) {
          this.turnover();
          this.los = -this.dir * (this.gl - 23);
        } else {
          if (this.spotU != null) this.los = clamp(this.spotU, -this.gl + 2, this.gl - 2);
          if (++this.down > 4) this.turnover();
        }
        this.reset();
      }
    }
  }

  turnover() {
    this.poss = 1 - this.poss;
    this.dir = -this.dir;
    this.down = 1;
  }

  snap() {
    const r = this.r;
    this.state = 'play';
    this.t = 0;
    this.td = false;
    this.spotU = null;
    // with the player in the backfield it's a run, and the handoff is theirs
    this.pass = this.you && this.teams[this.poss].includes(this.you) ? false : r() < 0.6;
    this.thrown = false;
    this.carrier = null;
    const O = this.teams[this.poss];
    this.qb = O[this.off.findIndex((e) => e[0] === 'QB')];
    this.rb = O[this.off.findIndex((e) => e[0] === 'RB')];
    this.routes = new Map();
    O.forEach((a, i) => {
      if (this.off[i][0] !== 'WR' && this.off[i][0] !== 'TE') return;
      const depth = r.range(7, 18), cut = r.pick(['in', 'out', 'go']);
      const v0 = a.v;
      const p1 = [this.los + this.dir * depth, v0];
      const p2 = cut === 'in' ? [p1[0] + this.dir * 5, v0 * 0.15] : cut === 'out' ? [p1[0] + this.dir * 3, Math.sign(v0 || 1) * (this.hw - 3)] : [p1[0] + this.dir * 30, v0];
      this.routes.set(a, [p1, p2]);
    });
    this.gap = r.pick([-4, -2, 2, 4]);
    this.ball.place(this.los, 0, 0.4).to(this.qb.u, this.qb.v, 1.1, 0.35, 0.2);
  }

  play(dt, O, D) {
    const r = this.r, b = this.ball, dir = this.dir, t = this.t;
    const qb = this.qb, rb = this.rb;
    let c = this.carrier;
    if (!c && !b.flying && !this.thrown && t > 0.35) b.hold(qb, 'hand');
    if (!this.pass && !c && !this.thrown && t > 0.9) {
      c = this.carrier = rb;
      b.hold(rb, 'carry');
    }
    // the player with the ball, still behind the line: Space throws to the receiver nearest where they look
    const ctl = this.ctl;
    if (c && c.you && ctl?.swing && !this.thrown && (c.u - this.los) * dir < 0.5) {
      let wr = null, best = 0.3;
      for (const o of O) {
        if (!this.routes.has(o) || o.down) continue;
        const du = o.u - c.u, dv = o.v - c.v, l = Math.hypot(du, dv) || 1;
        const k = (du * ctl.du + dv * ctl.dv) / l;
        if (k > best) {
          best = k;
          wr = o;
        }
      }
      if (wr) {
        this.throwTo(c, O, wr);
        c = this.carrier = null;
      }
    }
    O.forEach((a, i) => {
      const role = this.off[i][0];
      a.look(a.u + dir * 10, a.v);
      if (a === c) return;
      if (role === 'OL') {
        a.go(this.los - dir * (this.pass ? 1.6 : -1.2) + (a.homeU || 0), a.v, 1.2);
        a.set(ACT.READY);
      } else if (role === 'QB') {
        if (this.pass) {
          a.go(this.los - dir * 7, 0, 3);
          a.look(this.los + dir * 20, 0);
          if (!this.thrown && t > 2.0) a.set(ACT.THROW, (t - 2.0) / 0.45);
          else if (this.thrown && t < 2.8) a.set(ACT.THROW, 1);
          if (!this.thrown && t > 2.35 && b.holder === a) this.throwTo(a, O);
        } else a.go(this.los - dir * 3, -this.gap * 0.5, 3);
      } else if (role === 'RB') {
        if (this.pass) a.go(qb.u + dir * 1, qb.v + 1.5, 4);
        else a.go(this.los - dir * 2, this.gap, 6);
      } else {
        const route = this.routes.get(a);
        if (!route) return;
        if (a === this.target && b.flying) {
          const e = b.end;
          a.go(e.u, e.v, 7.2);
          a.look(b.u, b.v);
          if (b.left < 0.5) a.set(ACT.REACH, 0);
        } else {
          const leg = a.leg || 0;
          const p = route[Math.min(leg, 1)];
          a.go(p[0], clamp(p[1], -this.hw + 1, this.hw - 1), 7);
          if (leg === 0 && dist(a, p[0], p[1]) < 1.5) a.leg = 1;
        }
      }
    });
    // the catch
    if (this.thrown && !c && !b.flying) {
      const wr = this.target;
      if (wr && dist(wr, b.u, b.v) < 1.8 && r() < 0.7) {
        c = this.carrier = wr;
        b.hold(wr, 'carry');
      } else {
        if (b.h > 0.3) b.to(b.u + dir * 2, b.v + r.range(-1, 1), b.r, 0.4, 0.3);
        this.whistle(null);
        return;
      }
    }
    if (c) {
      const near = nearest(D, c.u, c.v);
      const away = near ? Math.sign(c.v - near.v || 1) : 0;
      c.go(this.gl * dir + dir * 4, clamp(c.v + away * 2, -this.hw + 1, this.hw - 1), c === rb ? 7.2 : 7.6);
      c.look(c.u + dir * 10, c.v);
      c.set(ACT.NONE);
      if ((c.u - this.gl * dir) * dir > 0) {
        this.td = true;
        this.onScore?.(this.poss, 7);
        this.whistle(c);
        return;
      }
    }
    // the player on defence brings the carrier down by reaching them
    const me = this.you;
    if (me && c && c !== me && D.includes(me) && t > 0.6 && dist(me, c.u, c.v) < 1.2) {
      this.sys.tackle(c, me.vu, me.vv);
      this.whistle(c);
      return;
    }
    const tgt = c || (this.pass && !this.thrown ? qb : null);
    D.forEach((a, i) => {
      const role = this.def[i][0];
      a.set(ACT.NONE);
      if (tgt && (c || (role === 'DL' && t > 2.2))) {
        a.go(tgt.u + tgt.vu * 0.4, tgt.v + tgt.vv * 0.4, role === 'DL' ? 5.2 : role === 'LB' ? 6.4 : 7);
        a.look(tgt.u, tgt.v);
        if (tgt === c && dist(a, c.u, c.v) < 0.9 && t > 0.6) {
          this.sys.tackle(c, a.vu, a.vv);
          if (r() < 0.5) this.sys.tackle(a, a.vu * 0.5, a.vv * 0.5);
          this.whistle(c);
        }
        return;
      }
      if (role === 'DL') {
        a.go(this.los + dir * 0.2, a.v, 1.2);
        a.set(ACT.READY);
      } else if (role === 'CB') {
        const wr = nearest(O.filter((o) => this.routes.has(o)), a.u, a.v);
        if (wr) a.go(wr.u + dir * 2.5, wr.v, 6.8);
      } else if (role === 'S') a.go(this.los + dir * 16, a.v, 4);
      else a.go(this.los + dir * 3, (c || qb).v * 0.5 + (a.homeV || 0) * 0.5, 3.5);
    });
    if (t > 10) this.whistle(c);
  }

  throwTo(qb, O, wr = null) {
    const r = this.r, b = this.ball;
    const wrs = O.filter((o) => this.routes.has(o));
    wr = wr || wrs[Math.floor(r() * wrs.length)];
    this.target = wr;
    this.thrown = true;
    const d0 = Math.hypot(wr.u - qb.u, wr.v - qb.v);
    const T = clamp(d0 / 17, 0.8, 2.0);
    const pu = clamp(wr.u + wr.vu * T, -this.hl + 1, this.hl - 1), pv = clamp(wr.v + wr.vv * T, -this.hw + 1, this.hw - 1);
    const d = Math.hypot(pu - qb.u, pv - qb.v);
    b.place(qb.u, qb.v, 2.1).to(pu, pv, 1.3, T, 1 + d * 0.09);
  }

  whistle(c) {
    this.state = 'dead';
    this.t = 0;
    this.spotU = c ? c.u : null;
    this.carrier = null;
    for (const a of this.teams[0].concat(this.teams[1])) a.leg = 0;
  }
}

// ── soccer: 8 v 8 (5 v 5 on low settings) that slides with the ball ─────────────────────────
const S8 = [[-0.94, 0], [-0.55, -0.55], [-0.6, 0], [-0.55, 0.55], [-0.15, -0.6], [-0.2, 0], [-0.15, 0.6], [0.25, 0]];
const S5 = [[-0.94, 0], [-0.55, -0.4], [-0.55, 0.4], [-0.15, 0], [0.25, 0]];
const SOC_KITS = [
  { shirt: '#eaaa00', sleeve: '#eaaa00', thigh: NAVY, shin: '#eaaa00', shoe: '#1c1c1c', keeper: '#2d9c48' },
  { shirt: '#2f6fbf', sleeve: '#2f6fbf', thigh: WHITE, shin: '#2f6fbf', shoe: '#1c1c1c', keeper: '#e0773a' },
];

class Soccer {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    this.form = sys.lite ? S5 : S8;
    this.hl = v.hl;
    this.hw = v.hw;
    this.teams = SOC_KITS.map((kit) => this.form.map((f, i) => {
      const k = i === 0 ? { ...kit, shirt: kit.keeper, sleeve: kit.keeper } : kit;
      return sys.spawn(v, k);
    }));
    this.dirs = [1, -1];
    this.ball = sys.ball(v, 'soccer');
    this.kick = 0;
    this.reset();
  }

  reset() {
    this.state = 'kickoff';
    this.t = 0;
    this.holder = this.teams[this.kick][this.form.length - 1];
    this.ball.place(0, 0);
    this.recv = null;
    this.shooting = false;
  }

  home(team, i) {
    const [fx, fy] = this.form[i];
    const d = this.dirs[team];
    const span = Math.min(this.hl, 55);
    const bu = this.state === 'kickoff' ? 0 : this.ball.u;
    // the shape slides with the ball and leans forward while the team has it
    const lean = this.holder ? (this.teamOf(this.holder) === team ? 12 : -6) * d : 0;
    let u = i === 0 ? -d * (this.hl - 2.5) + bu * 0.03 : d * fx * span + bu * 0.85 + lean;
    if (this.state === 'kickoff') u = Math.min(d * u, -1.5) * d;
    return [clamp(u, -this.hl + 1, this.hl - 1), clamp(fy * this.hw * 0.75 + this.ball.v * 0.2, -this.hw + 1, this.hw - 1)];
  }

  update(dt) {
    const r = this.r, b = this.ball;
    this.t += dt;
    for (let tm = 0; tm < 2; tm++) {
      this.teams[tm].forEach((a, i) => {
        a.set(ACT.NONE);
        a.look(b.u, b.v);
        if (a.kickT > 0) {
          a.kickT -= dt;
          a.set(ACT.KICK, 1 - a.kickT / 0.35);
        }
        if (a === this.holder || a === this.recv) return;
        const [u, v] = this.home(tm, i);
        a.go(u, v, i === 0 ? 3 : 4.5);
      });
    }
    if (this.state === 'kickoff') {
      const h = this.holder;
      h.go(-this.dirs[this.kick] * 0.6, 0, 3);
      if (this.t > 3) {
        this.state = 'play';
        b.hold(h, 'foot');
        h.holdT = 0.6;
      }
      return;
    }
    if (this.state === 'goal') {
      const scorers = this.teams[1 - this.kick];
      for (const a of scorers) {
        a.set(ACT.CHEER);
        a.go(a.u, a.v, 0);
      }
      if (this.t > 3.5) this.reset();
      return;
    }
    const h = this.holder;
    if (h) {
      const tm = this.teamOf(h), d = this.dirs[tm];
      if (h.down) {
        this.loose();
        return;
      }
      h.go(clamp(h.u + d * 6, -this.hl + 2, this.hl - 2), clamp(h.v + (h.drift || 0), -this.hw + 2, this.hw - 2), 5);
      h.look(h.u + d * 5, h.v);
      if (b.holder !== h) b.hold(h, 'foot');
      h.holdT = h.you ? 1 : h.holdT - dt;
      // the nearest opponent closes down and sometimes wins it
      const opp = nearest(this.teams[1 - tm], h.u, h.v, this.teams[1 - tm][0]);
      if (opp) {
        opp.go(h.u, h.v, 5.6);
        if (dist(opp, h.u, h.v) < 1.1) {
          opp.press = (opp.press || 0) + dt;
          if (opp.press > 0.6) {
            opp.press = 0;
            if (r() < 0.35) {
              this.holder = opp;
              opp.holdT = r.range(0.6, 1.6);
              opp.drift = r.range(-1.5, 1.5);
              b.hold(opp, 'foot');
              return;
            }
            h.holdT = 0;
          }
        }
      }
      if (h.you) {
        if (this.ctl?.kick) this.youKick(h, tm);
        return;
      }
      if (h.holdT > 0) return;
      const goalU = d * this.hl;
      if (Math.abs(goalU - h.u) < 42 && r() < 0.6) this.shoot(h, tm);
      else this.passFrom(h, tm);
      return;
    }
    // ball in flight or loose; the player takes it by getting to it
    const me = this.you;
    if (me && !b.flying && !this.shooting && dist(me, b.u, b.v) < 1.3) {
      this.take(me);
      return;
    }
    const e = b.end;
    if (this.recv) {
      this.recv.go(e.u, e.v, 6);
      if (b.left < 0.5 && !this.shooting) this.recv.set(ACT.NONE);
    }
    const keeperSave = this.shooting && this.keeper;
    if (keeperSave) {
      const k = this.keeper, left = b.left;
      k.go(k.u, clamp(e.v, -3.4, 3.4) * (left < 0.6 ? 1 : 0.5), 4);
      if (left < 0.6) k.set(ACT.DIVE, 1 - left / 0.6, Math.sign((e.v - k.v) * this.dirs[this.teamOf(k)] || 1));
    }
    if (b.flying) return;
    if (this.shooting) {
      this.shooting = false;
      if (this.saved) {
        const k = this.keeper, d = this.dirs[this.teamOf(k)];
        b.to(k.u + d * r.range(5, 12), clamp(b.v + r.range(-12, 12), -this.hw + 2, this.hw - 2), b.r, 0.9, 1.4);
        this.recv = null;
      } else {
        this.state = 'goal';
        this.t = 0;
        this.kick = this.teamOf(this.keeper);
        this.onScore?.(1 - this.kick);
        return;
      }
    }
    const rv = this.recv;
    if (rv && !rv.down && dist(rv, b.u, b.v) < 1.6) {
      this.take(rv);
      return;
    }
    this.recv = null;
    this.loose();
  }

  teamOf(a) {
    return this.teams[0].includes(a) ? 0 : 1;
  }

  take(a) {
    this.holder = a;
    this.recv = null;
    a.holdT = this.r.range(0.8, 2.4);
    a.drift = this.r.range(-1.5, 1.5);
    this.ball.hold(a, 'foot');
  }

  loose() {
    const b = this.ball;
    this.holder = null;
    if (b.flying) return;
    const all = this.teams[0].concat(this.teams[1]);
    const c = nearest(all, b.u, b.v);
    if (!c) return;
    c.go(b.u, b.v, 6);
    if (dist(c, b.u, b.v) < 0.8) this.take(c);
  }

  passFrom(h, tm) {
    const r = this.r, b = this.ball, d = this.dirs[tm];
    const mates = this.teams[tm].filter((a) => a !== h && !a.down && (a !== this.teams[tm][0] || r() < 0.1));
    if (!mates.length) return;
    // mostly forward to one of the two furthest up the field, sometimes square or back
    const ahead = mates.filter((a) => (a.u - h.u) * d > -5).sort((a, b) => (b.u - a.u) * d).slice(0, 2);
    const pool = ahead.length && r() < 0.9 ? ahead : mates;
    const m = pool[Math.floor(r() * pool.length)];
    const lead = r.range(1, 5);
    const tu = clamp(m.u + d * lead, -this.hl + 1.5, this.hl - 1.5), tv = clamp(m.v + r.range(-2, 2), -this.hw + 1, this.hw - 1);
    const dd = Math.hypot(tu - b.u, tv - b.v);
    b.place(b.u, b.v).to(tu, tv, b.r, dd / 15 + 0.25, dd > 25 ? dd * 0.08 : 0.05);
    h.kickT = 0.35;
    this.holder = null;
    this.recv = m;
  }

  /** The player kicks where they look: a shot if that's on goal, else a pass to whoever is that way, or into space. */
  youKick(h, tm) {
    const ctl = this.ctl, b = this.ball, d = this.dirs[tm], r = this.r;
    ctl.kick = false;
    const du = ctl.du, dv = ctl.dv;
    const goalU = d * this.hl;
    h.kickT = 0.35;
    this.holder = null;
    if (du * d > 0.3 && Math.abs(goalU - h.u) < 40) {
      const tv = h.v + (dv / du) * (goalU - h.u);
      if (Math.abs(tv) < 3.4) {
        const dd = Math.hypot(goalU - b.u, tv - b.v);
        this.saved = r() < 0.2 + Math.abs(goalU - h.u) / 70;
        b.place(b.u, b.v).to(d * (this.saved ? this.hl - 0.6 : this.hl + 1.0), tv, r.range(0.3, 1.8), dd / 24 + 0.2, r.range(0.2, 1.0));
        this.recv = null;
        this.shooting = true;
        this.keeper = this.teams[1 - tm][0];
        return;
      }
    }
    let best = null, bs = -Infinity;
    for (const m of this.teams[tm]) {
      if (m === h || m.down) continue;
      const mu = m.u - h.u, mv = m.v - h.v, l = Math.hypot(mu, mv);
      if (l < 3 || l > 40) continue;
      const c = (mu * du + mv * dv) / l - l / 200;
      if ((mu * du + mv * dv) / l > 0.85 && c > bs) {
        bs = c;
        best = m;
      }
    }
    const len = best ? Math.hypot(best.u - h.u, best.v - h.v) + 1.5 : 18;
    const tu = clamp(h.u + du * len, -this.hl + 1, this.hl - 1), tv = clamp(h.v + dv * len, -this.hw + 1, this.hw - 1);
    const dd = Math.hypot(tu - b.u, tv - b.v);
    b.place(b.u, b.v).to(tu, tv, b.r, dd / 15 + 0.25, dd > 25 ? dd * 0.08 : 0.05);
    this.recv = best;
  }

  shoot(h, tm) {
    const r = this.r, b = this.ball, d = this.dirs[tm];
    const tv = r.range(-3.3, 3.3);
    const dd = Math.hypot(d * this.hl - b.u, tv - b.v);
    this.saved = r() < 0.5;
    // a saved shot ends in the keeper's hands at the line, a goal in the back of the net
    b.place(b.u, b.v).to(d * (this.saved ? this.hl - 0.6 : this.hl + 1.0), tv, r.range(0.3, 2.1), dd / 24 + 0.2, r.range(0.2, 1.2));
    h.kickT = 0.35;
    this.holder = null;
    this.recv = null;
    this.shooting = true;
    this.keeper = this.teams[1 - tm][0];
  }
}

// ── baseball / softball: pitch, swing, the odd hit fielded and thrown to first ──────────────
const BASE_KIT = { shirt: '#f2f0e8', sleeve: NAVY, thigh: '#f2f0e8', shin: NAVY, shoe: '#1c1c1c', gear: 1, gearA: NAVY, gearB: NAVY };

class Diamond {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    this.r = v.rng;
    const B = v.base, d = B / Math.SQRT2, m = v.mound;
    this.d = d;
    this.first = [d, d];
    const out = (ang, k) => v.fit(Math.cos(ang) * B * k, Math.sin(ang) * B * k);
    const spots = [
      ['P', m, 0], ['C', -1.3, 0], ['1B', d + 3.5, d - 1.6], ['2B', 1.45 * d + 2, 0.5 * d], ['SS', 1.45 * d + 2, -0.5 * d], ['3B', d + 3.5, -d + 1.6],
      ['LF', ...out(-0.5, 2.45)], ['CF', ...out(0, 2.75)], ['RF', ...out(0.5, 2.45)],
    ];
    const n = sys.lite ? 6 : spots.length;
    this.f = spots.slice(0, n).map(([role, u, vv]) => {
      const a = sys.spawn(v, { ...BASE_KIT, gear: role === 'C' ? 2 : 1, gearA: role === 'C' ? '#2a2a2e' : NAVY, gearB: '#555555' });
      a.role = role;
      a.hu = u;
      a.hv = vv;
      return a;
    });
    this.pitcher = this.f[0];
    this.catcher = this.f[1];
    this.batter = sys.spawn(v, { shirt: NAVY, sleeve: NAVY, thigh: '#c9c7c0', shin: NAVY, shoe: '#1c1c1c', gear: 2, gearA: GOLD, gearB: GOLD, item: 2 });
    this.batter.hu = -0.2;
    this.batter.hv = -0.95;
    this.ball = sys.ball(v, 'base');
    this.reset();
  }

  reset() {
    this.state = 'set';
    this.t = 0;
    this.fielder = null;
    this.ball.hold(this.pitcher, 'hand');
    this.batter.showItem = true;
    this.swingAt = null;
    this.outcome = null;
    if (this.batter.you) this.onReset?.();
  }

  /** A pitch or a play is over for the player at bat. */
  result(what) {
    if (this.outcome) return;
    this.outcome = what;
    this.onAtBat?.(what);
  }

  update(dt) {
    const r = this.r, b = this.ball, P = this.pitcher, Bt = this.batter;
    this.t += dt;
    for (const a of this.f) {
      if (a !== this.fielder) a.go(a.hu, a.hv, 4);
      a.look(0, 0);
      a.set(ACT.READY);
    }
    this.catcher.set(ACT.CROUCH, 1);
    this.catcher.look(P.u, P.v);
    P.set(ACT.NONE);
    const you = Bt.you;
    const ready = dist(Bt, Bt.hu, Bt.hv) < (you ? 1.8 : 0.6);
    if (this.state !== 'run') {
      Bt.go(Bt.hu, Bt.hv, ready ? 2 : 4);
      if (ready) {
        Bt.look(Bt.u, Bt.v + 5);
        Bt.set(ACT.BAT, 0);
        Bt.showItem = true;
      } else Bt.set(ACT.NONE);
    }
    switch (this.state) {
      case 'set':
        if (this.t > 2 && ready) {
          this.state = 'windup';
          this.t = 0;
        }
        break;
      case 'windup':
        P.set(ACT.THROW, this.t / 0.9);
        if (this.t > 0.9) {
          const T = this.v.mound / 30;
          if (you) {
            // to the plate: in the zone or off the corner; the player decides whether to swing
            this.strike = r() < 0.68;
            this.swing = false;
            this.contact = false;
            this.swingAt = null;
            b.place(b.u, b.v, 1.8).to(0.3, this.strike ? r.range(-0.2, 0.2) : r.pick([-0.75, 0.8]), this.strike ? 0.9 : r.range(0.4, 1.5), T, 0.35);
          } else {
            this.swing = r() < 0.6;
            this.contact = this.swing && r() < 0.45;
            b.place(b.u, b.v, 1.8).to(this.contact ? 0.3 : -1.0, 0, 0.9, T, 0.35);
          }
          this.state = 'pitch';
          this.t = 0;
        }
        break;
      case 'pitch': {
        P.set(ACT.THROW, 1);
        const left = b.left;
        if (you && this.swingAt === null && this.ctl?.swing) this.swingAt = b.flying ? left : -this.t;
        if (this.swing) Bt.set(ACT.BAT, left < 0.25 ? 0.55 * (1 - left / 0.25) : 0);
        if (b.flying) break;
        if (you && this.atPlate(r, b)) break;
        if (this.contact) this.hit();
        else {
          b.hold(this.catcher, 'hand');
          this.state = 'back';
          this.t = 0;
          if (this.swing) Bt.swingT = 0.3;
        }
        break;
      }
      case 'back':
        if (Bt.swingT > 0) {
          Bt.swingT -= dt;
          Bt.set(ACT.BAT, 1);
        }
        if (this.t > 1.2 && b.holder) b.place(b.u, b.v, 1.6).to(P.u, P.v, 1.4, 1.1, 1.0);
        if (this.t > 1.2 && !b.flying) this.reset();
        break;
      case 'run':
        this.field(dt);
        break;
    }
  }

  /** The pitch has reached the plate with the player at bat: a hit, a swing and a miss, or a take. Returns true when it is dealt with. */
  atPlate(r, b) {
    const at = this.swingAt;
    // the bat needs a tenth of a second to come round: swing just before the ball arrives
    const err = at === null ? Infinity : Math.abs(at - 0.1);
    if (err < 0.14 && (this.strike || r() < 0.4)) {
      this.hit(1 - err / 0.14);
      return true;
    }
    b.hold(this.catcher, 'hand');
    if (at !== null) this.batter.swingT = 0.3;
    this.result(at !== null ? 'swing' : this.strike ? 'strike' : 'ball');
    this.state = 'back';
    this.t = 0;
    return true;
  }

  hit(q = -1) {
    const r = this.r, b = this.ball, B = this.v.base;
    const you = q >= 0;
    // the player's hit goes where they look, straighter and longer the better the timing
    let ang = r.range(-0.7, 0.7);
    if (you) ang = clamp(clamp(this.ctl?.aim ?? 0, -1, 1) * 0.7 + r.range(-0.5, 0.5) * (1 - q), -0.8, 0.8);
    const foul = you && Math.abs(ang) > 0.785;
    if (foul) ang = Math.sign(ang) * 0.95;
    const hr = you && !foul && q > 0.72 && r() < 0.55;
    const fly = hr || (you ? r() < 0.35 + q * 0.3 : r() < 0.5);
    const k = hr ? r.range(3.6, 4.4) : fly ? r.range(1.6, 2.6) : r.range(1.0, 1.6);
    const [lu, lv] = hr ? [Math.cos(ang) * B * k, Math.sin(ang) * B * k] : this.v.fit(Math.cos(ang) * B * k, Math.sin(ang) * B * k);
    const d = Math.hypot(lu, lv);
    if (hr) b.place(0.3, 0, 0.9).to(lu, lv, b.r, d / 30 + 1.6, d * 0.32);
    else if (fly) b.place(0.3, 0, 0.9).to(lu, lv, 1.6, d / 22 + 1.2, d * 0.3);
    else b.place(0.3, 0, 0.9).to(lu * 0.3, lv * 0.3, b.r, 0.3, 0.2).to(lu, lv, b.r, d / 20, 0.1);
    this.fielder = nearest(this.f.slice(2), lu, lv);
    this.reached = false;
    this.flyOut = false;
    if (you) {
      if (hr || foul) {
        this.fielder = null;
        this.result(hr ? 'hr' : 'foul');
      } else if (fly) {
        // caught if a fielder can get under it in time; otherwise it drops for a hit
        const T = d / 22 + 1.2;
        this.flyOut = !!this.fielder && dist(this.fielder, lu, lv) / 7 < T + 0.2;
        if (!this.flyOut) b.to(lu + Math.cos(ang) * 3, lv + Math.sin(ang) * 3, b.r, 0.4, 0.3);
      }
    }
    this.batter.showItem = false;
    this.batter.swingT = 0.3;
    this.state = 'run';
    this.t = 0;
    this.thrown = false;
  }

  field(dt) {
    const b = this.ball, Bt = this.batter, f = this.fielder, fb = this.f[2];
    if (Bt.you) {
      // the player runs it out: safe if they touch first before the throw gets there
      if (dist(Bt, this.first[0], this.first[1]) < 1.6) this.reached = true;
      if (!f && this.t > 4.5) {
        this.reset();
        return;
      }
    }
    if (Bt.swingT > 0) {
      Bt.swingT -= dt;
      Bt.set(ACT.BAT, 1);
    } else {
      Bt.set(ACT.NONE);
      Bt.go(this.first[0] + 1.5, this.first[1] + 0.8, 7);
      Bt.look(this.first[0] + 5, this.first[1] + 5);
    }
    if (fb && fb !== f) {
      fb.go(this.first[0], this.first[1] - 0.7, 5);
      fb.look(b.u, b.v);
    }
    if (f && !this.thrown) {
      const e = b.end;
      f.go(e.u, e.v, 7);
      f.look(b.u, b.v);
      if (b.flying && b.left < 0.5 && dist(f, e.u, e.v) < 2.5) f.set(ACT.REACH, 0);
      if (!b.flying && !b.holder && dist(f, b.u, b.v) < 1.6) {
        b.hold(f, 'hand');
        this.t = 0;
        if (Bt.you && this.flyOut) this.result('caught');
      }
      if (b.holder === f) {
        f.go(f.u, f.v, 0);
        const to = fb && fb !== f ? fb : this.pitcher;
        f.look(to.u, to.v);
        f.set(ACT.THROW, this.t / 0.5);
        if (this.t > 0.5) {
          const d = Math.hypot(to.u - f.u, to.v - f.v);
          b.place(b.u, b.v, 1.9).to(to.u, to.v, 1.4, d / 28 + 0.3, d * 0.05);
          this.thrown = true;
          this.receiver = to;
          this.t = 0;
        }
      }
      if (this.t > 14) this.reset();
      return;
    }
    if (this.thrown && !b.flying) {
      if (b.holder !== this.receiver) b.hold(this.receiver, 'hand');
      if (Bt.you && !this.flyOut) this.result(this.reached ? 'hit' : 'out');
      if (this.t > 2) {
        const P = this.pitcher;
        b.place(b.u, b.v, 1.6).to(P.u, P.v, 1.4, 1.3, 2.0);
        this.fielder = null;
        this.state = 'back';
        this.t = 0;
      }
    }
  }
}

// ── runners lapping a track ─────────────────────────────────────────────────────────────────
class Track {
  constructor(v, sys) {
    this.v = v;
    this.sys = sys;
    const r = v.rng;
    const n = sys.lite ? 4 : v.lanes.length > 2 ? 10 : 7;
    this.p = [];
    // a few running together in a pack (side by side, a stride apart), the rest on their own
    const packs = [];
    for (let i = 0; i < n; i++) {
      const a = sys.spawn(v, { shirt: r.pick(TOPS), sleeve: 'skin', thigh: r.pick(SHORTS), shin: 'skin', shoe: r.pick(SHOES), gear: r() < 0.2 ? 1 : 0 });
      const pack = i < n * 0.6 ? i % 2 : -1;
      if (pack >= 0 && !packs[pack]) packs[pack] = { s: r() * v.lanes[0].len, pace: r.range(3.2, 4.6), k: 0 };
      const P = packs[pack];
      a.lane = P ? P.k % v.lanes.length : Math.floor(r() * v.lanes.length);
      a.s = P ? P.s - Math.floor(P.k++ / v.lanes.length) * 1.6 : r() * v.lanes[a.lane].len;
      a.pace = P ? P.pace : r.range(3.0, 5.4);
      a.wave = P ? 0 : r() * 100;
      this.p.push(a);
    }
  }

  reset() {}

  /** Where along a lane a point is: the nearest of the lane's points within `win` metres of s0 (or anywhere). */
  along(lane, u, w, s0 = null, win = 20) {
    let best = 0, bd = Infinity;
    const a = s0 === null ? 0 : s0 - win, b = s0 === null ? lane.len : s0 + win;
    for (let s = a; s <= b; s += 0.5) {
      const [pu, pv] = lane.at(s);
      const d = (pu - u) ** 2 + (pv - w) ** 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return { s: ((best % lane.len) + lane.len) % lane.len, d: Math.sqrt(bd) };
  }

  /** One lap against the two or three runners nearest the player, from a standing start beside them. */
  race(me, u, w) {
    const v = this.v, r = v.rng;
    const lane = v.lanes[0];
    const { s } = this.along(lane, u, w);
    const rivals = this.p.filter((a) => a !== me && !a.down).sort((a, b) => dist(a, u, w) - dist(b, u, w)).slice(0, this.sys.lite ? 2 : 3);
    rivals.forEach((a, i) => {
      a.racing = true;
      a.lane = Math.min(v.lanes.length - 1, i + 1);
      a.s = this.along(v.lanes[a.lane], u, w).s;
      a.racePace = r.range(6.3, 7.0) - i * 0.1;
      a.ran = 0;
    });
    this.rivals = rivals;
    this.R = { s, last: s, ran: 0, t: -3, len: lane.len, done: false, cue: -1 };
    return lane.at(s);
  }

  endRace() {
    for (const a of this.rivals || []) a.racing = false;
    this.rivals = null;
    this.R = null;
  }

  update(dt) {
    const v = this.v;
    const R = this.R;
    if (R && !R.done) {
      R.t += dt;
      const n = R.t < 0 ? Math.ceil(-R.t) : 0;
      if (n !== R.cue) {
        R.cue = n;
        this.onNote?.(n ? String(n) : 'Go!');
      }
      const me = this.you;
      if (me && R.t > 0) {
        // progress round the lap, measured on the inside lane wherever the player runs
        const { s } = this.along(v.lanes[0], me.u, me.v, R.last, 12);
        let ds = s - R.last;
        if (ds > R.len / 2) ds -= R.len;
        if (ds < -R.len / 2) ds += R.len;
        R.ran += ds;
        R.last = s;
        if (R.ran >= R.len) {
          R.done = true;
          const ahead = this.rivals.filter((a) => a.ran >= v.lanes[a.lane].len).length;
          this.onFinish?.(ahead + 1, R.t);
        }
      } else if (R.t < 0) R.last = this.along(v.lanes[0], me ? me.u : 0, me ? me.v : 0, R.last, 3).s;
    }
    for (const a of this.p) {
      if (a.down || a.you) continue;
      a.wave += dt;
      // some do intervals: a hard minute, then an easy one; racers hold for the start, then go flat out
      let pace = a.pace * (a.pace > 4.6 ? 1 + 0.25 * Math.sin(a.wave * 0.1) : 1);
      if (a.racing) pace = R && R.t > 0 ? a.racePace : 0;
      if (a.racing && pace) a.ran += pace * dt;
      const lane = v.lanes[a.lane];
      // keep the lap position where the runner really is (they may have been knocked aside)
      if (dist(a, a.pu ?? a.u, a.pv ?? a.v) < 3) a.s = (a.s + pace * dt) % lane.len;
      const [u, vv] = lane.at(a.s + pace * 0.6);
      a.pu = u;
      a.pv = vv;
      a.go(u, vv, pace * 1.15);
      a.set(ACT.NONE);
      a.look(NaN, NaN);
    }
  }
}

export const GAMES = {
  tennis: (v, sys) => new Tennis(v, sys, false),
  pingpong: (v, sys) => new Tennis(v, sys, true),
  volley: (v, sys) => new Volley(v, sys),
  hoops: (v, sys) => new Hoops(v, sys),
  football: (v, sys) => new Football(v, sys),
  soccer: (v, sys) => new Soccer(v, sys),
  diamond: (v, sys) => new Diamond(v, sys),
  track: (v, sys) => new Track(v, sys),
};

/** Athletes a game asks for at most, so a venue is only loaded when the pool has room. */
export const NEED = { tennis: 4, pingpong: 2, volley: 6, hoops: 8, football: 22, soccer: 16, diamond: 10, track: 10 };
