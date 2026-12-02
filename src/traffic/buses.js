// Stinger buses; world.buses. The loops below are placeholders drawn by hand along the road graph.
const ROUTES = [
  { name: 'Red Route', color: '#d63b3b', buses: 2, waypoints: [[265, -136], [-119, -282], [-555, -46], [-254, 255], [37, 369], [256, 198]] },
  { name: 'Tech Square', color: '#eaaa00', buses: 1, waypoints: [[713, -126], [565, -129], [547, -644], [678, -642]] }, // 5th St bridge, Williams, 10th, Spring
  { name: 'North Ave / Techwood', color: '#3b7dd6', buses: 1, waypoints: [[411, 487], [91, 483], [147, 197], [418, 198]] },
];

export function createBuses(world) {
  const sim = world.traffic?.sim;
  if (!sim) return null;
  const routes = sim.addBusRoutes(ROUTES);
  return { routes };
}
