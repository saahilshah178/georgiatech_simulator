// Pickup games: walk onto a tennis or table-tennis court, a soccer pitch or a football field where
// people are playing and press E to take a spot. Space swings, kicks or shoots; you aim and kick where
// you look. Tennis is a tiebreak (first to 7, by 2), soccer and football run to a target or the
// clock. The sports engine (src/npc/sports.js, src/npc/games.js) plays everyone else; this file
// picks your athlete, feeds it your input, keeps the score and draws the scoreboard.
import { bus } from '../core/events.js';
import { input } from '../core/input.js';

const SPORTS = {
  tennis: { name: 'tennis', join: 'Join the tennis game', how: 'Get to the ball and press <kbd>Space</kbd> to swing · aim where you look', to: 7 },
  pingpong: { name: 'table tennis', join: 'Join the table tennis game', how: 'Get to the ball and press <kbd>Space</kbd> to swing · aim where you look', to: 7 },
  soccer: { name: 'soccer', join: 'Join the soccer game', how: 'Run onto the ball · <kbd>Space</kbd> kicks where you look: at goal it’s a shot', to: 3, time: 240 },
  football: { name: 'football', join: 'Join the football game', how: 'You’re the running back: take the handoff and run for the end zone · on defence, reach the carrier', to: 21, time: 300 },
};
const CAP = 6.8; // m/s: in a game you run like the others (the sprint would leave everyone standing)
const OFF_R = 14; // m outside the court and you've left the game

export class Pickup {
  constructor(world) {
    this.world = world;
    this.venue = null; // the game you're in
    this.cand = null; // the game you're standing in, not yet joined
    this.ctl = { swing: false, swungT: 99, aim: 0, kick: false, du: 1, dv: 0 };
    this._t = 0;
    this.el = document.createElement('div');
    this.el.className = 'pickup panel hidden';
    (world.hud.hud || world.hud.root).appendChild(this.el);
    this.spot = world.interact.add({
      x: 0, z: 0, r: 2.5,
      get label() {
        return this._label;
      },
      _label: '',
      enabled: () => !!(this.cand || this.venue),
      onUse: () => (this.venue ? this.leave('You left the game.') : this.join(this.cand)),
    });
    bus.on('pickup:tackled', (e) => this._tackled(e));
  }

  get sports() {
    return this.world.npcs?.sports;
  }

  /** The game you're standing in, on foot, with no police after you. */
  _find() {
    const sp = this.sports;
    const pl = this.world.player;
    if (!sp || pl.modeName !== 'walk' || this.world.traffic?.police?.wanted.stars > 0) return null;
    for (const v of sp.loaded) {
      if (!SPORTS[v.game] || v.leaving || !v.play || v.scatter > 0) continue;
      const [u, w] = v.local(pl.pos.x, pl.pos.z);
      if (Math.abs(u) < v.hl + 3 && Math.abs(w) < v.hw + 3) return v;
    }
    return null;
  }

  join(v) {
    if (!v || !v.play || this.venue) return;
    const play = v.play;
    let a = null;
    if (v.game === 'tennis' || v.game === 'pingpong') {
      // the near end: the side you're standing on
      const [u] = v.local(this.world.player.pos.x, this.world.player.pos.z);
      a = play.p.find((q) => Math.sign(q.side) === Math.sign(u || 1)) || play.p[0];
    } else if (v.game === 'soccer') a = play.teams[0][play.form.length - 1];
    else if (v.game === 'football') a = play.teams[0][play.off.findIndex((e) => e[0] === 'RB')];
    if (!a) return;
    a.you = true;
    v.joined = true;
    play.you = a;
    play.ctl = this.ctl;
    this.venue = v;
    this.athlete = a;
    this.score = [0, 0];
    this.clock = SPORTS[v.game].time || 0;
    this.mine = v.game === 'tennis' || v.game === 'pingpong' ? a.side : 0; // your side (tennis) or team
    play.onScore = (k) => this._scored(k);
    if (play.reset) play.reset();
    const S = SPORTS[v.game];
    bus.emit('toast', { text: `You’re in! ${S.how}`, icon: '🏅', time: 5 });
    bus.emit('sfx', { name: 'whistle', volume: 0.6 });
    this._board();
  }

  leave(text) {
    const v = this.venue;
    if (!v) return;
    if (this.athlete) this.athlete.you = false;
    if (v.play) {
      v.play.you = null;
      v.play.ctl = null;
      v.play.onScore = null;
    }
    v.joined = false;
    this.venue = null;
    this.athlete = null;
    this.el.classList.add('hidden');
    if (text) bus.emit('toast', { text, icon: '🏅', time: 3 });
  }

  _scored(k) {
    const v = this.venue;
    if (!v) return;
    const S = SPORTS[v.game];
    const tennis = v.game === 'tennis' || v.game === 'pingpong';
    const us = tennis ? k === this.mine : k === 0;
    if (v.game === 'football') this.score[us ? 0 : 1] += 7;
    else this.score[us ? 0 : 1] += 1;
    const [a, b] = this.score;
    if (us) {
      const what = tennis ? 'Point!' : v.game === 'soccer' ? 'GOAL!' : 'TOUCHDOWN!';
      bus.emit('toast', { text: `${what} ${a}–${b}`, icon: '🎉', time: 2 });
      bus.emit('sfx', { name: 'cheer', volume: 0.6 });
    } else bus.emit('toast', { text: `${tennis ? 'Their point' : v.game === 'soccer' ? 'They scored' : 'They scored a touchdown'}. ${a}–${b}`, icon: '😬', time: 2 });
    this._board();
    // tennis: first to 7, two clear; the others: first to the target
    const done = tennis ? Math.max(a, b) >= S.to && Math.abs(a - b) >= 2 : Math.max(a, b) >= S.to;
    if (done) this._final();
  }

  _final() {
    const [a, b] = this.score;
    const won = a > b;
    const name = SPORTS[this.venue.game].name;
    if (won) {
      this.world.game?.progress.unlock('pickup');
      bus.emit('sfx', { name: 'success' });
    }
    this.leave(a === b ? `Full time: ${a}–${b}. A draw. Good game!` : won ? `You won the ${name} game ${a}–${b}!` : `You lost the ${name} game ${a}–${b}. Run it back?`);
  }

  _tackled(e) {
    const pl = this.world.player;
    const v = this.venue;
    if (!v) return;
    // knocked down, gently: the play is dead
    const fx = (e.vu * v.ux - e.vv * v.uz) * 0.4, fz = (e.vu * v.uz + e.vv * v.ux) * 0.4;
    pl.knockdown({ x: fx, y: 2, z: fz }, { cause: 'tackle', impact: 3 });
    bus.emit('toast', { text: 'Tackled!', icon: '🏈', time: 1.4 });
  }

  _board() {
    const v = this.venue;
    if (!v) return;
    const S = SPORTS[v.game];
    const [a, b] = this.score;
    let extra = '';
    if (S.time) {
      const s = Math.max(0, Math.ceil(this.clock));
      extra = ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    if (v.game === 'football' && v.play) extra += ` · ${['', '1st', '2nd', '3rd', '4th'][v.play.down] || ''} down${v.play.teams[v.play.poss].includes(this.athlete) ? ', your ball' : ', on defence'}`;
    const text = `${S.name[0].toUpperCase()}${S.name.slice(1)} · You ${a} – ${b} Them${extra}`;
    if (this.el.textContent !== text) this.el.textContent = text;
    this.el.classList.remove('hidden');
  }

  update(dt) {
    const w = this.world;
    const pl = w.player;
    if (this.venue) {
      const v = this.venue;
      // gone from under us (the game ended for the night, a scene reset), off the court, or wanted
      if (!v.loaded || !v.play) return this.leave('The game broke up.');
      const [u, wv] = v.local(pl.pos.x, pl.pos.z);
      if (Math.abs(u) > v.hl + OFF_R || Math.abs(wv) > v.hw + OFF_R) return this.leave('You walked off. Game over.');
      if (w.traffic?.police?.wanted.stars > 0) return this.leave('GTPD broke up the game.');
      if (pl.modeName !== 'walk' && pl.modeName !== 'tumble') return this.leave('You left the game.');
      // input: Space swings / kicks, toward where the camera looks
      const pressed = input.pressed('Space');
      this.ctl.swing = pressed;
      this.ctl.swungT = pressed ? 0 : this.ctl.swungT + dt;
      if (pressed) this.ctl.kick = true;
      else if (this.ctl.swungT > 0.25) this.ctl.kick = false;
      const yaw = w.cameraRig ? w.cameraRig.yaw : pl.heading;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      this.ctl.du = fx * v.ux + fz * v.uz;
      this.ctl.dv = -fx * v.uz + fz * v.ux;
      this.ctl.aim = Math.abs(this.ctl.du) > 0.05 ? this.ctl.dv / Math.abs(this.ctl.du) : Math.sign(this.ctl.dv);
      // nobody here can keep up with a sprint
      if (pl.speed > CAP && pl.modeName === 'walk') {
        const k = CAP / pl.speed;
        pl.vel.x *= k;
        pl.vel.z *= k;
      }
      if (this.clock) {
        this.clock -= dt;
        if (this.clock <= 0) {
          this._final();
          return;
        }
      }
      this._t -= dt;
      if (this._t <= 0) {
        this._t = 0.25;
        this._board();
      }
      this.spot.x = pl.pos.x;
      this.spot.z = pl.pos.z;
      this.spot._label = 'Leave the game';
      return;
    }
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.25;
    this.cand = this._find();
    if (this.cand) {
      this.spot.x = pl.pos.x;
      this.spot.z = pl.pos.z;
      this.spot._label = SPORTS[this.cand.game].join;
    }
  }
}
