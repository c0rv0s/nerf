// Pure multiplayer session helpers shared by client, host, and tests.
// Kept strictly free of Three.js and DOM globals so every function can be
// verified and fuzzed directly in Node.

import { boundedVRMuzzle } from './vr-input.js';

export function dropSnapshotId(drop) {
  if (drop.id) return String(drop.id);
  const p = drop.pos || {};
  return `${drop.kind}:${drop.weapon || ''}:${drop.amount || 0}:${Math.round((p.x || 0) * 10)}:${Math.round((p.y || 0) * 10)}:${Math.round((p.z || 0) * 10)}`;
}

export function serializeDrops(pickups) {
  if (!pickups?.items) return [];
  return pickups.items
    .filter(item => item.temporary && item.active && item.def?.pos)
    .map(item => ({
      id: item.def.id || dropSnapshotId(item.def),
      kind: item.def.kind,
      weapon: item.def.weapon,
      amount: item.def.amount || 0,
      timeLeft: item.def.timeLeft,
      pos: { x: item.def.pos.x, y: item.def.pos.y, z: item.def.pos.z },
      up: item.def.up ? { x: item.def.up.x, y: item.def.up.y, z: item.def.up.z } : { x: 0, y: 1, z: 0 },
    }));
}

export function serializeScoreTargetCooldowns(world) {
  return (world?.scoreTargets || [])
    .filter(target => target.cooldown > 0)
    .map(target => ({ id: target.id, cooldown: target.cooldown }));
}

export function applyScoreTargetCooldowns(world, states) {
  if (!Array.isArray(states)) return;
  const cooldownById = new Map(states.map(state => [state.id, state.cooldown]));
  for (const target of world?.scoreTargets || []) {
    target.setCooldown?.(cooldownById.get(target.id) || 0);
  }
}

export function characterNetworkId(ch, localSlotId = null) {
  if (!ch) return null;
  if (ch.id) return ch.id;
  if (ch.isPlayer) return localSlotId;
  return ch.team || ch.name || null;
}

const ENVIRONMENTAL_ELIMINATION_VERBS = Object.freeze({
  void: 'SWALLOWED',
  shark: 'DEVOURED',
  gator: 'DEVOURED',
  water: 'DROWNED',
  lava: 'MELTED',
  storm: 'ELECTROCUTED',
  meteor: 'CRUSHED',
  comet: 'OBLITERATED',
  solar: 'INCINERATED',
  'toad-poison': 'POISONED',
});

export function environmentalEliminationText(sourceId, sourceName = 'The Environment') {
  const verb = ENVIRONMENTAL_ELIMINATION_VERBS[sourceId];
  return verb ? `${String(sourceName).toUpperCase()} ${verb} YOU` : null;
}

export function resolveShotBasePos(chPos, shotPos, maxOffset = 6) {
  if (!chPos) return { x: 0, y: 0, z: 0 };
  if (shotPos && Number.isFinite(shotPos.x) && Number.isFinite(shotPos.y) && Number.isFinite(shotPos.z)) {
    const dx = shotPos.x - chPos.x;
    const dy = shotPos.y - chPos.y;
    const dz = shotPos.z - chPos.z;
    if (dx * dx + dy * dy + dz * dz <= maxOffset * maxOffset) {
      return { x: shotPos.x, y: shotPos.y, z: shotPos.z };
    }
  }
  return { x: chPos.x, y: chPos.y, z: chPos.z };
}

export function computeAverageInterpDelay(remoteSlots, fallback = 0.055) {
  if (!remoteSlots?.size) return fallback;
  let sum = 0;
  let count = 0;
  for (const r of remoteSlots.values()) {
    if (Number.isFinite(r?.timeline?.delay)) {
      sum += r.timeline.delay;
      count++;
    }
  }
  return count > 0 ? sum / count : fallback;
}

export function sanitizeP2PInput(input, nowMs) {
  if (!input || typeof input !== 'object' || !input.pos) return null;
  const f = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, f(v, 0)));
  const pos = {
    x: clamp(input.pos.x, -500, 500),
    y: clamp(input.pos.y, -200, 260),
    z: clamp(input.pos.z, -500, 500),
  };
  const vel = input.vel
    ? { x: clamp(input.vel.x, -120, 120), y: clamp(input.vel.y, -160, 160), z: clamp(input.vel.z, -120, 120) }
    : { x: 0, y: 0, z: 0 };
  const unit = (v, fb) => {
    if (!v || typeof v !== 'object') return fb;
    const x = clamp(v.x, -1, 1);
    const y = clamp(v.y, -1, 1);
    const z = clamp(v.z, -1, 1);
    const l = Math.hypot(x, y, z);
    return l > 1e-6 ? { x: x / l, y: y / l, z: z / l } : fb;
  };
  const now = f(nowMs, 0);
  const out = {
    authorityEpoch: Math.floor(f(input.authorityEpoch, -1)),
    seq: Math.floor(f(input.seq, -1)),
    life: Math.max(0, Math.min(999, Math.floor(f(input.life, 0)))),
    motionEpoch: Math.max(-1000000, Math.min(1000000, Math.trunc(f(input.motionEpoch, 0)))),
    yaw: f(input.yaw, 0),
    pitch: clamp(input.pitch, -1.55, 1.55),
    up: unit(input.up, { x: 0, y: 1, z: 0 }),
    aim: unit(input.aim, { x: 0, y: 0, z: -1 }),
    firing: !!input.firing,
    warmupRemaining: clamp(input.warmupRemaining, 0, 5),
    weapon: String(input.weapon || 'blaster').slice(0, 24),
    jetpackActive: input.jetpackActive === true,
    grounded: typeof input.grounded === 'boolean' ? input.grounded : undefined,
    grinding: input.grounded === true && input.grinding === true,
    sampledAt: Math.max(now - 2000, Math.min(now + 100, f(input.sampledAt, now))),
    pos,
    vel,
    grappleAnchor: input.grappleAnchor
      ? { x: clamp(input.grappleAnchor.x, -500, 500), y: clamp(input.grappleAnchor.y, -200, 260), z: clamp(input.grappleAnchor.z, -500, 500) }
      : null,
    alive: input.alive !== false,
  };
  if (Array.isArray(input.shots)) {
    out.shots = input.shots.slice(0, 32).filter(s => Number.isSafeInteger(s?.seq) && s.seq > 0).map(s => {
      const sp = s.pos && Number.isFinite(s.pos.x) && Number.isFinite(s.pos.y) && Number.isFinite(s.pos.z)
        ? { x: clamp(s.pos.x, -500, 500), y: clamp(s.pos.y, -200, 260), z: clamp(s.pos.z, -500, 500) }
        : null;
      const shotPos = sp && Math.hypot(sp.x - pos.x, sp.y - pos.y, sp.z - pos.z) <= 12 ? sp : null;
      return {
        seq: s.seq,
        weapon: String(s.weapon || 'blaster').slice(0, 24),
        life: Math.max(0, Math.min(999, Math.floor(f(s.life, 0)))),
        sampledAt: Math.max(now - 10000, Math.min(now + 100, f(s.sampledAt, now))),
        interpDelay: clamp(s.interpDelay, 0, 0.22),
        ...(shotPos ? { pos: shotPos } : {}),
        aim: unit(s.aim, { x: 0, y: 0, z: -1 }),
        up: unit(s.up, { x: 0, y: 1, z: 0 }),
        ...(boundedVRMuzzle(s.vrMuzzle) ? { vrMuzzle: boundedVRMuzzle(s.vrMuzzle) } : {}),
        ...(s.handSide === -1 || s.handSide === 1 ? { handSide: s.handSide } : {}),
      };
    });
  }
  return out;
}
