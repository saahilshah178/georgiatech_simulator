import { WalkMode } from './walk.js';

// Placeholder — replaced by the real Bike implementation.
export class BikeMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'bike';
    this.label = 'Bike';
    this.icon = '🚲';
    this.key = 'Digit3';
    this.walkSpeed = 11;
    this.sprintSpeed = 11 * 1.5;
    this.topSpeed = this.sprintSpeed;
  }
}
