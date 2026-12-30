// Move a character's rendered mesh before revealing it. Respawns otherwise
// expose the mesh for one frame at its previous position (or at the origin for
// a newly-created remote character) before the normal update loop catches up.
export function showSpawnedMesh(mesh, position, visible = true) {
  if (!mesh) return;
  if (position) mesh.position?.copy?.(position);
  mesh.visible = !!visible;
}
// First solo visit. Select a real start by its landmark, above the street when
// several levels share the same footprint. Later rounds use the whole pool.
const openings = {
  prism: [-9, 18, .43],
  bloom: [-26, 5, -.16],
  powderkeg: [10, -23, .017],
  afterhours: [-3.6, 12.9, .182],
  orrery: [0, -47.5, .29],
  arena: [-21.5, 20, -.13],
  fortress: [40, 0, -.18],
  oldwest: [-190, -108, -.025],
  asteroids: [40, 18, -.08],
  canopy: [37, -51, .085],
  mycelium: [-10, 55, .015],
  city: [22.5, -38, -.06],
  sanctum: [35, 14, 0],
  tidebreaker: [-12, 34, -.08],
  reef: [0, -80, -.09],
  solar: [82, -2, .17],
  olympus: [17, -52, .237],
};

export function openingView(id, starts) {
  if (!openings[id]) return null;
  const [x,z,pitch] = openings[id];
  let pos;
  for (const point of starts) {
    if (Math.abs(point.x - x) > .05 || Math.abs(point.z - z) > .05) continue;
    if (!pos || point.y > pos.y) pos = point;
  }
  return pos ? { pos, pitch } : null;
}
