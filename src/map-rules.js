import { PINBALL_STARTS } from './pinball.js';

export const DEFAULT_MATCH_TIME = 5 * 60;
export const mapMatchTime = id => id === 'olympus' ? 10 * 60 : DEFAULT_MATCH_TIME;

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

export const SHARED_STARTS = {
  oldwest: [[-190, 0.1, -108], [190, 0.1, 108], [-190, 0.1, 108], [190, 0.1, -108], [0, 0.1, -152], [0, 0.1, 152], [-172, 0.1, 0], [172, 0.1, 0], [-97,.1,-53], [106,.1,-105], [47,.1,102], [-78,.1,85]],
  bloom: [[-24, 0.1, -24], [24, 0.1, 24], [-24, 0.1, 24], [24, 0.1, -24], [0, 0.1, -27], [0, 0.1, 27], [-27, 0.1, 0], [27, 0.1, 0], [-26,4.05,5], [26,4.05,-5]],
  powderkeg: [
    [-38,26.1,-56], [-35,.1,55], [-46,13.1,5], [-33.5,20.1,-9],
    [38,26.1,-56], [35,.1,55], [45,13.1,3], [36.7,23.1,-8],
    [10,20.66,-23], [0,26.1,-58], [-8,13.1,0], [8,13.1,0],
    [-50,26.1,-71], [50,.1,71], [0,6.1,28], [0,20.1,-28],
  ],
  afterhours: [
    [-42,.1,1], [-30,.1,13], [-31,7.1,-30], [-34,14.1,29],
    [41,.1,1], [30,.1,-13], [31,7.1,30], [34,14.1,-29],
    [26,.1,37.6], [34,.1,-34.8], [-3.6,.1,12.9], [0,.1,-18.5],
    [-16,14.1,32], [16,14.1,-32], [-17,.1,-37], [11,.1,36],
  ],
  orrery: [
    [-50,.1,10], [-50,.1,-10], [-46,.1,0], [-14,10.1,-8],
    [50,.1,10], [50,.1,-10], [46,.1,0], [14,10.1,8],
    [10,.1,51], [-11,.1,-52], [0,10.1,47.5], [0,10.1,-47.5],
    [49,10.1,0], [-49,10.1,0],
  ],
  arena: [
    [25, 0.1, 45], [25, 0.1, -45], [-15, 0.1, 20], [-15, 0.1, -24],
    [-21.5, 5.1, 20], [-50, 5.1, 45], [-55, 0.1, -33], [55, -4.9, 26],
    [-74, 0.1, -5], [72, 0.1, 0], [54, -4.9, -20], [2, 9.2, -4],
    [-13,.1,-35], [-15,.1,34], [-42,-4.9,-1], [-53,.1,-50], [12.5,.1,-52], [10,.1,53],
    [-66,.1,13], [-38,5.1,50],
  ],
  fortress: [
    [-60,.1,30], [60,.1,-30], [-60,.1,-30], [60,.1,30], [0,.1,-40], [0,.1,42],
    [-30,.1,-40], [30,.1,40], [-40,.1,0], [40,.1,0], [-72,.1,8], [72,.1,8],
    [-40,11.1,0], [40,11.1,0], [0,19.2,30], [-1.1,7.95,-28],
    [-68,7.8,-39], [68,7.8,39], [-32,5.1,54], [32,5.1,-54],
  ],
  canopy: [
    [-32,10.2,-45], [32,10.2,45], [0,8.2,-7], [-68,.1,25], [68,.1,-25],
    [-40,20.2,40], [40,20.2,-40], [8,10.2,45], [-8,10.2,-45],
    [-34,.1,-30], [34,.1,-30], [-34,.1,30], [34,.1,30],
    [-37,30.2,-51], [37,30.2,-51], [-37,30.2,51], [37,30.2,51],
  ],
  mycelium: [
    [-72,.1,55], [-72,2.3,-25], [-34.2,7.2,-5], [-10,10,-66],
    [72,.1,55], [72,.1,-25], [34.2,7.2,-4], [10,10,-66],
    [0,.1,63], [0,.1,18], [4.65,8.2,8], [-4.65,15.2,8], [-4,.25,-66], [-52,10.3,43],
    [-35,13.2,44], [25,15.2,43], [-40,14.2,-3], [40,14.2,-2],
    [-10,15.2,55], [10,15.2,55],
  ],
  reef: [
    [-72,-27.33,-24], [72,-35.86,24], [-52,-39.88,43], [50,-36.36,-44],
    [-20,-34.86,-66], [23,-36.80,67], [-16,-31.50,20], [18,-37.67,-16],
    [-47,-19.31,-16], [36,-22.63,30], [0,-29.78,54], [4,-25.77,-54],
    [0,-17,-80], [42,-19,51], [-60,-18,-42], [59,-20,-50],
  ],
  city: [
    [-58, 12.2, -35], [32, 18.2, 34], [64, 10.2, 30], [0, 0.1, -56],
    [0, 0.1, 56], [-40, 0.1, 0], [52, 0.1, 0], [-18, 20.2, -42],
    [-21, 8.2, 32], [-64, 24.2, 39], [8, 10.2, 5.3], [22.5, 28.2, -38],
  ],
  sanctum: [
    [44, 0.1, 44], [-44, 0.1, 44], [44, 0.1, -44], [-44, 0.1, -44], [0, 0.1, 30], [3, 0.1, -35],
    [35, 0.1, 14], [-35, 0.1, 6], [16, 0.1, 22], [-16, 0.1, 22], [22, 0.1, -22], [-16, 0.1, -22],
  ],
};

export const LOBBY_MAPS = [
  { id: 'pinball', name: 'PINBALL PANIC', bounds: 41, spawns: PINBALL_STARTS },
  { id: 'orrery', name: 'THE ORRERY', bounds: { x: 65, z: 90 }, spawns: SHARED_STARTS.orrery },
  { id: 'afterhours', name: 'AFTER HOURS', bounds: { x:52, z:42 }, spawns: SHARED_STARTS.afterhours },
  { id: 'powderkeg', name: 'POWDER KEG', bounds: { x:60, z:76 }, spawns: SHARED_STARTS.powderkeg },
  { id: 'arena', name: 'BLAST COMPLEX', bounds: { x: 80, z: 62 }, spawns: SHARED_STARTS.arena },
  { id: 'fortress', name: 'FORTRESS FALLS', bounds: { x: 115, z: 82 }, spawns: SHARED_STARTS.fortress },
  { id: 'oldwest', name: 'RED ROCK RANGE', bounds: { x: RED_ROCK_RANGE_BOUNDS.halfX, z: RED_ROCK_RANGE_BOUNDS.halfZ }, spawns: SHARED_STARTS.oldwest },
  { id: 'asteroids', name: 'ASTEROID BELT', bounds: 90, spawns: [[-75, 14.2, 0], [75, 14.2, 0], [0, 12.4, -48], [-5.5, 2.4, 44], [-40, 8.4, -18], [40, 8.4, 18], [-44, 13.4, -46], [47, 0.4, 46], [-8, 9.3, -2]] },
  { id: 'canopy', name: 'CANOPY', bounds: 83, spawns: SHARED_STARTS.canopy },
  { id: 'mycelium', name: 'MYCELIUM GROVE', bounds: 83, spawns: SHARED_STARTS.mycelium },
  { id: 'city', name: 'NEON HEIGHTS', bounds: 87, spawns: SHARED_STARTS.city },
  { id: 'sanctum', name: 'THE LABYRINTH', bounds: 64, spawns: SHARED_STARTS.sanctum },
  { id: 'tidebreaker', name: 'TIDEBREAKER', bounds: 82, spawns: [[-50, 14.2, -8], [-50, 14.2, 8], [-35, 8.2, -34], [-12, 8.2, 34], [18, 8.2, -34], [38, 8.2, 34], [49, 8.2, -18], [49, 8.2, 18]] },
  // Bounds extend beyond the 120m shark line so authoritative multiplayer
  // movement reaches the hazard instead of being clamped just before it.
  { id: 'reef', name: 'SUNKEN REEF', secret: true, bounds: 150, spawns: SHARED_STARTS.reef },
  { id: 'prism', name: 'PRISM RUN', secret: true, bounds: 44, spawns: [
    [-18, .3, 0], [18, .3, 0], [0, .3, -18], [0, .3, 18],
    [-9, .3, -9], [9, .3, 9], [-9, .3, 9], [9, .3, -9],
  ] },
  { id: 'bloom', name: 'INFINITE BLOOM', secret: true, bounds: 48, spawns: SHARED_STARTS.bloom },
  // Mirrors buildSolarFlare FFA spawns. Bounds cover the sunward wing tip (~x97 / z-61).
  { id: 'solar', name: 'SOLAR FLARE', secret: true, bounds: 110, spawns: [[-8, 0.1, -8], [-8, 0.1, 1], [-11, 7.4, 8], [33, 0.1, 20], [33, 0.1, 31], [51, 7.4, 6], [0, 0.1, 5], [5, 7.4, -8], [78, 7.5, 8]] },
  { id: 'olympus', name: 'OLYMPUS MONS', secret: true, bounds: 430, spawns: [[-18, 60.6, 32], [18, 60.6, 32], [-52, 60.6, 38], [52, 60.6, 38], [-44, 60.6, -14], [44, 60.6, -14], [-15, 60.6, -52], [15, 60.6, -52], [-44, 74.6, 20], [44, 74.6, 20], [-20, 90.6, 26], [20, 90.6, 26]] },
];

export const BOT_NAMES = [
  'Whiplash', 'Tornado', 'Cyclone', 'Vortex', 'Blitz', 'Comet', 'Turbo', 'Zapper',
  'Meteor', 'Riptide', 'Nova', 'Quake', 'Phantom', 'Rocket', 'Tempest', 'Ember',
];

export function shuffledRoster(preferred, random = Math.random) {
  const names = BOT_NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  if (names.includes(preferred)) names.push(...names.splice(names.indexOf(preferred), 1));
  return names;
}
