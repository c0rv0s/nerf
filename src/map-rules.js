// Match-size rules shared by the browser client and authoritative server.
// Vote lobbies still hold eight people; a smaller map can only be selected
// when the current lobby fits its match limit.
export const DEFAULT_MAP_PLAYER_LIMIT = 8;
export const RED_ROCK_RANGE_BOUNDS = Object.freeze({
  width: 500,
  depth: 400,
  halfX: 250,
  halfZ: 200,
  expansionPerEdge: 21.5,
});

const MAP_PLAYER_LIMITS = Object.freeze({
  bloom: 4,
});

export const SANCTUM_PORTALS = Object.freeze([
  Object.freeze({ x: 28, z: 48.45, yaw: Math.PI, triggerZ: 46.0, outX: -28, outZ: -44.5 }),
  Object.freeze({ x: -28, z: -48.45, yaw: 0, triggerZ: -46.0, outX: 28, outZ: 44.5 }),
]);

export const WEAPON_ID_LIST = Object.freeze([
  'blaster', 'scatter', 'pulsar', 'sidewinder', 'zooka',
  'whomper', 'hyper', 'parasite', 'loophole', 'refractor', 'thunderbolt',
]);

export const WEAPON_IDS = new Set(WEAPON_ID_LIST);

export const WORLD_EVENT_IDS = new Set([
  'lava', 'water', 'storm', 'void', 'meteor', 'comet', 'gator', 'shark', 'solar',
]);

export function mapPlayerLimit(mapOrId, fallback = DEFAULT_MAP_PLAYER_LIMIT) {
  const id = typeof mapOrId === 'string' ? mapOrId : mapOrId?.id;
  return MAP_PLAYER_LIMITS[id] ?? fallback;
}
