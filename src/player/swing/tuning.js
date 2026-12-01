// Tunables for the web-swinging mode. One place so the arcs stay predictable.
// Units: metres, seconds, m/s, m/s².

export const SWING = {
  // world
  gravity: 9.81 * 2.0, // game-scale gravity (one value for every airborne state)
  substepHz: 120, // fixed physics sub-steps per second
  center: 1.0, // body centre above the feet: the rope pulls on this point
  radius: 0.38,
  height: 1.7,
  maxSpeed: 75,

  // quadratic air drag: a = k v² (+ a stiffer term above `soft` so terminal velocity is ~60 m/s)
  drag: 0.0015,
  dragHi: 0.06,
  dragSoft: 46,
  diveDrag: 0.5, // drag multiplier while diving
  diveSoft: 56,

  // rope
  minRope: 4,
  maxRange: 125,
  reelRate: 10, // Shift
  autoReelRate: 16, // keeping the arc off the ground
  attachReelRate: 14, // max pull speed toward the anchor right after a long shot
  clearance: 1.8, // body centre stays this far above anything under the arc

  // companion drone: a stand-in anchor where nothing real is tall enough
  drone: true,
  droneMin: 22, // hovers at least this far above whatever is under it
  droneCeiling: 85, // ...and never higher than this above the ground

  // swing control
  pump: 6, // tangential push while holding W (strongest at the bottom of the arc)
  pumpCap: 38, // no pumping above this speed
  brake: 6,
  steer: 7, // A/D side force while on a web
  releaseBoost: 4.2, // extra kick along velocity for a well-timed release
  releaseBoostPerSpeed: 0.07,

  // free fall control
  airSteer: 6,
  airPush: 3.5,
  airPushCap: 14,

  // glide (wingsuit-style): lift ∝ v², drag ∝ v²; equilibrium ≈ 24 m/s at ~16° down
  glideLift: 0.032,
  glideDrag: 0.009,
  glideBank: 0.75,

  // ground
  runSpeed: 7,
  sprintSpeed: 11,
  groundAccel: 32,
  groundCoast: 9, // deceleration while carrying more speed than you are asking for
  tapJump: 1.6, // metres
  superJump: 14, // metres, fully charged
  chargeTime: 0.65,

  // walls
  climbSpeed: 7,
  wallStrafe: 4,
  wallRunMin: 9, // tangential speed needed to wall-run instead of cling
  splat: 22, // head-on impact speed that knocks you down

  // web-zip
  zipRange: 110,
  zipSpeed: 44,
  zipAccel: 75,
};
