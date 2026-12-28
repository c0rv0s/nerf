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
  orrery: [0, -47.5, -.14],
  arena: [-21.5, 20, -.13],
  fortress: [40, 0, -.18],
  oldwest: [-190, -108, -.025],
  asteroids: [40, 18, -.08],
  canopy: [40, -40, -.14],
  mycelium: [-34.2, -5, -.02],
  city: [22.5, -38, -.21],
  sanctum: [35, 14, 0],
  tidebreaker: [-12, 34, -.08],
  reef: [36, 30, -.09],
  solar: [70, 0, 0],
  olympus: [-17, -52, -.11],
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
