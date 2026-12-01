import { WalkMode } from './walk.js';

// Placeholder — replaced by the real Wreck implementation.
export class WreckMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'wreck';
    this.label = 'Wreck';
    this.icon = '🚗';
    this.key = 'Digit4';
    this.walkSpeed = 18;
    this.sprintSpeed = 18 * 1.5;
    this.topSpeed = this.sprintSpeed;
  }
}
