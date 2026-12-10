// Tiny synchronous event bus shared by every system.
//
// ── Event contract (emit these; do not invent near-duplicates) ───────────────────────────
//  game:start            {}                                   player pressed Start
//  player:mode           {name, prev, mode}                   transport mode changed
//  player:knockdown      {cause, impact, mode}                player thrown off / knocked over
//  player:recovered      {}                                   player got back up
//  player:bump           {hit, impact}                        player touched a moving obstacle
//  player:interior       {id, name, inside}                   player walked into / out of a walkable interior, or between its rooms
//  player:horn           {x, z, kind}                         player honked / rang a bell
//  traffic:redlight      {x, z, speed, mode}                  player ran a red light
//  traffic:crash         {x, z, impact, with}                 player vehicle hit traffic
//  police:chase          {active, level}                      GTPD pursuit started / ended
//  police:busted         {stars, charges:[{text, fine}], total}   GTPD caught the player (sequence starts)
//  player:carjack        {x, z, type, parked}                 player took an NPC / parked car
//  bus:board             {route, stop}                        player got on a Stinger bus
//  bus:alight            {route, stop}                        player got off
//  bus:stop              {route, stop, next}                  the bus the player rides reached a stop
//  npc:hit               {x, z, kind, impact}                 player ran into an NPC
//  buzz:hit              {x, z, impact}                       player ran Buzz over with a car
//  npc:scare             {x, z, r}                            make nearby NPCs jump out of the way
//  poi:show              {name, nick, cat, year, blurb, fact, isNew, time}   show the info card
//  poi:hide              {}
//  poi:discovered        {name, count, total, tier}
//  achievement           {id, title, text, icon}              unlock (UI dedupes by id)
//  toast                 {text, icon, time, big, bad}         top-centre notification
//  hint                  {text, time}                         small prompt above the mode bar
//  map:marker            {x, z, color, size, pulse, group, label, near}   minimap marker (near: not pinned to the rim)
//  map:clear             {group}
//  time:hour             {hour}                               fired when the in-game hour changes
//  whistle               {}                                   the Tech whistle blows
//  sfx                   {name, volume, rate, x, z}           one-shot sound (see src/game/audio.js)
//  sfx:loop              {id, name, volume, rate}             start/update a looping sound
//  sfx:stop              {id}
//
// One-shot sound names: jump land thud crash crashMetal horn bell beep thwip webRelease whoosh zip
//   boost skid pickup success fail honk siren whistle splash cheer ui click
// Loop sound names: engine scooter chain wind siren
const handlers = new Map();

export const bus = {
  on(type, fn) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(fn);
    return () => handlers.get(type)?.delete(fn);
  },
  off(type, fn) {
    handlers.get(type)?.delete(fn);
  },
  emit(type, payload) {
    const set = handlers.get(type);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[bus] handler for "${type}" threw`, err);
      }
    }
  },
};
