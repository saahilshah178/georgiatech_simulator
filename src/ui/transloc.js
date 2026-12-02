// The bus tracker screen (routes, stops, live buses, arrival times). Opened with B; the game is
// paused while it is up. Same shape as BigMap: { open, toggle(on) }.
export class Transloc {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.hud = hud;
    this.open = false;
  }

  toggle(on = !this.open) {
    this.open = on;
  }
}
