import { WalkMode } from './walk.js';

// Placeholder — replaced by the real Swing implementation.
export class SwingMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'swing';
    this.label = 'Swing';
    this.icon = '🕸️';
    this.key = 'Digit5';
    this.walkSpeed = 14;
    this.sprintSpeed = 14 * 1.5;
    this.topSpeed = this.sprintSpeed;
  }
}
