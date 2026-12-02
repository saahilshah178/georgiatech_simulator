import { WalkMode } from './walk.js';

/** Riding a Stinger bus as a passenger. Entered by boarding at a stop. */
export class BusRideMode extends WalkMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'busride';
    this.label = 'Stinger';
    this.icon = '🚌';
    this.key = '';
    this.selectable = false;
  }
}
