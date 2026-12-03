// GTPD overlays: the BUSTED sequence (flashing lights + stamp, fade to black, the charge sheet with the
// evasion multiplier and the personal best) and the small 1-star ticket slip. Pure presentation:
// src/traffic/police.js decides when each step happens.
import './busted.css';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const stars = (n) => '★'.repeat(n) + '<i>' + '★'.repeat(Math.max(0, 5 - n)) + '</i>';
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function rows(charges) {
  return charges.map((c) => `<li><span>${esc(c.text)}</span><b>${money(c.fine)}</b></li>`).join('');
}

export class BustedScreen {
  constructor(root = document.getElementById('ui') || document.body) {
    this.el = document.createElement('div');
    this.el.className = 'bz hidden';
    this.el.innerHTML = `
      <div class="bz-lights"></div>
      <div class="bz-stamp">BUSTED</div>
      <div class="bz-fade"></div>
      <div class="bz-card click">
        <header><span class="bz-seal">GT</span><div><small>Georgia Tech Police Department</small><strong>Arrest report</strong></div><span class="bz-stars"></span></header>
        <h1>BUSTED</h1>
        <ul class="bz-charges"></ul>
        <div class="bz-sub"><span>Charges</span><b></b></div>
        <div class="bz-mult">
          <div><span>Time evading GTPD</span><b class="bz-ev"></b></div>
          <div><span>Peak wanted level</span><b class="bz-peak"></b></div>
          <div class="bz-x"><span>Evasion multiplier</span><b></b></div>
        </div>
        <div class="bz-total"><span>Total owed to the Bursar</span><b></b></div>
        <div class="bz-best"><span>Personal best</span><b></b><em>New record!</em></div>
        <p class="bz-note"></p>
        <button class="bz-go">Walk it off <kbd>E</kbd></button>
      </div>`;
    root.appendChild(this.el);
    this.ticketEl = document.createElement('div');
    this.ticketEl.className = 'bz-ticket hidden';
    root.appendChild(this.ticketEl);
    this.card = this.el.querySelector('.bz-card');
    this._done = null;
    this._ticketT = 0;
    this.el.querySelector('.bz-go').addEventListener('click', () => this._finish());
    window.addEventListener('keydown', (e) => {
      if (!this._done || e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        this._finish();
      }
    });
  }

  /** Step 1: the world goes slow-mo; lights wash the screen and the stamp lands. */
  start() {
    this.hideTicket();
    clearTimeout(this._outT); // a card still sliding out must not hide this one
    this.el.className = 'bz show-lights';
  }

  /** Step 2: fade to black. */
  fade() {
    this.el.classList.add('show-fade');
  }

  /**
   * Step 3: the charge sheet over black. `onDone` runs once when the player dismisses it.
   * base = the charges added up; multiplier = the evasion multiplier (time evaded, peak stars);
   * total = base × multiplier; best = the personal best total (record = this one beat it).
   */
  showCard({ charges, base, evaded = 0, peak, multiplier = 1, total, best = 0, prevBest = 0, record = false, stars: n, note }, onDone) {
    const c = this.card;
    c.querySelector('.bz-stars').innerHTML = stars(n);
    c.querySelector('.bz-charges').innerHTML = rows(charges);
    const sub = base ?? charges.reduce((t, x) => t + x.fine, 0);
    c.querySelector('.bz-sub b').textContent = money(sub);
    c.querySelector('.bz-ev').textContent = clock(evaded);
    c.querySelector('.bz-peak').innerHTML = stars(peak ?? n);
    c.querySelector('.bz-x b').textContent = `×${multiplier.toFixed(1)}`;
    c.querySelector('.bz-total b').textContent = money(total);
    const bestEl = c.querySelector('.bz-best');
    bestEl.classList.toggle('record', !!record);
    bestEl.querySelector('span').textContent = record ? (prevBest > 0 ? `Personal best (was ${money(prevBest)})` : 'Personal best') : 'Personal best';
    bestEl.querySelector('b').textContent = money(Math.max(best, total));
    this.card.querySelector('.bz-note').textContent = note || '';
    this.el.classList.add('show-card');
    this._done = onDone;
  }

  get waiting() {
    return !!this._done;
  }

  _finish() {
    const fn = this._done;
    if (!fn) return;
    this._done = null;
    this.el.classList.remove('show-card', 'show-lights');
    this.el.classList.add('show-out');
    clearTimeout(this._outT);
    this._outT = setTimeout(() => (this.el.className = 'bz hidden'), 900);
    fn();
  }

  /** Dismiss the card programmatically (timeout). */
  finish() {
    this._finish();
  }

  /** The 1-star outcome: a ticket slip slides in at the side and leaves by itself. */
  ticket({ charges, total }) {
    const t = this.ticketEl;
    t.innerHTML = `
      <header><span class="bz-seal">GT</span><div><small>GTPD · Uniform traffic citation</small><strong>You got a ticket</strong></div></header>
      <ul class="bz-charges">${rows(charges)}</ul>
      <div class="bz-total"><span>Fine</span><b>${money(total)}</b></div>
      <p class="bz-note">Officer's note: "Have a Ramblin' day. Slower, please."</p>`;
    clearTimeout(this._hideT);
    t.className = 'bz-ticket';
    void t.offsetWidth; // restart the slide-in animation
    t.classList.add('in');
    clearTimeout(this._ticketT);
    this._ticketT = setTimeout(() => this.hideTicket(), 6500);
  }

  hideTicket() {
    clearTimeout(this._ticketT);
    clearTimeout(this._hideT);
    if (!this.ticketEl.classList.contains('hidden')) {
      this.ticketEl.classList.add('out');
      this._hideT = setTimeout(() => (this.ticketEl.className = 'bz-ticket hidden'), 450);
    }
  }
}
