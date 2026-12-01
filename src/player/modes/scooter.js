import { WalkMode } from './walk.js';

// Placeholder — replaced by the real Scooter implementation.
export class ScooterMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'scooter';
    this.label = 'Scooter';
    this.icon = '🛴';
    this.key = 'Digit2';
    this.walkSpeed = 8;
    this.sprintSpeed = 8 * 1.5;
    this.topSpeed = this.sprintSpeed;
  }
}
