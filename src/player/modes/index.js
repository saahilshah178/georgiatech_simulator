import { WalkMode } from './walk.js';
import { ScooterMode } from './scooter.js';
import { BikeMode } from './bike.js';
import { WreckMode } from './wreck.js';
import { SwingMode } from './swing.js';
import { TumbleMode } from './tumble.js';

/** Register every way of getting around. Order = order in the mode bar (keys 1-5). */
export function registerModes(player, world) {
  player.registerMode(new WalkMode(player, world));
  player.registerMode(new ScooterMode(player, world));
  player.registerMode(new BikeMode(player, world));
  player.registerMode(new WreckMode(player, world));
  player.registerMode(new SwingMode(player, world));
  player.registerMode(new TumbleMode(player, world));
}
