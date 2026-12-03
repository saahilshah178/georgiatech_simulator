// Campus crowd: pedestrians, riders, speech bubbles, special characters and the class-change rush.
//
//   world.npcs = { update, crowd, specials, sports, bubbles, stats, scare(x,z,r) }
//
// Consumes: npc:scare, player:horn, player:bump, whistle, time:hour (all optional).
// Emits:    npc:hit, sfx, toast, achievement.
import { bus } from '../core/events.js';
import pois from '../data/pois.json';
import { Crowd } from './crowd.js';
import { Bubbles } from './bubbles.js';
import { Specials } from './specials.js';
import { Sports } from './sports.js';

const RUSH_TIME = 50;
const RUSH_FACTOR = 1.7;

export function createNpcs(world) {
  if (!world.graph?.ped?.edges?.length || world.params?.get('npcs') === '0') return null;
  const lines = pois.npc_lines || [];
  const crowd = new Crowd(world, lines);
  const bubbles = new Bubbles(world.scene);
  crowd.bubbles = bubbles;
  const specials = new Specials(world, crowd, bubbles);
  const sports = new Sports(world, bubbles);
  const chatter = new Chatter(crowd, bubbles, lines);

  bus.on('npc:scare', (e) => crowd.scare(e.x, e.z, e.r || 10));
  bus.on('npc:way', (e) => crowd.makeWay(e.x, e.z, e.fx, e.fz, e.len, e.half));
  // horn / bell from the player (the reaction is deduped if npc:scare also fires)
  bus.on('player:horn', (e) => crowd.scare(e.x, e.z, e.kind === 'bell' ? 8 : 14));

  // class-change rush at the top of every in-game hour (or when the whistle blows)
  let rushT = 0;
  let lastRush = -1e9;
  let lastToast = -1e9;
  let lastHour = null;
  let clock = 0;
  const startRush = () => {
    if (clock - lastRush < 60) return;
    lastRush = clock;
    rushT = RUSH_TIME;
    crowd.rush = RUSH_FACTOR;
    crowd.rushBias = true;
    crowd.candT = 0;
    const p = world.player.pos;
    const onCampus = p.x > -950 && p.x < 900 && p.z > -650 && p.z < 750;
    if (onCampus && clock - lastToast > 600) {
      lastToast = clock;
      bus.emit('toast', { text: 'Class change! The sidewalks fill up.', icon: '🔔', time: 3.5 });
    }
  };
  bus.on('whistle', startRush);

  const stats = crowd.stats;
  return {
    crowd,
    specials,
    sports,
    bubbles,
    stats,
    scare: (x, z, r = 10) => crowd.scare(x, z, r),
    update(dt, w) {
      clock += dt;
      const hour = w.sky?.hour ?? w.time?.hour;
      if (hour != null) {
        // without the whistle (no landmarks system) fall back to the top of every other hour
        if (!w.landmarks?.whistle && lastHour != null && Math.floor(hour) !== Math.floor(lastHour) && Math.abs(hour - lastHour) < 2 && Math.floor(hour) % 2 === 0) startRush();
        lastHour = hour;
      }
      if (rushT > 0) {
        rushT -= dt;
        if (rushT <= 0) {
          crowd.rush = 1;
          crowd.rushBias = false;
          crowd.candT = 0;
        }
      }
      crowd.update(dt, w);
      sports.update(dt, w);
      const t0 = performance.now();
      specials.update(dt, w);
      chatter.update(dt, w);
      bubbles.update(dt);
      stats.msExtra = (stats.msExtra || 0) + (performance.now() - t0 - (stats.msExtra || 0)) * 0.05;
    },
  };
}

/** Decides who says what near the player (random lines + context reactions). */
class Chatter {
  constructor(crowd, bubbles, lines) {
    this.crowd = crowd;
    this.bubbles = bubbles;
    this.lines = lines;
    this.t = 2;
    this.ctxT = 0;
    this.near = [];
  }

  update(dt, world) {
    const pl = world.player;
    const crowd = this.crowd;
    const rng = crowd.rng;
    this.ctxT -= dt;
    if (this.ctxT <= 0) {
      this.ctxT = 0.4;
      const mode = pl.modeName;
      if (mode === 'wreck' || mode === 'swing') {
        const list = crowd.near(pl.pos.x, pl.pos.z, mode === 'wreck' ? 26 : 22, this.near);
        for (const npc of list) {
          if (!crowd.canTalk(npc) || this.bubbles.speaking(npc)) continue;
          if (mode === 'wreck' && !npc.saidWreck) {
            npc.saidWreck = true;
            if (rng() < 0.6) {
              this.bubbles.say(npc, rng.pick(['Is that THE Wreck?!', 'THE RAMBLIN\' WRECK!', 'Wreck sighting!!']));
              break;
            }
          } else if (mode === 'swing' && !npc.saidSwing && pl.pos.y - npc.y > 4) {
            npc.saidSwing = true;
            if (rng() < 0.5) {
              this.bubbles.say(npc, rng.pick(['…did that guy just—?', 'Is that a Yellow Jacket?!', 'Who let him on the roof?']));
              break;
            }
          }
        }
      }
    }
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1.6 + rng() * 2.2;
    if (rng() > 0.55) return;
    const list = crowd.near(pl.pos.x, pl.pos.z, 12, this.near);
    if (!list.length) return;
    const npc = list[Math.floor(rng() * list.length)];
    if (!crowd.canTalk(npc) || npc.speakCd > 0 || this.bubbles.speaking(npc)) return;
    npc.speakCd = 20 + rng() * 20;
    const night = world.sky?.night || 0;
    const text = npc.lines ? rng.pick(npc.lines) : night > 0.6 && rng() < 0.25 ? 'Is the CULC still open?' : rng.pick(this.lines);
    if (text) this.bubbles.say(npc, text);
  }
}
