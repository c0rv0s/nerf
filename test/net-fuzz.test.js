import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PoseHistory,
  RemoteTimeline,
  withRewoundPoses,
  MAX_LAG_COMP_SECONDS,
  REMOTE_INTERP_BASE_DELAY_SECONDS,
  REMOTE_INTERP_MAX_DELAY_SECONDS,
} from '../src/network-sync.js';
import {
  packInput,
  unpackInput,
  SnapshotDeltaEncoder,
  SnapshotDeltaDecoder,
} from '../src/net-codec.js';
import { sanitizeP2PInput } from '../src/multiplayer-session.js';
import { WEAPON_ID_LIST } from '../src/map-rules.js';

// Deterministic Mulberry32 PRNG so any fuzz failure is 100% reproducible.
function makeRng(seed = 0x5f3759df) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const finiteVec = (v) =>
  v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

test('fuzz: SnapshotDeltaEncoder/Decoder survives 400 random frames with UDP drops & reordering', () => {
  const rng = makeRng(1337);
  const enc = new SnapshotDeltaEncoder(12);
  const dec = new SnapshotDeltaDecoder();

  const makePlayer = (id, t) => ({
    id,
    name: `P_${id}`,
    human: id === 'slot-0' || id === 'slot-1',
    team: id,
    color: '#5cb3ff',
    pos: { x: (rng() - 0.5) * 200, y: (rng() - 0.5) * 40, z: (rng() - 0.5) * 200 },
    vel: { x: (rng() - 0.5) * 40, y: (rng() - 0.5) * 20, z: (rng() - 0.5) * 40 },
    yaw: (rng() - 0.5) * Math.PI * 2,
    pitch: (rng() - 0.5) * 2.8,
    up: { x: 0, y: 1, z: 0 },
    aim: { x: Math.cos(t), y: 0, z: Math.sin(t) },
    hp: Math.floor(rng() * 101),
    shield: Math.floor(rng() * 76),
    alive: rng() > 0.15,
    score: Math.floor(rng() * 5000),
    kills: Math.floor(rng() * 20),
    deaths: Math.floor(rng() * 20),
    shotAck: Math.floor(t * 2),
    motionEpoch: Math.floor(rng() * 3),
    awards: rng() > 0.8 ? { streak: 1 } : {},
    respawn: rng() > 0.85 ? rng() * 3 : 0,
    weapon: WEAPON_ID_LIST[Math.floor(rng() * WEAPON_ID_LIST.length)],
    weapons: ['blaster', 'scatter'],
    ammo: { scatter: Math.floor(rng() * 12) },
    damageMult: rng() > 0.9 ? 2 : 1,
    powerup: rng() > 0.9 ? { kind: 'silver', timeLeft: 12.5 } : null,
    warmup: rng() > 0.9 ? rng() : -1,
    jetpack: rng() > 0.7,
    jetpackActive: rng() > 0.8,
    grapple: rng() > 0.7,
    dualBlaster: rng() > 0.8,
    grappleAnchor: rng() > 0.85 ? { x: 10, y: 20, z: -5 } : null,
  });

  let decodedCount = 0;
  let lastKeyframeDelivered = false;
  for (let seq = 1; seq <= 400; seq++) {
    const snap = {
      authorityEpoch: seq < 200 ? 1 : 2,
      seq,
      sampledAt: 10000 + seq * 25,
      shotProtocol: 1,
      phase: 'playing',
      phaseEndsAt: 999999,
      mapId: 'arena',
      mode: 'ffa',
      worldTime: seq * 0.025,
      scores: { blue: seq, red: Math.floor(seq / 2) },
      players: [makePlayer('slot-0', seq), makePlayer('slot-1', seq), makePlayer('bot-0', seq)],
      events: rng() > 0.7 ? [{ type: 'shot', shooterId: 'slot-0', from: { x: 0, y: 1, z: 0 }, to: { x: 10, y: 1, z: 0 } }] : [],
      drops: [],
      pickups: [{ id: 'map-0', timer: rng() > 0.5 ? 10 : 0 }],
      targetCooldowns: [],
    };
    const encoded = enc.encode(snap);
    const wire = JSON.parse(JSON.stringify(encoded));

    // Simulate reliable keyframe delivery + 40% unreliable UDP delta loss.
    const isKeyframe = wire.t === 'sk';
    if (!isKeyframe && rng() < 0.4) continue;
    if (isKeyframe) lastKeyframeDelivered = true;

    const decoded = dec.decode(wire);
    if (lastKeyframeDelivered) {
      assert.ok(decoded, `expected frame ${seq} to decode after keyframe`);
      assert.equal(decoded.seq, seq);
      assert.equal(decoded.players.length, 3);
      for (const p of decoded.players) {
        assert.ok(finiteVec(p.pos), 'pos must stay finite');
        assert.ok(finiteVec(p.vel), 'vel must stay finite');
        assert.ok(Number.isFinite(p.hp) && Number.isFinite(p.yaw) && Number.isFinite(p.pitch));
      }
      decodedCount++;
    }
  }
  assert.ok(decodedCount > 150);
});

test('fuzz: sanitizeP2PInput and packInput/unpackInput safely bound 500 adversarial payloads', () => {
  const rng = makeRng(424242);
  const nastyValues = [NaN, Infinity, -Infinity, null, undefined, '', 'evil', {}, [], -1e9, 1e9, 0, -0, 42.123456];
  const pick = () => nastyValues[Math.floor(rng() * nastyValues.length)];

  for (let i = 0; i < 500; i++) {
    const raw = {
      type: 'input',
      authorityEpoch: pick(),
      seq: i + 1,
      yaw: pick(),
      pitch: pick(),
      up: rng() > 0.2 ? { x: pick(), y: pick(), z: pick() } : pick(),
      aim: rng() > 0.2 ? { x: pick(), y: pick(), z: pick() } : pick(),
      firing: rng() > 0.5,
      warmupRemaining: pick(),
      motionEpoch: pick(),
      life: pick(),
      weapon: rng() > 0.2 ? 'hyper' : 'x'.repeat(200),
      jetpackActive: rng() > 0.5,
      grappleAnchor: rng() > 0.5 ? { x: pick(), y: pick(), z: pick() } : null,
      sampledAt: pick(),
      pos: rng() > 0.1 ? { x: pick(), y: pick(), z: pick() } : null,
      vel: rng() > 0.2 ? { x: pick(), y: pick(), z: pick() } : null,
      alive: rng() > 0.2,
      shots: rng() > 0.3
        ? Array.from({ length: Math.floor(rng() * 50) }, (_, idx) => ({
            seq: idx + 1,
            weapon: 'blaster',
            life: pick(),
            sampledAt: pick(),
            interpDelay: pick(),
            pos: { x: pick(), y: pick(), z: pick() },
            aim: { x: pick(), y: pick(), z: pick() },
            up: { x: pick(), y: pick(), z: pick() },
            vrMuzzle: { x: pick(), y: pick(), z: pick() },
            handSide: rng() > 0.5 ? -1 : 99,
          }))
        : undefined,
    };

    const packed = packInput(raw);
    const unpacked = unpackInput(packed);
    const clean = sanitizeP2PInput(unpacked, 50000);
    if (!raw.pos) {
      // packInput encodes null pos as null -> unpackInput defaults to {0,0,0}, still valid and bounded.
      assert.ok(clean);
    }
    assert.ok(finiteVec(clean.pos));
    assert.ok(Math.abs(clean.pos.x) <= 500 && Math.abs(clean.pos.z) <= 500);
    assert.ok(clean.pos.y >= -200 && clean.pos.y <= 260);
    assert.ok(finiteVec(clean.vel));
    assert.ok(Math.abs(clean.vel.x) <= 120 && Math.abs(clean.vel.y) <= 160 && Math.abs(clean.vel.z) <= 120);
    assert.ok(clean.pitch >= -1.55 && clean.pitch <= 1.55);
    assert.ok(Math.abs(Math.hypot(clean.aim.x, clean.aim.y, clean.aim.z) - 1) < 1e-4);
    assert.ok(Math.abs(Math.hypot(clean.up.x, clean.up.y, clean.up.z) - 1) < 1e-4);
    if (clean.shots) {
      assert.ok(clean.shots.length <= 32);
      for (const s of clean.shots) {
        assert.ok(s.interpDelay >= 0 && s.interpDelay <= 0.22);
        if (s.pos) {
          const dist = Math.hypot(s.pos.x - clean.pos.x, s.pos.y - clean.pos.y, s.pos.z - clean.pos.z);
          assert.ok(dist <= 12 + 1e-6);
        }
      }
    }
  }
});

test('fuzz: PoseHistory & RemoteTimeline preserve finiteness, rewind bounds, and epoch snaps', () => {
  const rng = makeRng(9001);
  const history = new PoseHistory(64);
  const timeline = new RemoteTimeline(REMOTE_INTERP_BASE_DELAY_SECONDS, REMOTE_INTERP_MAX_DELAY_SECONDS);

  let t = 0;
  let x = 0;
  let epoch = 0;
  for (let i = 0; i < 300; i++) {
    t += 0.015 + rng() * 0.03;
    if (rng() < 0.05) {
      epoch++;
      x = (rng() - 0.5) * 100;
    } else {
      x += (rng() - 0.5) * 2;
    }
    const pos = { x, y: 0.1, z: 0 };
    const up = { x: 0, y: 1, z: 0 };
    history.record(t, pos, up, true, `0:${epoch}`);
    timeline.push({
      time: t,
      received: t + 0.02 + rng() * 0.04,
      pos,
      yaw: (rng() - 0.5) * Math.PI * 2,
      aim: { x: 0, y: 0, z: -1 },
      up,
      alive: true,
      epoch: `0:${epoch}`,
    });

    const queryT = t - rng() * 0.6;
    const rewound = history.sampleAt(queryT, MAX_LAG_COMP_SECONDS);
    assert.ok(rewound && finiteVec(rewound.pos));
    assert.ok(t - rewound.time <= MAX_LAG_COMP_SECONDS + 1e-6);

    const rendered = timeline.sample(t + 0.05);
    assert.ok(rendered && finiteVec(rendered.pos) && Number.isFinite(rendered.yaw));
    assert.ok(timeline.delay >= REMOTE_INTERP_BASE_DELAY_SECONDS - 1e-9);
    assert.ok(timeline.delay <= REMOTE_INTERP_MAX_DELAY_SECONDS + 1e-9);
  }

  // Verify withRewoundPoses always restores exact present state
  const shooter = { alive: true, pos: { x: 1, y: 2, z: 3 }, up: { x: 0, y: 1, z: 0 }, poseHistory: new PoseHistory() };
  const target = { alive: true, pos: { x: 99, y: 0.1, z: -5 }, up: { x: 0, y: 1, z: 0 }, poseHistory: history };
  withRewoundPoses([shooter, target], shooter, t - 0.1, () => {
    assert.ok(finiteVec(target.pos));
  });
  assert.deepEqual(target.pos, { x: 99, y: 0.1, z: -5 });
});
