// Pickup games: walk onto a court, a pitch, a diamond or a track where people are playing and press
// E to take a spot. Space swings, kicks, shoots, throws or bats; you aim where you look. Tennis is a
// tiebreak, volleyball runs to 15 and basketball to 11 (both by ones and twos), soccer and football
// run to a target or the clock, baseball is one turn at bat (three outs) and the track is a one-lap
// race. The sports engine (src/npc/sports.js, src/npc/games.js) plays everyone else; this file picks
// your athlete, feeds it your input, puts the racket or bat in your hand, keeps the score and draws
// the scoreboard.
import { bus } from '../core/events.js';
import { input } from '../core/input.js';

const SWING = 'Get to the ball and press <kbd>Space</kbd> to swing · aim where you look';
const SPORTS = {
  tennis: { name: 'tennis', join: 'Join the tennis game', how: SWING, to: 7, by2: true, gear: 'racket', act: 'swing' },
  pingpong: { name: 'table tennis', join: 'Join the table tennis game', how: SWING, to: 7, by2: true, gear: 'paddle', act: 'swing' },
  volley: { name: 'volleyball', join: 'Join the volleyball game', how: 'Get under the ball and press <kbd>Space</kbd> as it drops · you spike where you look', to: 15, by2: true, act: 'bump' },
  hoops: { name: 'basketball', join: 'Join the basketball game', how: '<kbd>Space</kbd> shoots facing the rim, passes otherwise · on defence, <kbd>Space</kbd> by the ball steals', to: 11, act: 'shoot' },
  soccer: { name: 'soccer', join: 'Join the soccer game', how: 'Run onto the ball · <kbd>Space</kbd> kicks where you look: at goal it’s a shot', to: 3, time: 240, act: 'kick' },
  football: { name: 'football', join: 'Join the football game', how: 'You’re the running back: take the handoff and run, or <kbd>Space</kbd> passes to who you look at · on defence, reach the carrier', to: 21, time: 300, act: 'throw' },
  diamond: { name: 'baseball', join: 'Step up to bat', how: '<kbd>Space</kbd> swings: time it to the pitch reaching the plate · hit it where you look, then run to first', gear: 'bat', act: 'bat' },
  track: { name: 'race', join: 'Race the runners (one lap)', how: 'One lap of the track. Wait for Go!', act: null },
};
const CAP = 6.8; // m/s: in a game you run like the others (the sprint would leave everyone standing)
const RACE_CAP = 7.6; // a race allows a little more, for as long as your stamina lasts
const OFF_R = 14; // m outside the court and you've left the game
const ORD = ['', '1st', '2nd', '3rd', '4th'];

export class Pickup {
  constructor(world) {
    this.world = world;
    this.venue = null; // the game you're in
    this.cand = null; // the game you're standing in, not yet joined
    this.ctl = { swing: false, swungT: 99, aim: 0, kick: false, du: 1, dv: 0 };
    this._t = 0;
    this.swingT = 9; // seconds since your last swing (drives the arm animation)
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

  /** The game you're standing in, on foot, with no police after you: on a lane it's the race, on the infield the game there. */
  _find() {
    const sp = this.sports;
    const pl = this.world.player;
    if (!sp || pl.modeName !== 'walk' || this.world.traffic?.police?.wanted.stars > 0) return null;
    let found = null;
    for (const v of sp.loaded) {
      if (!SPORTS[v.game] || v.leaving || !v.play || v.scatter > 0) continue;
      const [u, w] = v.local(pl.pos.x, pl.pos.z);
      if (Math.abs(u) >= v.hl + 3 || Math.abs(w) >= v.hw + 3) continue;
      if (v.game === 'track') {
        if (v.lanes.some((l) => v.play.along(l, u, w).d < 2)) return v;
      } else found = found || v;
    }
    return found;
  }

  join(v) {
    if (!v || !v.play || this.venue) return;
    const play = v.play;
    const pl = this.world.player;
    const [pu, pw] = v.local(pl.pos.x, pl.pos.z);
    const near = (list) => list.filter((q) => !q.down).sort((a, b) => Math.hypot(a.u - pu, a.v - pw) - Math.hypot(b.u - pu, b.v - pw))[0];
    let a = null;
    this.mine = 0; // your side (tennis, volleyball) or team index
    if (v.game === 'tennis' || v.game === 'pingpong') {
      // the near end: the side you're standing on
      a = play.p.find((q) => Math.sign(q.side) === Math.sign(pu || 1)) || play.p[0];
      this.mine = a.side;
    } else if (v.game === 'volley') {
      a = near(play.p.filter((q) => Math.sign(q.side) === Math.sign(pu || 1))) || play.p[0];
      this.mine = a.side;
    } else if (v.game === 'hoops') {
      // the half-court game at the end you're nearer
      const g = play.games.reduce((b, g) => (Math.abs(g.hu - pu) < Math.abs(b.hu - pu) ? g : b));
      a = g.teams[0][1];
    } else if (v.game === 'soccer') a = play.teams[0][play.form.length - 1];
    else if (v.game === 'football') a = play.teams[0][play.off.findIndex((e) => e[0] === 'RB')];
    else if (v.game === 'diamond') a = play.batter;
    else if (v.game === 'track') a = near(play.p);
    if (!a) return;
    a.you = true;
    v.joined = true;
    play.you = a;
    play.ctl = this.ctl;
    this.venue = v;
    this.athlete = a;
    this.score = [0, 0];
    this.bat = { h: 0, hr: 0, outs: 0, balls: 0, strikes: 0 };
    this.clock = SPORTS[v.game].time || 0;
    play.onScore = (k, pts) => this._scored(k, pts);
    play.onNote = (text) => bus.emit('toast', { text, icon: '🏅', time: 1.2 });
    play.onAtBat = (what) => this._atBat(what);
    play.onReset = () => this._toBox();
    play.onFinish = (place, t) => this._finish(place, t);
    if (v.game === 'track') {
      // on the inside lane, facing the way the runners go
      const [su, sw] = play.race(a, pu, pw);
      const [nu, nw] = v.lanes[0].at(play.R.s + 2);
      const [x, z] = v.world(su, sw);
      const [x2, z2] = v.world(nu, nw);
      this._face(x, z, Math.atan2(x2 - x, z2 - z));
    } else if (play.reset) play.reset();
    const S = SPORTS[v.game];
    const c = pl.character;
    c.hold(S.gear || null);
    c.overlay = (ch, T) => this._pose(ch, T);
    this.swingT = 9;
    this._touchLabel('Play');
    bus.emit('toast', { text: `You’re in! ${S.how}`, icon: '🏅', time: 5 });
    bus.emit('sfx', { name: 'whistle', volume: 0.6 });
    this._board();
  }

  leave(text) {
    const v = this.venue;
    if (!v) return;
    if (this.athlete) this.athlete.you = false;
    if (v.play) {
      if (v.game === 'track') v.play.endRace();
      v.play.you = null;
      v.play.ctl = null;
      v.play.onScore = v.play.onNote = v.play.onAtBat = v.play.onReset = v.play.onFinish = null;
    }
    const c = this.world.player.character;
    c.hold(null);
    c.overlay = null;
    this._touchLabel('Jump');
    v.joined = false;
    this.venue = null;
    this.athlete = null;
    this.el.classList.add('hidden');
    if (text) bus.emit('toast', { text, icon: '🏅', time: 3 });
  }

  /** On a phone the big Space button swings in a game. */
  _touchLabel(text) {
    const el = document.querySelector('.tb[data-code="Space"] small');
    if (el) el.textContent = text;
  }

  _scored(k, pts = 1) {
    const v = this.venue;
    if (!v) return;
    const S = SPORTS[v.game];
    const sided = v.game === 'tennis' || v.game === 'pingpong' || v.game === 'volley';
    const us = sided ? k === this.mine : k === 0;
    this.score[us ? 0 : 1] += pts;
    const [a, b] = this.score;
    if (us) {
      const what = sided ? 'Point!' : v.game === 'soccer' ? 'GOAL!' : v.game === 'football' ? 'TOUCHDOWN!' : pts > 1 ? 'From deep!' : 'Bucket!';
      bus.emit('toast', { text: `${what} ${a}–${b}`, icon: '🎉', time: 2 });
      bus.emit('sfx', { name: 'cheer', volume: 0.6 });
    } else bus.emit('toast', { text: `${sided ? 'Their point' : v.game === 'football' ? 'They scored a touchdown' : 'They scored'}. ${a}–${b}`, icon: '😬', time: 2 });
    this._board();
    // tennis and volleyball: two clear at the target; the others: first to it
    const done = Math.max(a, b) >= S.to && (!S.by2 || Math.abs(a - b) >= 2);
    if (done) this._final();
  }

  _final() {
    const [a, b] = this.score;
    const won = a > b;
    const name = SPORTS[this.venue.game].name;
    if (won) this._won();
    this.leave(a === b ? `Full time: ${a}–${b}. A draw. Good game!` : won ? `You won the ${name} game ${a}–${b}!` : `You lost the ${name} game ${a}–${b}. Run it back?`);
  }

  _won() {
    this.world.game?.progress.unlock('pickup');
    bus.emit('sfx', { name: 'success' });
  }

  /** One pitch or one play at bat, as the batting game reports it. */
  _atBat(what) {
    const B = this.bat;
    const say = (text, icon = '⚾', time = 1.8) => bus.emit('toast', { text, icon, time });
    const out = (text) => {
      B.outs++;
      B.balls = B.strikes = 0;
      say(`${text} ${B.outs} out${B.outs > 1 ? 's' : ''}.`, '⚾', 2.2);
    };
    if (what === 'ball') {
      if (++B.balls >= 4) {
        B.balls = B.strikes = 0;
        say('Ball four. You walk.');
      } else say(`Ball. ${B.balls}–${B.strikes}`, '⚾', 1.2);
    } else if (what === 'strike' || what === 'swing') {
      if (++B.strikes >= 3) out(what === 'swing' ? 'Swing and a miss. Strike three!' : 'Caught looking. Strike three!');
      else say(`${what === 'swing' ? 'Swing and a miss' : 'Strike'}. ${B.balls}–${B.strikes}`, '⚾', 1.2);
    } else if (what === 'foul') {
      if (B.strikes < 2) B.strikes++;
      say(`Foul ball. ${B.balls}–${B.strikes}`, '⚾', 1.2);
    } else if (what === 'hit') {
      B.h++;
      B.balls = B.strikes = 0;
      say('Safe at first. Base hit!', '🎉');
      bus.emit('sfx', { name: 'cheer', volume: 0.5 });
    } else if (what === 'hr') {
      B.h++;
      B.hr++;
      B.balls = B.strikes = 0;
      say('HOME RUN! Gone!', '🎉', 2.5);
      bus.emit('sfx', { name: 'cheer', volume: 0.8 });
    } else if (what === 'out') out('Thrown out at first.');
    else if (what === 'caught') out('Caught on the fly.');
    this._board();
    if (B.outs >= 3) {
      const good = B.hr > 0 || B.h >= 2;
      if (good) this._won();
      this.leave(`Three outs. ${B.h} hit${B.h === 1 ? '' : 's'}${B.hr ? `, ${B.hr} home run${B.hr === 1 ? '' : 's'}` : ''}. ${good ? 'Nice day at the plate!' : 'Grab a bat and go again?'}`);
    }
  }

  /** Back in the batter's box for the next pitch. */
  _toBox() {
    const v = this.venue, a = this.athlete;
    if (!v || !a) return;
    const pl = this.world.player;
    const [x, z] = v.world(a.hu, a.hv);
    if (Math.hypot(pl.pos.x - x, pl.pos.z - z) < 1.2) return;
    // looking out at the pitcher
    this._face(x, z, Math.atan2(v.ux, v.uz));
  }

  _face(x, z, heading) {
    const pl = this.world.player;
    pl.teleport(x, z, heading);
    pl.vel.set(0, 0, 0);
    if (this.world.cameraRig) this.world.cameraRig.yaw = heading;
  }

  _finish(place, t) {
    const s = t.toFixed(1);
    if (place === 1) {
      this._won();
      this.leave(`You won the race! One lap in ${s} s.`);
    } else this.leave(`You finished ${ORD[place] || place + 'th'} in ${s} s. Run it back?`);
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

  /** Arms (and a leg) for the swing, laid over the running legs. */
  _pose(c, T) {
    if (c.anim !== 'walk' && c.anim !== 'idle') return;
    const v = this.venue;
    const act = v && SPORTS[v.game].act;
    if (!act) return;
    const k = Math.min(1, this.swingT / (act === 'bat' ? 0.3 : 0.4));
    const on = this.swingT < (act === 'bat' ? 0.55 : 0.4);
    if (act === 'swing') {
      // a forehand: racket back, round in front, across the body
      if (on) {
        T.armR.z = -1.25; T.armR.x = -0.15; T.armR.y = -0.9 + 2.3 * k;
        T.foreR.x = -0.35;
        T.torso.y = -0.45 + 0.9 * k;
      } else {
        T.armR.x = -0.45; T.armR.z = -0.3; T.foreR.x = -0.95;
      }
    } else if (act === 'bat') {
      // hands at the back shoulder, then round through the zone
      const s = on ? k : 0;
      T.armR.x = -1.0 + 0.4 * s; T.armR.z = 0.25; T.armR.y = -0.4 + 1.6 * s; T.foreR.x = -1.5 + 0.7 * s;
      T.armL.x = -1.1 + 0.4 * s; T.armL.z = -0.55; T.armL.y = -0.4 + 1.6 * s; T.foreL.x = -1.3 + 0.6 * s;
      T.torso.y = -0.5 + 1.3 * s;
    } else if (act === 'kick') {
      if (on) {
        const p = Math.sin(k * Math.PI);
        T.legR.x = 0.6 - 1.9 * k; T.shinR.x = 0.9 * (1 - k) + 0.1;
        T.armL.z = 0.6 * p; T.armR.z = -0.6 * p;
      }
    } else if (act === 'shoot') {
      if (on) {
        T.armR.x = -2.2 - 0.6 * k; T.armL.x = -2.1 - 0.4 * k; T.armL.z = -0.2;
        T.foreR.x = -1.2 + 1.1 * k; T.foreL.x = -1.0 + 0.8 * k;
        c._hipTarget += 0.12 * Math.sin(k * Math.PI);
      }
    } else if (act === 'bump') {
      const high = this.high;
      if (on && high) {
        T.armR.x = -3.0 + 2.0 * k; T.armR.z = -0.15; T.foreR.x = -0.2;
        T.armL.x = -1.2; T.armL.z = 0.2;
        c._hipTarget += 0.15 * Math.sin(k * Math.PI);
      } else if (on) {
        T.armR.x = T.armL.x = -1.0 - 0.2 * Math.sin(k * Math.PI);
        T.armR.z = 0.32; T.armL.z = -0.32; T.foreR.x = T.foreL.x = 0;
        c._hipTarget -= 0.08;
      }
    } else if (act === 'throw') {
      if (on) {
        T.armR.x = -2.7 + 2.0 * k; T.armR.z = -0.35; T.foreR.x = -1.1 + 0.8 * k;
        T.torso.y = -0.4 + 0.8 * k;
      }
    }
  }

  _board() {
    const v = this.venue;
    if (!v) return;
    const S = SPORTS[v.game];
    const [a, b] = this.score;
    let text;
    if (v.game === 'diamond') {
      const B = this.bat;
      text = `Baseball · ${B.h} hit${B.h === 1 ? '' : 's'} · ${B.hr} HR · ${B.outs} out${B.outs === 1 ? '' : 's'} · count ${B.balls}–${B.strikes}`;
    } else if (v.game === 'track') {
      const R = v.play.R;
      text = !R ? 'Race' : R.t < 0 ? 'Race · on your marks' : `Race · ${Math.max(0, Math.round(R.len - R.ran))} m to go · ${R.t.toFixed(0)} s`;
    } else {
      let extra = '';
      if (S.time) {
        const s = Math.max(0, Math.ceil(this.clock));
        extra = ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      }
      if (v.game === 'football' && v.play) extra += ` · ${ORD[v.play.down] || ''} down${v.play.teams[v.play.poss].includes(this.athlete) ? ', your ball' : ', on defence'}`;
      text = `${S.name[0].toUpperCase()}${S.name.slice(1)} · You ${a} – ${b} Them${extra}`;
    }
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
      this.swingT = pressed ? 0 : this.swingT + dt;
      if (pressed) {
        // a volleyball over your head is a spike, below it a bump
        this.high = v.game === 'volley' && v.play.ball.h > 2.2;
        if (SPORTS[v.game].act) bus.emit('sfx', { name: 'whoosh', volume: 0.3 });
      }
      const yaw = w.cameraRig ? w.cameraRig.yaw : pl.heading;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      this.ctl.du = fx * v.ux + fz * v.uz;
      this.ctl.dv = -fx * v.uz + fz * v.ux;
      this.ctl.aim = Math.abs(this.ctl.du) > 0.05 ? this.ctl.dv / Math.abs(this.ctl.du) : Math.sign(this.ctl.dv);
      // nobody here can keep up with a sprint
      const cap = v.game === 'track' ? RACE_CAP : CAP;
      if (pl.speed > cap && pl.modeName === 'walk') {
        const k = cap / pl.speed;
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
