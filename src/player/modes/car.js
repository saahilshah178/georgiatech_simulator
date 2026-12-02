import { WalkMode } from './walk.js';

/** Driving a car taken from traffic or a parking lot. Entered with E next to one. */
export class CarMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'car';
    this.label = 'Car';
    this.icon = '🚙';
    this.key = '';
    this.selectable = false;
  }
}
