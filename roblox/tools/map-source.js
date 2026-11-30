import * as THREE from 'three';
import { MAPS, buildAtrium, buildHallOfFame, texturesReady } from '/src/maps.js';

const maps = [
  { id: 'atrium', name: 'GRAND ATRIUM', build: buildAtrium },
  { id: 'hall', name: 'HALL OF FAME', build: buildHallOfFame },
  ...MAPS,
];
export const catalog = maps.map(({ id, name, desc, secret, thumb }) =>
  ({ id, name, subtitle: desc, secret, accent: thumb?.match(/#[\da-f]{6}/gi)?.at(-1) || '#ffc860' }));

const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const round = value => Math.round(value * 1000) / 1000;
const numbers = values => values.map(round);
const xyz = point => numbers(point.toArray());
const boundsKey = (center, size) => [...center, ...size].map(value => Math.round(value * 50)).join('/');
const unitMatrix = new THREE.Matrix4();
const swatches = new WeakMap();
function textureSwatch(texture) {
  const image = texture?.image;
  if (!image?.width || !image.height) return null;
  if (!swatches.has(image)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const draw = canvas.getContext('2d', { willReadFrequently: true });
    draw.drawImage(image, 0, 0, 12, 12);
    const rgba = draw.getImageData(0, 0, 12, 12).data;
    const sum = [0, 0, 0];
    let coverage = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      const alpha = rgba[i + 3] / 255;
      coverage += alpha;
      for (let c = 0; c < 3; c++) sum[c] += rgba[i + c] * alpha;
    }
    const mean = new THREE.Color().setRGB(...sum.map(value => value / (255 * Math.max(coverage, 1))), THREE.SRGBColorSpace);
    swatches.set(image, [mean, coverage / 144]);
  }
  return swatches.get(image);
}

const mapColors = {
  atrium: 0x354c60, hall: 0x534055, orrery: 0x315359, arena: 0x465168,
  fortress: 0x62607a, oldwest: 0xa05234, asteroids: 0x424055, canopy: 0x514233,
  mycelium: 0x304556, city: 0x36244f, sanctum: 0x3b325b, tidebreaker: 0x345165,
  reef: 0x447780, prism: 0x35205c, bloom: 0x4f591a, solar: 0x3e4e5f, olympus: 0x91533e,
};

function style(material, geometry) {
  let alpha = material.transparent ? (material.opacity ?? 1) : 1;
  const baked = geometry.attributes.color;
  const color = material.color?.clone() || new THREE.Color(0xffffff);
  if (material.vertexColors && baked?.count) {
    color.multiply(new THREE.Color(baked.getX(0), baked.getY(0), baked.getZ(0)));
  }
  const texture = textureSwatch(material.map);
  if (texture) {
    const white = color.r > 0.85 && color.g > 0.85 && color.b > 0.85;
    if (white) color.multiply(texture[0].clone().lerp(new THREE.Color(0xffffff), 0.18));
    if (geometry.type === 'PlaneGeometry' && material.transparent) alpha *= Math.min(1, texture[1] * 1.35);
  }
  const emissive = material.emissiveIntensity > 0.45 && material.emissive?.getHex() > 0x080808;
  if (emissive) color.lerp(material.emissive, 0.49);
  const path = material.map?.image?.src || '';
  const finish = emissive ? 'Neon' : /wood|trim-timber|bark|plank/.test(path) ? 'WoodPlanks' :
    /brick/.test(path) ? 'Brick' : /rock|stone|basalt|cliff|slate/.test(path) ? 'Slate' :
    /grass|moss|leaf/.test(path) ? 'Grass' : /sand/.test(path) ? 'Sand' :
    material.metalness > 0.6 ? 'Metal' : alpha < 0.85 ? 'Glass' : 'SmoothPlastic';
  return [color.getHex(), finish, round(1 - alpha)];
}

function transforms(matrix) {
  const elements = matrix.elements;
  const axes = [vector(...elements.slice(0, 3)), vector(...elements.slice(4, 7)),
    vector(...elements.slice(8, 11))];
  return axes;
}

function boxRecord(kind, matrix, size, center, appearance, collision = 0, track = 0) {
  const axes = transforms(matrix);
  size = size.clone().multiply(vector(...axes.map(axis => axis.length())));
  if (size.x < 0.012 || size.y < 0.012 || size.z < 0.012 || size.length() > 4100) return null;
  const origin = center.clone().applyMatrix4(matrix);
  if (axes[0].clone().cross(axes[1]).dot(axes[2]) < 0) axes[2].negate();
  return [kind, ...xyz(origin), ...xyz(size), ...axes.flatMap(axis => xyz(axis.normalize())),
    ...appearance, collision, track];
}

function cartesianBox(box) {
  return [box.getCenter(vector()), box.getSize(vector())];
}

function polygonStats(geometry) {
  const positions = geometry.attributes.position;
  const indices = geometry.index;
  const count = indices?.count ?? positions?.count ?? 0;
  if (!count || !positions) return { count: 0 };
  return { positions, indices, count };
}

// Recover transformed boxes in EnvironmentBatch, where Three's primitive
// type is lost when a box is converted to unindexed BufferGeometry.
function bakedBox(geometry) {
  const { positions, count } = polygonStats(geometry);
  if (count !== 36 || geometry.type !== 'BufferGeometry') return null;
  const normals = geometry.attributes.normal;
  if (!normals) return null;
  const x = vector().fromBufferAttribute(normals, 0).normalize();
  const y = vector().fromBufferAttribute(normals, 12).normalize();
  const z = vector().fromBufferAttribute(normals, 24).normalize();
  if (Math.abs(x.dot(y)) + Math.abs(x.dot(z)) + Math.abs(y.dot(z)) > 0.005) return null;
  for (let i = 0; i < 36; i++) {
    const n = vector().fromBufferAttribute(normals, i);
    const expected = [x, y, z][Math.floor(i / 12)];
    if (Math.abs(n.dot(expected)) < 0.999) return null;
  }
  const basis = new THREE.Matrix4().makeBasis(x, y, z);
  const inverse = basis.clone().invert();
  const box = new THREE.Box3();
  for (let i = 0; i < 36; i++) box.expandByPoint(vector().fromBufferAttribute(positions, i).applyMatrix4(inverse));
  return [...cartesianBox(box), basis];
}

function triangleList(geometry, matrix) {
  const { positions, indices, count } = polygonStats(geometry);
  const vertices = new Map();
  const vertex = index => {
    const offset = indices ? indices.getX(index) : index;
    if (!vertices.has(offset)) vertices.set(offset, vector().fromBufferAttribute(positions, offset).applyMatrix4(matrix));
    return vertices.get(offset);
  };
  const faces = [];
  for (let i = 0; i < count; i += 3) faces.push([vertex(i), vertex(i + 1), vertex(i + 2)]);
  return faces;
}

// Vertex clustering keeps continuous walkable terrain and arch openings.
function simplifyTriangles(faces, limit, step = 0) {
  if (!faces.length) return [];
  const bounds = new THREE.Box3();
  for (const face of faces) for (const point of face) bounds.expandByPoint(point);
  const size = bounds.getSize(vector());
  let result;
  for (let attempt = 0; attempt < 14; attempt++) {
    const seen = new Set();
    const cells = new Map();
    let nextIndex = 0;
    const condensed = point => {
      const coordinates = point.toArray();
      const key = coordinates.map(n => Math.round(n / (step || 0.001))).join('/');
      if (!cells.has(key)) cells.set(key, { i: nextIndex++, point });
      return cells.get(key);
    };
    result = [];
    for (const face of faces) {
      const vertices = face.map(condensed);
      if (new Set(vertices.map(v => v.i)).size < 3) continue;
      const key = vertices.map(v => v.i).sort((a, b) => a - b).join('/');
      if (seen.has(key)) continue;
      const [a, b, c] = vertices.map(v => v.point);
      if (b.clone().sub(a).cross(c.clone().sub(a)).length() < 0.014) continue;
      seen.add(key);
      result.push([a,b,c]);
    }
    if (result.length <= limit || !step && faces.length < limit) break;
    step = step ? step * 1.36 : Math.max(0.06, size.length() / Math.sqrt(limit) / 2);
  }
  return result;
}

function collisionSkin(name, base) {
  if (/timber|bark|trunk|branch|log/.test(name)) return [0x654833, 'Wood', 0];
  if (/rail|station|deck|track|lift|stellar|solar/.test(name)) return [base, 'Metal', 0];
  if (/reef/.test(name)) return [/arch/.test(name) ? 0x586b6e : 0x446c72, 'Slate', 0];
  return [base, 'Slate', 0];
}

function convexPanels(parts, collider, appearance) {
  const { axis, center, halfLength, innerRadius, outerRadius } = collider;
  const rotation = axis === 'x' ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) :
    axis === 'z' ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : new THREE.Matrix4();
  rotation.setPosition(center);
  const segments = axis === 'y' ? 56 : 24;
  for (let i = 0; i < segments; i++) {
    const angle = 2 * Math.PI * i / segments;
    const panel = rotation.clone().multiply(new THREE.Matrix4().makeRotationY(angle));
    const span = 2 * outerRadius * Math.tan(Math.PI / segments);
    parts.push(boxRecord('box', panel, vector(outerRadius - innerRadius, 2 * halfLength, span),
      vector((outerRadius + innerRadius) / 2), appearance, 1));
  }
}

function supportRamp(ramp) {
  const alongX = ramp.oriented || ramp.axis === 'x';
  const length = ramp.oriented ? ramp.length : alongX ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
  const width = ramp.oriented ? ramp.width : alongX ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
  const height = ramp.h1 - ramp.h0;
  const angle = Math.atan2(height, length);
  const slope = alongX ? new THREE.Matrix4().makeRotationZ(angle) : new THREE.Matrix4().makeRotationX(-angle);
  const rotate = new THREE.Matrix4().makeRotationY(-(ramp.yaw || 0));
  const matrix = rotate.clone().multiply(slope);
  const x = ramp.oriented ? ramp.centerX : (ramp.minX + ramp.maxX) / 2;
  const z = ramp.oriented ? ramp.centerZ : (ramp.minZ + ramp.maxZ) / 2;
  const center = vector(x, (ramp.h0 + ramp.h1) / 2, z);
  center.addScaledVector(vector(0, 1, 0).transformDirection(matrix), -0.2);
  matrix.setPosition(center);
  const distance = Math.hypot(height, length);
  return boxRecord('box', matrix, alongX ? vector(distance, 0.4, width) : vector(width, 0.4, distance),
    vector(), [0xffffff, 'SmoothPlastic', 1], 1, ramp.dynamic ? 1 : 0);
}

function trackData(scene, world, id) {
  const tracks = [];
  const groups = new Map();
  const register = (kind, object) => {
    const track = tracks.length + 1;
    tracks.push({ kind });
    groups.set(object, track);
    return track;
  };
  if (world.orrery) register('orrery', world.orrery.moving);
  for (const door of world.doors || []) {
    const track = register('door', door.mesh);
    Object.assign(tracks[track - 1], { at: [door.x, door.y, door.z], along: door.along,
      travel: (door.along ? door.w : door.d) + 0.1, phase: door.runePhase });
    door.collider.robloxTrack = track;
    world.colliders.push(door.collider);
  }
  if (world.doors) world._doorsArmed = true;

  if (id === 'atrium') {
    const c = world.colliders.find(c => c.dynamic && c.min?.y < 0 && Math.abs(c.min.x + 7) < 0.01);
    if (c) {
      const hatch = scene.children.find(o => Math.abs(o.position.y + 0.15) < 0.001 &&
        o.geometry?.parameters?.width === 14 && o.geometry?.parameters?.depth === 10);
      c.robloxTrack = register('hatch', hatch);
    }
  }
  if (world.transit) {
    const transit = world.transit;
    const train = register('train', transit.group);
    const schedule = transit.schedule;
    tracks[train - 1].cycle = round(schedule.cycle);
    tracks[train - 1].poses = Array.from({ length: Math.ceil(schedule.cycle * 12) + 1 }, (_, i) => {
      const { position, tangent, doors } = schedule.sample(i / 12);
      return numbers([...position, ...tangent, doors]);
    });
    tracks[train - 1].start = tracks[train - 1].poses[0];
    for (const door of transit.boxes.filter(box => box.openDir)) {
      const track = register('trainDoor', door.mesh);
      tracks[track - 1].dir = door.openDir;
      tracks[track - 1].parent = train;
    }
  }
  for (const { group, collider, ...motion } of world.exportLifts || []) {
    const track = register('lift', group);
    Object.assign(tracks[track - 1], motion);
    collider.robloxTrack = track;
  }
  const fauna = [
    ...(world.myceliumToads || []).map(toad => ['toad', toad.root]),
    ...(world.sharks || []).map(shark => ['shark', shark]),
    ...(world.whale ? [['whale', world.whale]] : []),
    ...(world.gator ? [['gator', world.gator.group]] : []),
  ];
  if (fauna.length > 0) {
    const basis = object => [ ...xyz(object.getWorldPosition(vector())),
      ...transforms(object.matrixWorld).flatMap(axis => xyz(axis.normalize())) ];
    const step = 1 / 6;
    const initialize = () => {
      world._t = -step;
      world.update(step, []);
      scene.updateMatrixWorld(true);
    };
    initialize();
    const animals = fauna.map(([species, object]) => {
      const index = register('fauna', object);
      const track = tracks[index - 1];
      track.species = species;
      track.start = basis(object);
      track.poses = [];
      return { track, object };
    });
    for (let i = 0; i <= 360; i++) {
      world.update(i === 0 ? 0 : step, []);
      for (const { object, track } of animals) {
        object.updateWorldMatrix(true, false);
        track.poses.push(basis(object));
      }
    }
    initialize();
    for (const { object, track } of animals) {
      track.start = basis(object);
    }
  }
  return { tracks, groups };
}

function collectGeometry(scene, world, id, groups) {
  const parts = [], visibleBoxes = new Map();
  const base = mapColors[id];
  const visualBudget = id === 'atrium' ? 2600 : id === 'orrery' ? 1900 : 1400;
  let visualFaces = 0;
  const showHidden = id === 'atrium' ? ['atrium-hidden-secret-space-map'] : [];
  const insert = (record, collision = false) => {
    if (!record) return;
    parts.push(record);
    const axisAligned = record[0] === 'box' && record.slice(7,16).every(n => Math.abs(n) === 1 || n === 0);
    if (!collision && axisAligned && record[18] < 0.85) {
      const box = new THREE.Box3().setFromCenterAndSize(vector(...record.slice(1,4)),
        vector(Math.abs(record[7])*record[4] + Math.abs(record[10])*record[5] + Math.abs(record[13])*record[6],
          Math.abs(record[8])*record[4] + Math.abs(record[11])*record[5] + Math.abs(record[14])*record[6],
          Math.abs(record[9])*record[4] + Math.abs(record[12])*record[5] + Math.abs(record[15])*record[6]));
      const [center, size] = cartesianBox(box);
      visibleBoxes.set(boundsKey(center.toArray(), size.toArray()), record);
    }
  };
  const emitGeometry = (o, g, matrix, track, material, name) => {
    if (!material || material.visible === false) return;
    if (g.userData.sourceParts) {
      for (const child of g.userData.sourceParts) emitGeometry(o, child, matrix, track, material, name);
      return;
    }
    g.computeBoundingBox();
    const [center, size] = cartesianBox(g.boundingBox);
    const scaled = size.clone().multiply(vector(...transforms(matrix).map(a => a.length())));
    const span = Math.max(scaled.x, scaled.y, scaled.z);
    if (span < 0.07 || span > 420 && g.type !== 'BoxGeometry' || !Number.isFinite(span)) return;
    const finish = style(material, g);
    if (finish[2] > 0.93) return;
    if (g.type === 'BoxGeometry' || g.type === 'PlaneGeometry') {
      size.z = Math.max(0.025, size.z);
      insert(boxRecord('box', matrix, size, center, finish, 0, track));
    } else if (g.type === 'CylinderGeometry' || g.type === 'CircleGeometry') {
      // Roblox cylinders run on local X.
      if (g.type === 'CircleGeometry') {
        insert(boxRecord('cylinder', matrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI/2)),
          vector(0.045, size.y, size.x), center, finish, 0, track));
      } else {
        insert(boxRecord('cylinder', matrix.clone().multiply(new THREE.Matrix4().makeRotationZ(Math.PI/2)),
          vector(size.y, size.x, size.z), vector(center.y, -center.x, center.z), finish, 0, track));
      }
    } else if (/Sphere|Icosahedron|Dodecahedron|Octahedron/.test(g.type)) {
      insert(boxRecord('ball', matrix, size, center, finish, 0, track));
    } else {
      const box = bakedBox(g);
      if (box) {
        const [center, size, basis] = box;
        insert(boxRecord('box', matrix.clone().multiply(basis), size, center, finish, 0, track));
      } else if (span < 2.3 && g.type !== 'ExtrudeGeometry') {
        insert(boxRecord('ball', matrix, size, center, finish, 0, track));
      } else if (visualFaces < visualBudget || name.includes('conservatory')) {
        const faces = triangleList(g, matrix);
        const quota = Math.max(12, Math.min(id === 'atrium' ? 150 : 100, Math.round(span * 8)));
        for (const triangle of simplifyTriangles(faces, quota)) {
          parts.push(['tri', ...triangle.flatMap(xyz), ...finish, 0, track]);
          visualFaces++;
        }
      }
    }
  };
  const traverse = (o, inherited = 0, path = '') => {
    const name = o.name || path;
    if ((!o.visible && !showHidden.includes(o.name)) || /sky|starfield|lightning|godray|horizon/i.test(o.name)) return;
    const track = groups.get(o) || inherited;
    if (o.isMesh) {
      if (id === 'tidebreaker' && o.material?.uniforms?.uClip && o.geometry.type === 'PlaneGeometry') return;
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.isInstancedMesh) {
        const matrix = new THREE.Matrix4();
        const count = Math.min(o.count, id === 'atrium' ? 640 : 220);
        for (let i = 0; i < count; i++) {
          o.getMatrixAt(Math.floor(i * o.count / count), matrix);
          emitGeometry(o, o.geometry, o.matrixWorld.clone().multiply(matrix), track, material, name);
        }
      } else emitGeometry(o, o.geometry, o.matrixWorld, track, material, name);
    } else if (o.isPointLight && o.distance > 0 && o.intensity > 2) {
      parts.push(['light', ...xyz(o.getWorldPosition(vector())), o.color.getHex(),
        round(Math.min(3.8, o.intensity / 13)), round(Math.min(o.distance, 20)), track]);
    }
    for (const child of o.children) traverse(child, track, name);
  };
  traverse(scene);

  const triangleColliders = world.colliders.filter(c => c.type === 'triangleMesh');
  const triangleCount = triangleColliders.reduce((sum, c) => sum + c.triangles.length, 0);
  for (const c of world.colliders) {
    if (c.type === 'box') {
      const center = c.min.clone().lerp(c.max, 0.5);
      const size = c.max.clone().sub(c.min);
      const seen = visibleBoxes.get(boundsKey(center.toArray(), size.toArray()));
      const track = c.robloxTrack || 0;
      if (seen) {
        seen[19] = 1;
        if (track) seen[20] = track;
      } else {
        const invisible = c.dynamic || size.x < 0.22 || size.y < 0.12 || size.z < 0.22;
        insert(boxRecord('box', unitMatrix, size, center, [base, 'SmoothPlastic', invisible ? 1 : 0], 1, track), true);
      }
    } else if (c.type === 'triangleMesh') {
      if (world.transit?.boxes.some(box => box.collider === c)) continue;
      const appearance = collisionSkin(c.debugName || '', base);
      const size = c.max.clone().sub(c.min).length();
      const quota = triangleCount <= 2800 ? c.triangles.length :
        Math.min(c.triangles.length, Math.max(Math.ceil(size * 1.75), 12, Math.round(c.triangles.length * 4700 / triangleCount)));
      const faces = c.triangles.map(({ triangle: t }) => [t.a, t.b, t.c]);
      const physical = simplifyTriangles(faces, quota);
      for (const face of physical) parts.push(['tri', ...face.flatMap(xyz), ...appearance, 1, 0]);
    } else if (c.type === 'cylinderShell') {
      convexPanels(parts, c, [base, 'Metal', 0]);
    } else if (c.type === 'sphere' || c.type === 'ellipsoid') {
      const radii = c.radii || vector(c.radius, c.radius, c.radius);
      if (!radii.toArray().every(Number.isFinite)) continue;
      const matrix = c.quaternion ? new THREE.Matrix4().makeRotationFromQuaternion(c.quaternion) : unitMatrix;
      insert(boxRecord('ball', matrix, radii.clone().multiplyScalar(2), c.center,
        [base, 'Slate', 1], 1), true);
    } else throw new Error('Unexpected collision shape ' + c.type);
  }
  for (const ramp of world.ramps) insert(supportRamp(ramp), true);
  if (world.transit) {
    const parent = groups.get(world.transit.group);
    for (const entry of world.transit.boxes) {
      const mesh = entry.mesh;
      mesh.geometry.computeBoundingBox();
      const [center, size] = cartesianBox(mesh.geometry.boundingBox);
      insert(boxRecord('box', mesh.matrixWorld, size, center, [base, 'Metal', 1],
        1, groups.get(mesh) || parent), true);
    }
  }
  return parts;
}

const clean = (value) => JSON.parse(JSON.stringify(value, (key, item) => {
  if (item?.isVector3) return xyz(item);
  if (typeof item === 'number') return Number.isFinite(item) ? round(item) : Math.sign(item) * 100000;
  return item;
}));

export async function exportMap(id) {
  await texturesReady;
  const scene = new THREE.Scene();
  let seed = 0x812fc483;
  const previousRandom = Math.random;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const world = maps.find(map => map.id === id).build(scene);
    scene.updateMatrixWorld(true);
    const { tracks, groups } = trackData(scene, world, id);
    const parts = collectGeometry(scene, world, id, groups);
    const portals = [
      ...(world.portals || []).map(p => ({ ...p, target: p.map })),
      ...Object.entries({
        hall: world.hallPortal,
        multiplayer: world.multiplayerPortal,
        mode: world.modePad,
        atrium: world.hallExitPortal,
        olympus: world.secretMapPortal,
        reef: world.reefFountainMechanism?.portal,
      }).filter(([, p]) => p).map(([target, p]) => ({ ...p, target })),
    ];
    return clean({
      id, parts, tracks, portals, spawns: world.spawns, gravity: world.gravity,
      jump: world.jumpVel, speed: world.playerSpeed, killY: world.killY, playerCount: world.playerCount,
      matchTime: world.matchTime, cometField: world.cometField, meteorShower: world.meteorShower,
      sky: scene.background?.isColor ? scene.background.getHex() : mapColors[id],
      fog: scene.fog?.isFog ? scene.fog.far : 330,
      spawnsFacing: world.spawnYaw, pickups: world.pickups.map(({ kind, pos, weapon, amount, hidden, noRespawn, moving }) =>
        ({ kind, pos, weapon, amount, hidden, noRespawn, track: moving && world.transit ? groups.get(world.transit.group) : undefined })),
      pads: world.jumpPads.map(({ x, y, z, pos, r, vy, vx, vz, vel, playersOnly, disabled, contactMinY, contactMaxY, contactVy }) =>
        ({ x, y, z, pos, r, vy, vx, vz, vel, playersOnly, disabled, contactMinY, contactMaxY, contactVy })),
      hazards: world.lavaZones, killSpheres: world.killSpheres, water: world.waterZones, climb: world.vineZones,
      cactus: world.cactusHazards, rideBoundary: world.rideBoundary, mounted: world.mounted, gallop: world.horseGallopSpeed,
      jetpack: world.jetpackEnabled || world.jetpack, grapple: world.grappleEnabled, grappleFoliage: world.grappleFoliageTargets,
      gravityRegions: world.gravityAt ? {
        outside: world.gravityAt(vector(-1000, 0, -1000)),
        // Quantize the source's gravity field; these grid boxes are small
        // enough to keep the transition at the height of an air curtain.
        inside: gravityRegions(world),
      } : undefined,
      waypoints: world.waypoints.map(point => point.pos), links: world.manualLinks,
      podium: world.podiumSpot, available: world.availableWeapons,
      targets: world.scoreTargets.filter(target => target.kind === 'score-poster').map(({ pos, normal, halfWidth, halfHeight, points, cooldownDuration }) =>
        ({ pos, normal, halfWidth, halfHeight, points, cooldownDuration })),
    });
  } finally {
    Math.random = previousRandom;
    scene.clear();
  }
}

function gravityRegions(world) {
  const regions = [];
  const step = 2;
  for (let y = -22; y <= 38; y += step) for (let z = -64; z < 64; z += step) {
    let start = null;
    for (let x = -72; x <= 82; x += step) {
      if (x < 82 && world.gravityAt(vector(x + 1, y + 1, z + 1)) === world.gravity) {
        start ??= x;
      } else if (start !== null) {
        regions.push([start, y, z, x]);
        start = null;
      }
    }
  }
  return regions;
}
