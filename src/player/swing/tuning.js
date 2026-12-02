// Tunables for the web-swinging mode. One place so the arcs stay predictable.
// Units: metres, seconds, m/s, m/s².

export const SWING = {
  // world
  gravity: 9.81 * 2.0, // game-scale gravity (one value for every airborne state)
  substepHz: 120, // fixed physics sub-steps per second
  center: 1.0, // body centre above the feet: the rope pulls on this point
  radius: 0.38,
  height: 1.7,
  maxSpeed: 80,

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
  pumpCap: 48, // no pumping above this speed
  brake: 6,
  steer: 7, // A/D side force while on a web
  releaseBoost: 4.2, // extra kick along velocity for a well-timed release
  releaseBoostPerSpeed: 0.07,

  // free fall control
  airSteer: 6,
  airPush: 3.5,
  airPushCap: 18,

  // glide (wingsuit-style, slow and floaty): cruise speed and sink rate, W dives, S flares
  glideSpeed: 19,
  glideSink: 2.4, // glide ratio ≈ 8
  glideDiveSpeed: 30,
  glideDiveSink: 8,
  glideFlareSpeed: 10,
  glideFlareSink: 0.9,
  glideSettle: 2.6, // 1/s: how fast the sink rate settles (a fast fall swoops out in ~0.5 s)
  glideAccel: 4,
  glideDecel: 2.5,
  glideTurn: 1.6, // rad/s of turn at full bank
  glideBank: 0.75,

  // ground
  runSpeed: 10.5,
  sprintSpeed: 18.5,
  groundAccel: 42,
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
  zipSpeed: 60,
  zipAccel: 100,
};
