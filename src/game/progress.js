// Persistent progress (localStorage `gtsim.progress`): achievements, best mission times, collected
// T tokens, lifetime stats and play time. Also owns the achievement triggers and the GTPD records
// (life.bestFine: the biggest fine ever charged, life.longestEvade: the longest pursuit in seconds,
// life.escapes / life.arrests).
import { bus } from '../core/events.js';
import { MPH } from '../core/math.js';
import { readStore, writeStore } from './settings.js';

const KEY = 'gtsim.progress';
const LIFE = { distance: 0, topSpeed: 0, crashes: 0, redLights: 0, playtime: 0, missions: 0, escapes: 0, arrests: 0, bestFine: 0, longestEvade: 0 };
const MILE = 1609.34;

/** Built-in achievements (others can arrive from other systems through the `achievement` event). */
export const ACHIEVEMENTS = [
  { id: 'ride_scooter', icon: '🛴', title: 'Scooter Scout', text: 'Hop on an e-scooter' },
  { id: 'ride_bike', icon: '🚲', title: 'Pedal Pusher', text: 'Ride a bike' },
  { id: 'ride_wreck', icon: '🚗', title: 'Ramblin\' Wreck', text: 'Take the 1930 Model A for a spin' },
  { id: 'ride_swing', icon: '🕸️', title: 'Yellow Jacket', text: 'Swing between buildings' },
  { id: 'speed_scooter', icon: '⚡', title: 'Scoot Different', text: 'Hit 30 mph on a scooter' },
  { id: 'speed_wreck', icon: '💨', title: 'Model A-Game', text: 'Hit 60 mph in the Wreck' },
  { id: 'speed_swing', icon: '🐝', title: 'Buzz Kill', text: 'Swing at 80 mph' },
  { id: 'altitude', icon: '🏙️', title: 'Top of the Plaza', text: 'Stand on top of Bank of America Plaza' },
  { id: 'dist_1', icon: '👟', title: 'Freshman Mile', text: 'Travel 1 mile' },
  { id: 'dist_10', icon: '🗺️', title: 'Ten-Mile Ramble', text: 'Travel 10 miles in total' },
  { id: 'dist_26', icon: '🏅', title: 'Peachtree Marathon', text: 'Travel 26.2 miles in total' },
  { id: 'scofflaw', icon: '🚦', title: 'Scofflaw', text: 'Run 5 red lights' },
  { id: 'fugitive', icon: '🚓', title: 'Fugitive', text: 'Shake off a GTPD pursuit' },
  { id: 'busted', icon: '🚔', title: 'Busted', text: 'Get caught by the GTPD' },
  { id: 'yard_sale', icon: '🤕', title: 'Yard Sale', text: 'Get knocked off your ride' },
  { id: 'tourist_10', icon: '📍', title: 'Tourist', text: 'Discover 10 landmarks' },
  { id: 'tourist_50', icon: '🧭', title: 'Tour Guide', text: 'Discover 50 landmarks' },
  { id: 'tourist_all', icon: '🏛️', title: 'Walking Encyclopedia', text: 'Discover every landmark' },
  { id: 'tier1_all', icon: '📜', title: 'Campus Historian', text: 'Discover every major landmark' },
  { id: 'tokens_10', icon: '🔤', title: 'Sticky Fingers', text: 'Find 10 golden T\'s' },
  { id: 'tokens_all', icon: '🏆', title: 'Stole Every T', text: 'Find all the golden T\'s' },
  { id: 'night_owl', icon: '🦉', title: 'Night Owl', text: 'Be out at 3 AM' },
  { id: 'fight_song', icon: '🎺', title: 'Helluva Engineer', text: 'Play the fight song' },
  { id: 'bulldog', icon: '🐶', title: 'To Hell With Georgia', text: 'Find the bulldog that snuck onto campus' },
  { id: 'sideways', icon: '🐕', title: 'Good Girl, Sideways', text: 'Pay your respects to Sideways' },
  { id: 'shutterbug', icon: '📸', title: 'Shutterbug', text: 'Save a photo' },
  { id: 'pickup', icon: '🏅', title: 'Got Next', text: 'Win a pickup game of tennis, soccer or football' },
  { id: 'president', icon: '🤝', title: 'Presidential', text: 'Save a photo with the president on Tech Tower Lawn' },
  { id: 'gold_all', icon: '🥇', title: 'Gold Standard', text: 'Gold medal on every mission' },
];

const MEDALS = new Set(['gold', 'silver', 'bronze']);
const record = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// What was saved is only data: numbers stay numbers, medals come from the known three, and nothing
// from storage is ever used as text on the page.
function clean(saved) {
  const d = record(saved);
  // ach: id -> { t }, best: mission id -> seconds, medals: mission id -> 'gold' | 'silver' | 'bronze'
  const data = { ach: {}, best: {}, medals: {}, tokens: [], life: { ...LIFE }, seenModes: {}, onboard: 0 };
  for (const [id, a] of Object.entries(record(d.ach))) if (a) data.ach[id] = { t: Number.isFinite(a.t) ? a.t : 0 };
  for (const [id, t] of Object.entries(record(d.best))) if (Number.isFinite(t) && t > 0) data.best[id] = t;
  for (const [id, m] of Object.entries(record(d.medals))) if (MEDALS.has(m)) data.medals[id] = m;
  for (const [k, v] of Object.entries(record(d.life))) if (Number.isFinite(v) && v >= 0) data.life[k] = v;
  for (const [k, v] of Object.entries(record(d.seenModes))) if (v) data.seenModes[k] = true;
  if (Array.isArray(d.tokens)) data.tokens = d.tokens.filter((i) => Number.isInteger(i) && i >= 0);
  if (Number.isInteger(d.onboard) && d.onboard > 0) data.onboard = d.onboard;
  return data;
}

export class Progress {
  constructor(world) {
    this.world = world;
    this.data = clean(readStore(KEY));
    this.defs = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
    this._dirty = false;
    this._saveT = 5;
    this._checkT = 0.5;
    this._lastDist = 0;
    this._crashes = 0;
    this._session = { redLights: 0 };

    bus.on('achievement', (a) => this.unlock(a.id, a));
    bus.on('player:mode', (e) => {
      if (['scooter', 'bike', 'wreck', 'swing'].includes(e.name)) this.unlock(`ride_${e.name}`);
    });
    bus.on('player:knockdown', () => this.unlock('yard_sale'));
    bus.on('traffic:redlight', () => {
      this._session.redLights++;
      this.data.life.redLights++;
      this._dirty = true;
      if (this.data.life.redLights >= 5) this.unlock('scofflaw');
    });
    this._chased = false;
    bus.on('police:chase', (e) => {
      if (e.active) this._chased = true;
      else if (this._chased) {
        this._chased = false;
        // a ticket at one star is neither an arrest nor a getaway
        if (e.ticket) return;
        if (e.busted || e.result === 'caught' || e.caught) this.unlock('busted');
        else this.unlock('fugitive');
      }
    });
    bus.on('police:escaped', (e) => {
      const L = this.data.life;
      L.escapes++;
      if ((e.evaded || 0) > L.longestEvade) L.longestEvade = e.evaded;
      this.save();
    });
    bus.on('poi:discovered', (e) => {
      const n = e.count ?? 0;
      if (n >= 10) this.unlock('tourist_10');
      if (n >= 50) this.unlock('tourist_50');
      if (e.total && n >= e.total) this.unlock('tourist_all');
      const places = world.pois?.places;
      if (places && e.tier === 1 && places.filter((p) => p.tier === 1).every((p) => p.discovered)) this.unlock('tier1_all');
    });
    bus.on('time:hour', (e) => {
      if (e.hour === 3 && world.started) this.unlock('night_owl');
    });
  }

  has(id) {
    return !!this.data.ach[id];
  }

  /** Unlock an achievement once; shows a toast. Unknown ids use the payload's title/text/icon. */
  unlock(id, info = {}) {
    if (!id || this.data.ach[id]) return false;
    const def = this.defs.get(id) || {};
    const a = { title: info.title || def.title || id, text: info.text || def.text || '', icon: info.icon || def.icon || '🏆', t: Date.now() };
    if (!this.defs.has(id)) this.defs.set(id, { id, ...a });
    this.data.ach[id] = a;
    this.save();
    if (this.world.started) {
      bus.emit('toast', { text: `<small>Achievement unlocked</small><b>${a.title}</b>`, icon: a.icon, big: true, time: 4.2, kind: 'ach' });
      bus.emit('sfx', { name: 'success', volume: 0.7, rate: 1.12 });
    }
    return true;
  }

  /** List of all achievements (built-in + ones seen from other systems), with unlock state. */
  list() {
    const out = [];
    for (const [id, d] of this.defs) out.push({ id, t: this.data.ach[id]?.t || 0, ...d, unlocked: !!this.data.ach[id] });
    return out;
  }

  /**
   * An arrest: record the fine against the personal best (bigger is better: it means you evaded
   * longer) and the evasion time. Returns { best, prev, record, longest, longestRecord }.
   */
  recordArrest(total, evaded = 0) {
    const L = this.data.life;
    const prev = L.bestFine || 0;
    const record = total > prev;
    if (record) L.bestFine = total;
    const longestRecord = evaded > (L.longestEvade || 0);
    if (longestRecord) L.longestEvade = evaded;
    L.arrests++;
    this.save();
    return { best: L.bestFine, prev, record, longest: L.longestEvade, longestRecord };
  }

  save() {
    this._dirty = false;
    writeStore(KEY, this.data);
  }

  reset() {
    this.data.ach = {};
    this.data.best = {};
    this.data.medals = {};
    this.data.tokens = [];
    this.data.life = { ...LIFE };
    this.data.seenModes = {};
    this.data.onboard = 0;
    this.save();
  }

  update(dt, world) {
    if (!world.started) return;
    const L = this.data.life;
    L.playtime += dt;
    this._saveT -= dt;
    if (this._saveT <= 0) {
      this._saveT = 10;
      this.save();
    }
    this._checkT -= dt;
    if (this._checkT > 0) return;
    this._checkT = 0.5;

    const p = world.player;
    const st = p.stats;
    L.distance += Math.max(0, st.distance - this._lastDist);
    this._lastDist = st.distance;
    if (st.crashes > this._crashes) {
      L.crashes += st.crashes - this._crashes;
      this._crashes = st.crashes;
    }
    if (st.topSpeed > L.topSpeed) L.topSpeed = st.topSpeed;

    if (L.distance >= MILE) this.unlock('dist_1');
    if (L.distance >= MILE * 10) this.unlock('dist_10');
    if (L.distance >= MILE * 26.2) this.unlock('dist_26');

    const mph = p.speed * MPH;
    const m = p.modeName;
    if (m === 'scooter' && mph >= 30) this.unlock('speed_scooter');
    if (m === 'wreck' && mph >= 60) this.unlock('speed_wreck');
    if (m === 'swing' && Math.hypot(p.speed, p.vel.y) * MPH >= 80) this.unlock('speed_swing');

    // standing on Bank of America Plaza (the tallest roof on the map)
    if (p.onGround && p.pos.y - world.terrain.heightAt(p.pos.x, p.pos.z) > 250) {
      const b = world.collision.buildingAt(p.pos.x, p.pos.z);
      if (b && b.name === 'Bank of America Plaza') this.unlock('altitude');
    }
  }
}
