import { WalkMode } from './walk.js';

/** Camera drone: fly anywhere. */
export class DroneMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'drone';
    this.label = 'Drone';
    this.icon = '🛸';
    this.key = 'Digit6';
  }
}
