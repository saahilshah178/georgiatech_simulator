// Game systems beyond the core world/player. Each system is { update(dt, world) }.
// Systems are created in order; later ones may use earlier ones through the world object:
//   world.interact, world.audio, world.landmarks, world.storefronts, world.interiors, world.nightLights, world.traffic,
//   world.smoke, world.missiles, world.buses, world.npcs, world.pickup, world.pois, world.president, world.game
import { Interact } from './game/interact.js';
import { createAudio } from './game/audio.js';
import { createLandmarks } from './world/landmarks/index.js';
import { createStorefronts } from './world/storefronts.js';
import { createBuildingSigns } from './world/buildingSigns.js';
import { createInteriors } from './world/interiors/index.js';
import { createNightLights } from './world/nightlights.js';
import { createTraffic } from './traffic/index.js';
import { createBuses } from './traffic/buses.js';
import { createNpcs } from './npc/index.js';
import { createPois } from './game/pois.js';
import { createGame } from './game/index.js';
import { SmokeBombs } from './player/smoke.js';
import { Missiles } from './player/missiles.js';
import { PresidentStall } from './game/president.js';
import { Pickup } from './game/pickup.js';

export async function createSystems(world) {
  const systems = [];
  const add = (s) => {
    if (s && typeof s.update === 'function') systems.push(s);
    return s;
  };
  world.interact = add(new Interact(world));
  world.audio = add(await createAudio(world));
  world.landmarks = add(await createLandmarks(world));
  world.storefronts = add(await createStorefronts(world));
  world.buildingSigns = createBuildingSigns(world, { lowres: world.isMobile || world.params.has('lowres') });
  world.interiors = add(createInteriors(world, world.data.interiors || [], { lowres: world.isMobile || world.params.has('lowres') }));
  world.nightLights = add(await createNightLights(world));
  world.traffic = add(await createTraffic(world));
  world.smoke = add(new SmokeBombs(world));
  world.missiles = add(new Missiles(world));
  world.buses = add(await createBuses(world));
  world.npcs = add(await createNpcs(world));
  world.pickup = add(new Pickup(world));
  world.pois = add(await createPois(world));
  world.president = add(new PresidentStall(world));
  world.game = add(await createGame(world));
  return systems;
}
