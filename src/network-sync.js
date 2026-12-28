export const REMOTE_EXTRAPOLATION_LIMIT_SECONDS = 0.18;
export const MAX_COALESCED_SNAPSHOT_EVENTS = 96;
export const MAX_LAG_COMP_SECONDS = 0.25;
export const MAX_PROJECTILE_ADVANCE_SECONDS = 0.16;
export const REMOTE_INTERP_BASE_DELAY_SECONDS = 0.055;
export const REMOTE_INTERP_MAX_DELAY_SECONDS = 0.18;
const DURABLE_WORLD_EVENT_TYPES = new Set([
  "meteor",
  "comet-spawn",
  "comet-impact",
]);

// Ordered feedback and unordered motion can arrive over different transports.
// Never roll motion back, but let an overtaken elimination play exactly once.
export class SnapshotOrder {
  constructor() {
    this.seen = new Float64Array(96);
    this.reset();
  }

  reset() {
    this.latest = -1;
    this.seen.fill(-1);
  }

  accept(seq, events, state = true) {
    if (!Number.isSafeInteger(seq) || seq < 0 || seq <= this.latest - this.seen.length) return null;
    const fresh = state && seq > this.latest;
    if (fresh) this.latest = seq;
    const slot = seq % this.seen.length;
    let feedback = [];
    if (events?.length && this.seen[slot] !== seq) {
      feedback = fresh ? events : events.filter(e => e?.type !== 'shot');
      this.seen[slot] = seq;
    }
    return fresh || feedback.length ? { fresh, feedback } : null;
  }
}

export function advanceNetworkTimer(timer, dt, hz) {
  const interval = 1 / hz;
  const remaining = (Number.isFinite(timer) ? timer : 0) - Math.max(0, dt || 0);
  if (remaining > 0) return { due: false, timer: remaining };
  // Preserve the fractional-frame overshoot so a nominal 20/30 Hz cadence
  // does not alias down to 15/22.5 Hz. Never schedule a catch-up burst.
  return { due: true, timer: Math.max(0, remaining + interval) };
}

export function boundedSnapshotLead(ageSeconds, elapsedSeconds, alive = true) {
  if (!alive) return 0;
  return Math.min(
    REMOTE_EXTRAPOLATION_LIMIT_SECONDS,
    Math.max(0, Number(ageSeconds) || 0) +
      Math.max(0, Number(elapsedSeconds) || 0),
  );
}

export function extrapolatedPosition(position, velocity, leadSeconds) {
  return {
    x: (Number(position?.x) || 0) + (Number(velocity?.x) || 0) * leadSeconds,
    y: (Number(position?.y) || 0) + (Number(velocity?.y) || 0) * leadSeconds,
    z: (Number(position?.z) || 0) + (Number(velocity?.z) || 0) * leadSeconds,
  };
}

export function coalesceSnapshotEvents(
  previous = [],
  incoming = [],
  limit = MAX_COALESCED_SNAPSHOT_EVENTS,
) {
  const max = Math.max(0, Math.floor(Number(limit) || 0));
  if (!max) return [];
  const events = [...previous, ...incoming];
  let excess = events.length - max;
  if (excess <= 0) return events;

  // Tracers are cosmetic and by far the most frequent transient. Shed their
  // oldest entries first so kill, award, damage, and world-event feedback can
  // survive a short client stall. If critical events alone exceed the bound,
  // keep the newest ones while preserving their chronological order.
  let retained = events;
  for (const canDrop of [
    (event) => event?.type === "shot",
    (event) => !DURABLE_WORLD_EVENT_TYPES.has(event?.type),
    () => true,
  ]) {
    if (excess <= 0) break;
    const next = [];
    for (const event of retained) {
      if (excess > 0 && canDrop(event)) {
        excess--;
        continue;
      }
      next.push(event);
    }
    retained = next;
  }
  return retained;
}

export function advanceNetworkClock(currentTime, targetTime, dt) {
  const current = Math.max(0, Number(currentTime) || 0);
  const step = Math.max(0, Number(dt) || 0);
  if (!Number.isFinite(targetTime))
    return { time: current + step, target: null };
  const target = Math.max(0, targetTime) + step;
  const error = target - current;
  // A client that is far behind can safely jump forward. When it is ahead
  // (usually because the host stalled), slow or pause the local presentation
  // clock until authority catches up instead of rewinding time-based effects.
  if (error > 0.75) return { time: target, target };
  const rate = Math.min(2, Math.max(0, 1 + error * 2));
  return { time: current + step * rate, target };
}

export const INPUT_INTENT_TIMEOUT_MS = 250;
export const SHOT_MAX_AGE_MS = 1000;
export function freshInput(input, now) {
  return !!input && now - (input.receivedAt ?? now) <= INPUT_INTENT_TIMEOUT_MS;
}

// Render other players slightly in the past. On underflow, hold the last
// confirmed point instead of inventing motion through a wall or across a seam.
export class RemoteTimeline {
  constructor(baseDelay = 0.1, maxDelay = 0.22) {
    this.samples = [];
    this.baseDelay = baseDelay;
    this.maxDelay = Math.max(baseDelay, maxDelay);
    this.delay = baseDelay;
    this.cursor = -Infinity;
  }
  push(sample) {
    const last = this.samples.at(-1);
    if (
      last &&
      (sample.epoch !== last.epoch ||
        sample.alive !== last.alive ||
        sample.up.x*last.up.x + sample.up.y*last.up.y + sample.up.z*last.up.z < -.99 ||
        Math.hypot(
          sample.pos.x - last.pos.x,
          sample.pos.y - last.pos.y,
          sample.pos.z - last.pos.z,
        ) > 20)
    ) {
      this.samples = [];
      this.cursor = -Infinity;
    } else if (last && sample.time <= last.time) return;
    if (last && this.samples.length) {
      const jitter = Math.abs(
        sample.received - last.received - (sample.time - last.time),
      );
      const wanted = Math.min(this.maxDelay, this.baseDelay + jitter);
      this.delay += (wanted - this.delay) * (wanted > this.delay ? 0.5 : 0.025);
    }
    this.samples.push(sample);
    if (this.samples.length > 32) this.samples.shift();
  }
  sample(now) {
    if (!this.samples.length) return null;
    const dt = this.lastNow == null ? 0 : Math.max(0, now - this.lastNow);
    this.lastNow = now;
    const desired = Math.min(this.samples.at(-1).time, now - this.delay);
    this.cursor = Number.isFinite(this.cursor)
      ? Math.max(this.cursor, Math.min(desired, this.cursor + dt * 1.15))
      : desired;
    while (this.samples.length > 2 && this.samples[1].time <= this.cursor)
      this.samples.shift();
    const a = this.samples[0],
      b = this.samples[1] || a;
    const t =
      b.time > a.time
        ? Math.max(0, Math.min(1, (this.cursor - a.time) / (b.time - a.time)))
        : 0;
    const mix = (x, y) => x + (y - x) * t;
    const angleDelta = Math.atan2(
      Math.sin(b.yaw - a.yaw),
      Math.cos(b.yaw - a.yaw),
    );
    return {
      pos: {
        x: mix(a.pos.x, b.pos.x),
        y: mix(a.pos.y, b.pos.y),
        z: mix(a.pos.z, b.pos.z),
      },
      yaw: a.yaw + angleDelta * t,
      aim: {
        x: mix(a.aim?.x ?? 0, b.aim?.x ?? 0),
        y: mix(a.aim?.y ?? 0, b.aim?.y ?? 0),
        z: mix(a.aim?.z ?? -1, b.aim?.z ?? -1),
      },
      up: {
        x: mix(a.up.x, b.up.x),
        y: mix(a.up.y, b.up.y),
        z: mix(a.up.z, b.up.z),
      },
    };
  }
}

export function pendingAmmo(ammo, shots, ack) {
  const result = { ...ammo };
  for (const shot of shots || [])
    if (
      shot.seq > ack &&
      shot.weapon !== "blaster" &&
      Number.isFinite(result[shot.weapon])
    ) {
      result[shot.weapon] = Math.max(0, result[shot.weapon] - 1);
    }
  return result;
}

export function mergeShotRequests(current, incoming, ack = 0) {
  const bySeq = new Map(
    (current || []).filter((s) => s.seq > ack).map((s) => [s.seq, s]),
  );
  for (const s of incoming || [])
    if (Number.isSafeInteger(s.seq) && s.seq > ack && !bySeq.has(s.seq))
      bySeq.set(s.seq, s);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq).slice(0, 64);
}

// Ring buffer of authoritative character poses used by the host for
// lag-compensated hit detection (hitbox rewind).
export class PoseHistory {
  constructor(maxSamples = 64) {
    this.maxSamples = maxSamples;
    this.samples = [];
  }

  record(time, pos, up = null, alive = true, epoch = 0) {
    if (!Number.isFinite(time) || !pos) return;
    const last = this.samples.at(-1);
    if (last && time <= last.time) {
      if (time === last.time) {
        last.pos.x = pos.x; last.pos.y = pos.y; last.pos.z = pos.z;
        if (up) { last.up.x = up.x; last.up.y = up.y; last.up.z = up.z; }
        last.alive = alive;
        last.epoch = epoch;
      }
      return;
    }
    this.samples.push({
      time,
      pos: { x: pos.x, y: pos.y, z: pos.z },
      up: up ? { x: up.x, y: up.y, z: up.z } : { x: 0, y: 1, z: 0 },
      alive: !!alive,
      epoch,
    });
    if (this.samples.length > this.maxSamples) this.samples.shift();
  }

  clear() {
    this.samples.length = 0;
  }

  sampleAt(targetTime, maxRewindSeconds = MAX_LAG_COMP_SECONDS) {
    const len = this.samples.length;
    if (!len) return null;
    const latest = this.samples[len - 1];
    const minTime = latest.time - Math.max(0, maxRewindSeconds);
    const clamped = Math.max(minTime, Math.min(latest.time, targetTime));
    if (clamped >= latest.time || len === 1) return latest;
    if (clamped <= this.samples[0].time) return this.samples[0];

    let hi = len - 1;
    let lo = 0;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].time <= clamped) lo = mid;
      else hi = mid;
    }
    const a = this.samples[lo];
    const b = this.samples[hi];
    const jump = Math.hypot(
      b.pos.x - a.pos.x,
      b.pos.y - a.pos.y,
      b.pos.z - a.pos.z,
    );
    if (a.epoch !== b.epoch || a.alive !== b.alive || jump > 20) {
      const chosen = a.time < minTime ? b : (clamped - a.time <= b.time - clamped ? a : b);
      return chosen;
    }
    const span = b.time - a.time;
    const t = span > 1e-6 ? Math.max(0, Math.min(1, (clamped - a.time) / span)) : 0;
    const ux = a.up.x + (b.up.x - a.up.x) * t;
    const uy = a.up.y + (b.up.y - a.up.y) * t;
    const uz = a.up.z + (b.up.z - a.up.z) * t;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    return {
      time: clamped,
      pos: {
        x: a.pos.x + (b.pos.x - a.pos.x) * t,
        y: a.pos.y + (b.pos.y - a.pos.y) * t,
        z: a.pos.z + (b.pos.z - a.pos.z) * t,
      },
      up: { x: ux / uLen, y: uy / uLen, z: uz / uLen },
      alive: a.alive,
      epoch: a.epoch,
    };
  }
}

export function withRewoundPoses(characters, shooter, targetTime, fn, maxRewindSeconds = MAX_LAG_COMP_SECONDS) {
  const saved = [];
  for (const ch of characters || []) {
    if (!ch || ch === shooter || !ch.alive || !ch.poseHistory) continue;
    const historical = ch.poseHistory.sampleAt(targetTime, maxRewindSeconds);
    if (!historical || !historical.alive) continue;
    saved.push({
      ch,
      px: ch.pos.x, py: ch.pos.y, pz: ch.pos.z,
      hasUp: !!ch.up,
      ux: ch.up?.x ?? 0, uy: ch.up?.y ?? 1, uz: ch.up?.z ?? 0,
    });
    ch.pos.x = historical.pos.x;
    ch.pos.y = historical.pos.y;
    ch.pos.z = historical.pos.z;
    if (ch.up && historical.up) {
      ch.up.x = historical.up.x;
      ch.up.y = historical.up.y;
      ch.up.z = historical.up.z;
    }
  }
  try {
    return fn();
  } finally {
    for (const entry of saved) {
      entry.ch.pos.x = entry.px;
      entry.ch.pos.y = entry.py;
      entry.ch.pos.z = entry.pz;
      if (entry.hasUp && entry.ch.up) {
        entry.ch.up.x = entry.ux;
        entry.ch.up.y = entry.uy;
        entry.ch.up.z = entry.uz;
      }
    }
  }
}
