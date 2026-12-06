import { WalkMode } from './walk.js';
import { ScooterMode } from './scooter.js';
import { BikeMode } from './bike.js';
import { WreckMode } from './wreck.js';
import { SwingMode } from './swing.js';
import { DroneMode } from './drone.js';
import { TumbleMode } from './tumble.js';
import { CarMode } from './car.js';
import { BusRideMode } from './busride.js';
import { HeliMode } from './heli.js';

/** Register every way of getting around. Order = order in the mode bar (keys 1-6). */
export function registerModes(player, world) {
  player.registerMode(new WalkMode(player, world));
  player.registerMode(new ScooterMode(player, world));
  player.registerMode(new BikeMode(player, world));
  player.registerMode(new WreckMode(player, world));
  player.registerMode(new SwingMode(player, world));
  player.registerMode(new DroneMode(player, world));
  // not in the bar: entered through the world (crash, a car door, a bus stop, a helicopter's skid)
  player.registerMode(new TumbleMode(player, world));
  player.registerMode(new CarMode(player, world));
  player.registerMode(new BusRideMode(player, world));
  player.registerMode(new HeliMode(player, world));
}
