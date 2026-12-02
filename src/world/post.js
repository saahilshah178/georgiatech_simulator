// Post-processing chain. Return { render(), setSize(w, h) } to take over drawing, or null to
// render the scene straight to the canvas.
export function createPost(world) {
  return null;
}
