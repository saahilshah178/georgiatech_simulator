// Pursuit readout under the wanted stars: how long you have evaded GTPD, the fine multiplier that
// time is worth, your personal best, ride damage / flat tyres, and the incoming-shot warning
// (what is aimed at you, from where, and when to dodge) and how many GTPD helicopters are up. Fed every
// frame by src/traffic/police.js.
import './pursuit.css';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const LABEL = { taser: 'TASER', beanbag: 'BEAN-BAG', net: 'NET GUN' };

export class PursuitHud {
  constructor(root = document.getElementById('ui') || document.body) {
    this.el = document.createElement('div');
    this.el.className = 'pz';
    this.el.innerHTML = `
      <div class="pz-row"><span class="pz-k">Evading</span><b class="pz-time">0:00</b><b class="pz-mult">×1.0</b></div>
      <div class="pz-best"></div>
      <div class="pz-heli"><b class="pz-hn"></b><span class="pz-hs"></span></div>
      <div class="pz-ride"><span class="pz-rl"></span><i><s></s></i></div>`;
    root.appendChild(this.el);
    this.warnEl = document.createElement('div');
    this.warnEl.className = 'pz-warn';
    this.warnEl.innerHTML = '<span class="pz-arrow">▲</span><b></b><small></small><i><s></s></i>';
    root.appendChild(this.warnEl);
    this.timeEl = this.el.querySelector('.pz-time');
    this.multEl = this.el.querySelector('.pz-mult');
    this.bestEl = this.el.querySelector('.pz-best');
    this.rideEl = this.el.querySelector('.pz-ride');
    this.heliEl = this.el.querySelector('.pz-heli');
    this.heliN = this.el.querySelector('.pz-hn');
    this.heliS = this.el.querySelector('.pz-hs');
    this.rideL = this.el.querySelector('.pz-rl');
    this.rideBar = this.el.querySelector('.pz-ride s');
    this.arrow = this.warnEl.querySelector('.pz-arrow');
    this.warnT = this.warnEl.querySelector('b');
    this.warnS = this.warnEl.querySelector('small');
    this.warnBar = this.warnEl.querySelector('i s');
    this._k = {};
  }

  _set(key, val, fn) {
    if (this._k[key] === val) return;
    this._k[key] = val;
    fn(val);
  }

  update(h) {
    const on = h.stars >= 2 && !h.caught;
    this._set('on', on, (v) => this.el.classList.toggle('on', v));
    if (on) {
      this._set('time', Math.floor(h.evaded), () => (this.timeEl.textContent = clock(h.evaded)));
      this._set('mult', h.mult, (v) => (this.multEl.textContent = `×${v.toFixed(1)}`));
      this._set('hot', h.mult >= 5, (v) => this.multEl.classList.toggle('hot', v));
      this._set('best', h.best, (v) => (this.bestEl.textContent = v > 0 ? `Personal best fine ${money(v)}` : 'Evade longer, owe more: the fine multiplies'));
      this._set('searching', h.state === 'searching', (v) => this.el.classList.toggle('searching', v));
    }
    const helis = on ? h.helis || 0 : 0;
    this._set('heli', helis, (v) => {
      this.heliEl.classList.toggle('on', v > 0);
      this.el.classList.toggle('air', v > 0); // the helicopter line takes the place of the tip line
      this.heliN.textContent = v > 1 ? `${v} helicopters` : 'Helicopter';
    });
    if (helis) this._set('heliEyes', !!h.heliEyes, (v) => {
      this.heliS.textContent = v ? 'on you' : 'searching';
      this.heliEl.classList.toggle('eyes', v);
    });
    const ride = on && (h.flat || h.damage > 0);
    this._set('ride', ride, (v) => this.rideEl.classList.toggle('on', v));
    if (ride) {
      const tyres = h.rims ? 'On the rims' : 'Flat tyres';
      const label = h.flat ? (h.damage >= 100 ? `${tyres} · engine wrecked` : tyres) : h.damage >= 100 ? 'Engine wrecked' : 'Ride damage';
      this._set('rl', label, (v) => (this.rideL.textContent = v));
      this._set('rd', Math.min(100, Math.round(h.damage / 5) * 5), (v) => (this.rideBar.style.width = `${h.flat ? 100 : v}%`));
    }
    // incoming shot / jammer
    const t = h.threat;
    let kind = t && t.kind ? t.kind : t && t.jam > 0.05 ? 'jammer' : null;
    if (!on) kind = null;
    this._set('wk', kind, (v) => {
      this.warnEl.className = v ? `pz-warn on ${v}` : 'pz-warn';
      this.warnT.textContent = v === 'jammer' ? 'JAMMER LOCKING' : v ? LABEL[v] : '';
    });
    if (!kind) return;
    let sub, k;
    if (kind === 'jammer') {
      sub = 'break line of sight!';
      k = t.jam;
    } else {
      sub = t.stage === 'fly' ? 'incoming!' : t.stage === 'lock' ? 'locked — change direction!' : 'aiming at you';
      k = t.stage === 'track' ? t.k * 0.6 : t.stage === 'lock' ? 0.8 : 1;
    }
    this._set('ws', sub, (v) => (this.warnS.textContent = v));
    this._set('wst', kind === 'jammer' ? '' : t.stage, (v) => {
      this.warnEl.classList.toggle('lock', v === 'lock');
      this.warnEl.classList.toggle('fly', v === 'fly');
    });
    this._set('wb', Math.round(k * 20), (v) => (this.warnBar.style.width = `${v * 5}%`));
    // arrow toward the shooter, relative to where the camera looks
    if (kind !== 'jammer' || t.dx || t.dz) {
      const ang = Math.atan2(t.dx, t.dz) - h.heading;
      const deg = Math.round((-ang * 180) / Math.PI / 5) * 5;
      this._set('wa', deg, (v) => (this.arrow.style.transform = `rotate(${v}deg)`));
    }
  }
}
