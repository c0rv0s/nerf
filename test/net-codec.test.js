import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PoseHistory,
  withRewoundPoses,
  MAX_LAG_COMP_SECONDS,
} from '../src/network-sync.js';
import {
  packInput,
  unpackInput,
  SnapshotDeltaEncoder,
  SnapshotDeltaDecoder,
} from '../src/net-codec.js';

test('PoseHistory interpolates smoothly and clamps rewind to MAX_LAG_COMP_SECONDS', () => {
  const history = new PoseHistory(32);
  for (let i = 0; i <= 10; i++) {
    history.record(i * 0.05, { x: i * 2, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, true, '0:0');
  }
  const mid = history.sampleAt(0.325);
  assert.ok(Math.abs(mid.pos.x - 13) < 1e-6);
  const clamped = history.sampleAt(0.0, MAX_LAG_COMP_SECONDS);
  assert.ok(Math.abs(clamped.time - (0.5 - MAX_LAG_COMP_SECONDS)) < 1e-6);
  assert.ok(Math.abs(clamped.pos.x - 10) < 1e-6);
});

test('PoseHistory does not interpolate across portal/respawn epoch boundaries', () => {
  const history = new PoseHistory(16);
  history.record(1.0, { x: 28, y: 0.1, z: 46 }, { x: 0, y: 1, z: 0 }, true, '0:0');
  history.record(1.05, { x: -28, y: 0.1, z: -44.5 }, { x: 0, y: 1, z: 0 }, true, '0:1');
  const nearA = history.sampleAt(1.01);
  assert.equal(nearA.pos.x, 28);
  const nearB = history.sampleAt(1.04);
  assert.equal(nearB.pos.x, -28);
});

test('withRewoundPoses rewinds targets during callback and always restores present poses', () => {
  const shooter = { id: 's', alive: true, pos: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, poseHistory: new PoseHistory() };
  const target = { id: 't', alive: true, pos: { x: 10, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, poseHistory: new PoseHistory() };
  target.poseHistory.record(1.0, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, true, '0:0');
  target.poseHistory.record(1.1, { x: 10, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, true, '0:0');

  let observedX = null;
  withRewoundPoses([shooter, target], shooter, 1.05, () => {
    observedX = target.pos.x;
  });
  assert.ok(Math.abs(observedX - 5) < 1e-6);
  assert.equal(target.pos.x, 10);

  assert.throws(() => {
    withRewoundPoses([shooter, target], shooter, 1.05, () => {
      throw new Error('boom');
    });
  }, /boom/);
  assert.equal(target.pos.x, 10);
});

test('packInput / unpackInput round-trips compact input with shots and shrinks wire size', () => {
  const raw = {
    type: 'input',
    authorityEpoch: 2,
    seq: 42,
    yaw: 1.23456789,
    pitch: -0.45678912,
    up: { x: 0, y: 1, z: 0 },
    aim: { x: 0.70710678, y: 0, z: -0.70710678 },
    firing: true,
    warmupRemaining: 0,
    motionEpoch: 0,
    life: 1,
    weapon: 'hyper',
    grounded: false,
    jetpackActive: false,
    grappleAnchor: null,
    sampledAt: 1700000000123,
    pos: { x: 12.345678, y: 0.1000001, z: -45.678912 },
    vel: { x: 8.123456, y: 0, z: -3.456789 },
    alive: true,
    shots: [{
      seq: 7,
      weapon: 'hyper',
      life: 1,
      sampledAt: 1700000000120,
      pos: { x: 12.34, y: 0.1, z: -45.68 },
      interpDelay: 0.062,
      aim: { x: 0.707, y: 0, z: -0.707 },
      up: { x: 0, y: 1, z: 0 },
    }],
  };
  const packed = packInput(raw);
  assert.ok(JSON.stringify(packed).length < JSON.stringify(raw).length);
  const unpacked = unpackInput(packed);
  assert.equal(unpacked.type, 'input');
  assert.equal(unpacked.seq, 42);
  assert.equal(unpacked.weapon, 'hyper');
  assert.equal(unpacked.grounded, false);
  assert.equal(unpackInput(packInput({ ...raw, grounded:true })).grounded, true);
  assert.equal(unpackInput(packInput({ ...raw, grounded:true, grinding:true })).grinding, true);
  assert.equal(unpackInput(packInput({ ...raw, grounded:undefined })).grounded, undefined);
  assert.equal(unpacked.firing, true);
  assert.ok(Math.abs(unpacked.pos.x - 12.35) < 0.011);
  assert.equal(unpacked.shots.length, 1);
  assert.equal(unpacked.shots[0].seq, 7);
  assert.equal(unpacked.shots[0].interpDelay, 0.062);
  assert.deepEqual(unpacked.shots[0].pos, { x: 12.34, y: 0.1, z: -45.68 });
});

test('SnapshotDeltaEncoder / SnapshotDeltaDecoder handles keyframes, deltas, and UDP packet loss', () => {
  const enc = new SnapshotDeltaEncoder(10);
  const dec = new SnapshotDeltaDecoder();
  const baseSnap = {
    authorityEpoch: 1,
    seq: 1,
    sampledAt: 1000,
    shotProtocol: 1,
    phase: 'playing',
    phaseEndsAt: 99999,
    mapId: 'arena',
    mode: 'ffa',
    worldTime: 1.5,
    scores: { blue: 0, red: 0 },
    players: [
      {
        id: 'slot-0', name: 'Host', human: true, team: 'slot-0', color: '#5cb3ff',
        pos: { x: 0, y: 0.1, z: 0 }, vel: { x: 0, y: 0, z: 0 },
        yaw: 0, pitch: 0, up: { x: 0, y: 1, z: 0 }, aim: { x: 0, y: 0, z: -1 },
        hp: 100, shield: 0, alive: true, score: 0, kills: 0, deaths: 0, shotAck: 0,
        motionEpoch: 0, awards: {}, respawn: 0, weapon: 'blaster', weapons: ['blaster'],
        ammo: {}, damageMult: 1, powerup: null, warmup: -1, jetpack: false,
        jetpackActive: false, grapple: false, dualBlaster: false, grappleAnchor: null,
      },
      {
        id: 'slot-1', name: 'Guest', human: true, team: 'slot-1', color: '#ff5c5c',
        pos: { x: 10, y: 0.1, z: 10 }, vel: { x: 5, y: 0, z: 0 },
        yaw: 0.5, pitch: 0, up: { x: 0, y: 1, z: 0 }, aim: { x: 1, y: 0, z: 0 },
        hp: 100, shield: 0, alive: true, score: 0, kills: 0, deaths: 0, shotAck: 0,
        motionEpoch: 0, awards: {}, respawn: 0, weapon: 'blaster', weapons: ['blaster'],
        ammo: {}, damageMult: 1, powerup: null, warmup: -1, jetpack: false,
        jetpackActive: false, grapple: false, dualBlaster: false, grappleAnchor: null,
      },
    ],
    events: [],
    drops: [],
    pickups: [{ id: 'map-0', timer: 0 }],
    targetCooldowns: [],
  };

  baseSnap.players[1].grounded = true;
  baseSnap.players[1].grinding = true;
  baseSnap.players[1].diveTime = 25.7;
  baseSnap.tideSeed = 0;
  const kf = enc.encode(baseSnap);
  assert.equal(kf.t, 'sk');
  const decodedKf = dec.decode(kf);
  assert.equal(decodedKf.players.length, 2);
  assert.equal(decodedKf.players[1].pos.x, 10);
  assert.equal(decodedKf.players[1].grounded, true);
  assert.equal(decodedKf.players[1].grinding, true);
  assert.equal(decodedKf.players[1].diveTime, 25.7);
  assert.equal(decodedKf.tideSeed, 0);

  // Delta frame 2 (simulate packet loss by NOT decoding it!)
  const snap2 = {
    ...baseSnap,
    seq: 2,
    sampledAt: 1025,
    worldTime: 1.525,
    players: [
      baseSnap.players[0],
      { ...baseSnap.players[1], pos: { x: 10.5, y: 0.1, z: 10 } },
    ],
  };
  const d2 = enc.encode(snap2);
  assert.equal(d2.t, 'sd');
  assert.ok(JSON.stringify(d2).length < JSON.stringify(kf).length);

  // Delta frame 3 still decodes cleanly even though frame 2 was dropped!
  const snap3 = {
    ...baseSnap,
    seq: 3,
    sampledAt: 1050,
    worldTime: 1.55,
    players: [
      baseSnap.players[0],
      { ...baseSnap.players[1], pos: { x: 11.0, y: 0.1, z: 10 }, hp: 88, grounded:false, grinding:false, diveTime:0 },
    ],
  };
  const d3 = enc.encode(snap3);
  const decoded3 = dec.decode(d3);
  assert.equal(decoded3.players[1].grounded, false);
  assert.equal(decoded3.players[1].grinding, false);
  assert.equal(decoded3.players[1].diveTime, 0);
  assert.equal(decoded3.tideSeed, 0);
  assert.equal(decoded3.seq, 3);
  assert.equal(decoded3.players[1].pos.x, 11);
  assert.equal(decoded3.players[1].hp, 88);
  assert.equal(decoded3.players[0].name, 'Host');
});

test('a changing inventory, awards and jackpot cannot mutate the keyframe', () => {
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const player = { id: 'a', awards: {}, ammo: {}, weapons: ['blaster'] };
  const snap = { authorityEpoch: 1, mapId: 'pinball', seq: 1, players: [player], jackpot: [0, 'a', 0, 0] };
  const first = decoder.decode(encoder.encode(snap));
  player.awards.bankShot = 1;
  player.weapons.push('sidewinder');
  player.ammo.sidewinder = 4;
  snap.jackpot[2] = 35;
  const second = decoder.decode(encoder.encode({ ...snap, seq: 2 }));
  assert.deepEqual(first.players[0].ammo, {});
  assert.deepEqual(first.players[0].weapons, ['blaster']);
  assert.deepEqual(first.jackpot, [0, 'a', 0, 0]);
  assert.equal(second.players[0].awards.bankShot, 1);
  assert.deepEqual(second.players[0].weapons, player.weapons);
  assert.equal(second.players[0].ammo.sidewinder, 4);
  assert.deepEqual(second.jackpot, snap.jackpot);
});
