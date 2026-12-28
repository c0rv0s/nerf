import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SANCTUM_PORTALS, LOBBY_MAPS, mapMatchTime, mapPlayerLimit,
  WEAPON_ID_LIST,
  WEAPON_IDS,
  WORLD_EVENT_IDS,
} from '../src/map-rules.js';
import {
  resolveShotBasePos,
  computeAverageInterpDelay,
  dropSnapshotId,
  characterNetworkId,
  environmentalEliminationText,
} from '../src/multiplayer-session.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

test('contract: WEAPON_IDS in map-rules.js matches WEAPONS keys in src/weapons.js', () => {
  const weaponsSrc = readFileSync(join(ROOT, 'src/weapons.js'), 'utf8');
  const blockMatch = /export const WEAPONS\s*=\s*\{([\s\S]*?)\n\};/.exec(weaponsSrc);
  assert.ok(blockMatch, 'Could not locate export const WEAPONS in src/weapons.js');
  const clientWeaponIds = [...blockMatch[1].matchAll(/^\s{2}([a-z]+)\s*:\s*\{/gm)].map(m => m[1]);
  assert.ok(clientWeaponIds.length >= 10);
  assert.deepEqual([...clientWeaponIds].sort(), [...WEAPON_ID_LIST].sort());
  for (const id of clientWeaponIds) assert.ok(WEAPON_IDS.has(id));
});

test('contract: server/index.js MAPS stays in lockstep with src/maps.js MAPS', () => {
  const serverSrc = readFileSync(join(ROOT, 'server/index.js'), 'utf8');
  const mapsSrc = readFileSync(join(ROOT, 'src/maps.js'), 'utf8');

  assert.match(serverSrc, /LOBBY_MAPS as MAPS/);
  const serverIds = LOBBY_MAPS.map(map => map.id);
  assert.equal(serverIds.length, new Set(serverIds).size);
  assert.equal(mapMatchTime('olympus'), 600);
  assert.equal(mapMatchTime('arena'), 300);
  assert.equal(mapPlayerLimit('olympus'), 8);
  assert.equal(mapPlayerLimit('olympus', 16), 16);
  assert.equal(mapPlayerLimit('bloom', 16), 4);
  for (const map of LOBBY_MAPS) {
    assert.ok(map.spawns.length >= 8);
    for (const [x, y, z] of map.spawns) {
      assert.ok(Math.abs(x) <= (map.bounds.x ?? map.bounds) && Math.abs(z) <= (map.bounds.z ?? map.bounds), map.id);
      assert.ok(y > -200 && y < 260);
    }
  }

  const clientBlock = /export const MAPS\s*=\s*\[([\s\S]*?)\n\];/.exec(mapsSrc);
  assert.ok(clientBlock, 'Could not locate export const MAPS in src/maps.js');
  const clientIds = [...clientBlock[1].matchAll(/id:\s*'([a-z]+)'/g)].map(m => m[1]);

  assert.ok(serverIds.length >= 10);
  assert.deepEqual([...serverIds].sort(), [...clientIds].sort());
});

test('contract: SANCTUM_PORTALS sit within Sanctum bounds and server shares map-rules.js', () => {
  assert.equal(SANCTUM_PORTALS.length, 2);
  for (const portal of SANCTUM_PORTALS) {
    assert.ok(Math.abs(portal.x) < 64 && Math.abs(portal.triggerZ) < 64);
    assert.ok(Math.abs(portal.outX) < 64 && Math.abs(portal.outZ) < 64);
  }
  const serverSrc = readFileSync(join(ROOT, 'server/index.js'), 'utf8');
  assert.match(serverSrc, /SANCTUM_PORTALS/);
  assert.match(serverSrc, /WEAPON_IDS/);
  assert.ok(WORLD_EVENT_IDS.has('lava') && WORLD_EVENT_IDS.has('void'));
});

test('contract: multiplayer-session pure helpers enforce shot-origin bounds and ids', () => {
  const near = resolveShotBasePos({ x: 10, y: 0, z: 10 }, { x: 12, y: 0, z: 10 }, 6);
  assert.deepEqual(near, { x: 12, y: 0, z: 10 });

  const spoofed = resolveShotBasePos({ x: 10, y: 0, z: 10 }, { x: 50, y: 0, z: 10 }, 6);
  assert.deepEqual(spoofed, { x: 10, y: 0, z: 10 });

  const slots = new Map([
    ['a', { timeline: { delay: 0.06 } }],
    ['b', { timeline: { delay: 0.10 } }],
  ]);
  assert.ok(Math.abs(computeAverageInterpDelay(slots) - 0.08) < 1e-9);
  assert.equal(computeAverageInterpDelay(new Map(), 0.055), 0.055);

  assert.equal(dropSnapshotId({ kind: 'points', amount: 250, pos: { x: 1, y: 2, z: 3 } }), 'points::250:10:20:30');
  assert.equal(characterNetworkId({ isPlayer: true }, 'slot-2'), 'slot-2');
  assert.equal(environmentalEliminationText('shark', 'Great White'), 'GREAT WHITE DEVOURED YOU');
  assert.equal(environmentalEliminationText('unknown', 'X'), null);
});
