// Compact quantized & keyframe-delta codec for realtime FPS inputs and snapshots.
// Designed to work over both reliable WebSockets and unreliable/unordered
// WebRTC DataChannels: deltas reference a recent keyframe so a single dropped
// UDP packet never breaks subsequent frames.

const q = (v, s = 100) => (Number.isFinite(v) ? Math.round(v * s) / s : 0);

const packVec3 = (v, s = 100) => (v ? [q(v.x, s), q(v.y, s), q(v.z, s)] : null);
const unpackVec3 = (a, fallback = { x: 0, y: 0, z: 0 }) => (
  Array.isArray(a) && a.length >= 3
    ? { x: Number(a[0]) || 0, y: Number(a[1]) || 0, z: Number(a[2]) || 0 }
    : { ...fallback }
);

const sameShallow = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameShallow(a[i], b[i])) return false;
    return true;
  }
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (const k of ak) if (!sameShallow(a[k], b[k])) return false;
  return true;
};

export function packInput(msg) {
  const out = {
    t: 'i',
    e: msg.authorityEpoch,
    q: msg.seq,
    p: packVec3(msg.pos, 100),
    v: packVec3(msg.vel, 100),
    y: q(msg.yaw, 1000),
    pi: q(msg.pitch, 1000),
    a: packVec3(msg.aim, 1000),
    s: Math.round(msg.sampledAt || 0),
    w: msg.weapon || 'blaster',
    l: msg.life || 0,
  };
  if (msg.up && (Math.abs(msg.up.x) > 1e-4 || Math.abs(msg.up.y - 1) > 1e-4 || Math.abs(msg.up.z) > 1e-4)) {
    out.u = packVec3(msg.up, 1000);
  }
  if (msg.firing) out.f = 1;
  if (msg.warmupRemaining > 0) out.wr = q(msg.warmupRemaining, 1000);
  if (msg.motionEpoch) out.me = msg.motionEpoch;
  if (msg.jetpackActive) out.jp = 1;
  if (typeof msg.grounded === 'boolean') out.g = +msg.grounded;
  if (msg.grinding) out.rg = 1;
  if (msg.grappleAnchor) out.ga = packVec3(msg.grappleAnchor, 100);
  if (msg.alive === false) out.al = 0;
  if (Array.isArray(msg.shots) && msg.shots.length) {
    out.sh = msg.shots.map(sh => {
      const compact = {
        q: sh.seq,
        w: sh.weapon,
        l: sh.life || 0,
        s: Math.round(sh.sampledAt || 0),
        a: packVec3(sh.aim, 1000),
      };
      if (sh.up && (Math.abs(sh.up.x) > 1e-4 || Math.abs(sh.up.y - 1) > 1e-4 || Math.abs(sh.up.z) > 1e-4)) {
        compact.u = packVec3(sh.up, 1000);
      }
      if (sh.pos) compact.p = packVec3(sh.pos, 100);
      if (Number.isFinite(sh.interpDelay)) compact.id = q(sh.interpDelay, 1000);
      if (sh.vrMuzzle) compact.vm = packVec3(sh.vrMuzzle, 1000);
      if (sh.handSide === -1 || sh.handSide === 1) compact.hs = sh.handSide;
      return compact;
    });
  }
  return out;
}

export function unpackInput(pkt) {
  if (!pkt || pkt.t !== 'i') return pkt;
  const out = {
    type: 'input',
    authorityEpoch: pkt.e,
    seq: pkt.q,
    pos: unpackVec3(pkt.p),
    vel: unpackVec3(pkt.v),
    yaw: Number(pkt.y) || 0,
    pitch: Number(pkt.pi) || 0,
    up: pkt.u ? unpackVec3(pkt.u, { x: 0, y: 1, z: 0 }) : { x: 0, y: 1, z: 0 },
    aim: unpackVec3(pkt.a, { x: 0, y: 0, z: -1 }),
    firing: !!pkt.f,
    warmupRemaining: Number(pkt.wr) || 0,
    motionEpoch: pkt.me || 0,
    life: pkt.l || 0,
    weapon: pkt.w || 'blaster',
    jetpackActive: !!pkt.jp,
    grounded: pkt.g == null ? undefined : pkt.g === 1,
    grinding: pkt.rg === 1,
    grappleAnchor: pkt.ga ? unpackVec3(pkt.ga) : null,
    sampledAt: Number(pkt.s) || 0,
    alive: pkt.al !== 0,
  };
  if (Array.isArray(pkt.sh)) {
    out.shots = pkt.sh.map(sh => ({
      seq: sh.q,
      weapon: sh.w,
      life: sh.l || 0,
      sampledAt: Number(sh.s) || 0,
      aim: unpackVec3(sh.a, { x: 0, y: 0, z: -1 }),
      up: sh.u ? unpackVec3(sh.u, { x: 0, y: 1, z: 0 }) : { x: 0, y: 1, z: 0 },
      ...(sh.p ? { pos: unpackVec3(sh.p) } : {}),
      ...(Number.isFinite(sh.id) ? { interpDelay: sh.id } : {}),
      ...(sh.vm ? { vrMuzzle: unpackVec3(sh.vm) } : {}),
      ...(sh.hs === -1 || sh.hs === 1 ? { handSide: sh.hs } : {}),
    }));
  }
  return out;
}

function quantizePlayer(p) {
  return {
    id: p.id,
    name: p.name,
    design: p.design,
    human: !!p.human,
    team: p.team,
    color: p.color,
    pos: { x: q(p.pos?.x, 100), y: q(p.pos?.y, 100), z: q(p.pos?.z, 100) },
    vel: { x: q(p.vel?.x, 100), y: q(p.vel?.y, 100), z: q(p.vel?.z, 100) },
    grounded: p.grounded,
    grinding: !!p.grinding,
    diveTime: q(p.diveTime || 0, 10),
    yaw: q(p.yaw, 1000),
    pitch: q(p.pitch, 1000),
    up: { x: q(p.up?.x ?? 0, 1000), y: q(p.up?.y ?? 1, 1000), z: q(p.up?.z ?? 0, 1000) },
    aim: { x: q(p.aim?.x ?? 0, 1000), y: q(p.aim?.y ?? 0, 1000), z: q(p.aim?.z ?? -1, 1000) },
    hp: q(p.hp, 10),
    shield: q(p.shield, 10),
    alive: p.alive !== false,
    score: p.score || 0,
    kills: p.kills || 0,
    deaths: p.deaths || 0,
    shotAck: p.shotAck || 0,
    motionEpoch: p.motionEpoch || 0,
    awards: { ...p.awards },
    respawn: q(p.respawn, 100),
    weapon: p.weapon || 'blaster',
    weapons: p.weapons?.slice() || ['blaster'],
    ammo: { ...p.ammo },
    damageMult: p.damageMult ?? 1,
    powerup: p.powerup ? { kind: p.powerup.kind, timeLeft: q(p.powerup.timeLeft, 10) } : null,
    warmup: q(p.warmup ?? -1, 100),
    jetpack: !!p.jetpack,
    jetpackActive: !!p.jetpackActive,
    grapple: !!p.grapple,
    dualBlaster: !!p.dualBlaster,
    grappleAnchor: p.grappleAnchor
      ? { x: q(p.grappleAnchor.x, 100), y: q(p.grappleAnchor.y, 100), z: q(p.grappleAnchor.z, 100) }
      : null,
  };
}

function packPlayerFull(p) {
  const out = {
    id: p.id,
    n: p.name,
    ds: p.design,
    tm: p.team,
    c: p.color,
    p: packVec3(p.pos, 100),
    v: packVec3(p.vel, 100),
    y: q(p.yaw, 1000),
    pi: q(p.pitch, 1000),
    a: packVec3(p.aim, 1000),
    hp: q(p.hp, 10),
    w: p.weapon || 'blaster',
  };
  if (p.human) out.h = 1;
  if (p.up && (Math.abs(p.up.x) > 1e-4 || Math.abs(p.up.y - 1) > 1e-4 || Math.abs(p.up.z) > 1e-4)) {
    out.u = packVec3(p.up, 1000);
  }
  if (p.shield) out.sh = q(p.shield, 10);
  if (p.alive === false) out.al = 0;
  if (p.score) out.sc = p.score;
  if (p.kills) out.k = p.kills;
  if (p.deaths) out.d = p.deaths;
  if (p.shotAck) out.sa = p.shotAck;
  if (p.motionEpoch) out.me = p.motionEpoch;
  if (p.awards && Object.keys(p.awards).length) out.aw = p.awards;
  if (p.respawn > 0) out.rs = q(p.respawn, 100);
  if (Array.isArray(p.weapons) && (p.weapons.length !== 1 || p.weapons[0] !== 'blaster')) out.ws = p.weapons;
  if (p.ammo && Object.keys(p.ammo).length) out.am = p.ammo;
  if (p.damageMult && p.damageMult !== 1) out.dm = p.damageMult;
  if (p.powerup) out.pu = [p.powerup.kind, q(p.powerup.timeLeft, 10)];
  if (Number.isFinite(p.warmup) && p.warmup >= 0) out.wu = q(p.warmup, 100);
  if (p.jetpack) out.jp = p.jetpackActive ? 2 : 1;
  if (typeof p.grounded === 'boolean') out.g = +p.grounded;
  if (p.grinding) out.rg = 1;
  if (p.diveTime) out.bt = p.diveTime;
  if (p.grapple) out.gr = 1;
  if (p.dualBlaster) out.db = 1;
  if (p.grappleAnchor) out.ga = packVec3(p.grappleAnchor, 100);
  return out;
}

function unpackPlayerFull(cp) {
  return {
    id: cp.id,
    name: cp.n,
    design: cp.ds,
    human: !!cp.h,
    team: cp.tm,
    color: cp.c,
    pos: unpackVec3(cp.p),
    vel: unpackVec3(cp.v),
    grounded: cp.g == null ? undefined : cp.g === 1,
    grinding: cp.rg === 1,
    diveTime: cp.bt || 0,
    yaw: Number(cp.y) || 0,
    pitch: Number(cp.pi) || 0,
    up: cp.u ? unpackVec3(cp.u, { x: 0, y: 1, z: 0 }) : { x: 0, y: 1, z: 0 },
    aim: unpackVec3(cp.a, { x: 0, y: 0, z: -1 }),
    hp: Number(cp.hp ?? 100),
    shield: Number(cp.sh) || 0,
    alive: cp.al !== 0,
    score: cp.sc || 0,
    kills: cp.k || 0,
    deaths: cp.d || 0,
    shotAck: cp.sa || 0,
    motionEpoch: cp.me || 0,
    awards: cp.aw || {},
    respawn: Number(cp.rs) || 0,
    weapon: cp.w || 'blaster',
    weapons: cp.ws || ['blaster'],
    ammo: cp.am || {},
    damageMult: cp.dm ?? 1,
    powerup: Array.isArray(cp.pu) ? { kind: cp.pu[0], timeLeft: Number(cp.pu[1]) || 0 } : null,
    warmup: cp.wu !== undefined ? Number(cp.wu) : -1,
    jetpack: cp.jp >= 1,
    jetpackActive: cp.jp === 2,
    grapple: !!cp.gr,
    dualBlaster: !!cp.db,
    grappleAnchor: cp.ga ? unpackVec3(cp.ga) : null,
  };
}

function diffPlayer(base, cur) {
  const d = { id: cur.id };
  let changed = false;
  const setIf = (key, a, b, packed) => {
    if (!sameShallow(a, b)) { d[key] = packed; changed = true; }
  };
  setIf('ds', base.design, cur.design, cur.design ?? null);
  setIf('n', base.name, cur.name, cur.name);
  setIf('h', base.human, cur.human, cur.human ? 1 : 0);
  setIf('tm', base.team, cur.team, cur.team);
  setIf('c', base.color, cur.color, cur.color);
  setIf('p', base.pos, cur.pos, packVec3(cur.pos, 100));
  setIf('v', base.vel, cur.vel, packVec3(cur.vel, 100));
  setIf('g', base.grounded, cur.grounded, cur.grounded == null ? null : +cur.grounded);
  setIf('rg', base.grinding, cur.grinding, +cur.grinding);
  setIf('bt', base.diveTime, cur.diveTime, cur.diveTime);
  setIf('y', base.yaw, cur.yaw, cur.yaw);
  setIf('pi', base.pitch, cur.pitch, cur.pitch);
  setIf('u', base.up, cur.up, packVec3(cur.up, 1000));
  setIf('a', base.aim, cur.aim, packVec3(cur.aim, 1000));
  setIf('hp', base.hp, cur.hp, cur.hp);
  setIf('sh', base.shield, cur.shield, cur.shield);
  setIf('al', base.alive, cur.alive, cur.alive ? 1 : 0);
  setIf('sc', base.score, cur.score, cur.score);
  setIf('k', base.kills, cur.kills, cur.kills);
  setIf('d', base.deaths, cur.deaths, cur.deaths);
  setIf('sa', base.shotAck, cur.shotAck, cur.shotAck);
  setIf('me', base.motionEpoch, cur.motionEpoch, cur.motionEpoch);
  setIf('aw', base.awards, cur.awards, cur.awards);
  setIf('rs', base.respawn, cur.respawn, cur.respawn);
  setIf('w', base.weapon, cur.weapon, cur.weapon);
  setIf('ws', base.weapons, cur.weapons, cur.weapons);
  setIf('am', base.ammo, cur.ammo, cur.ammo);
  setIf('dm', base.damageMult, cur.damageMult, cur.damageMult);
  setIf('pu', base.powerup, cur.powerup, cur.powerup ? [cur.powerup.kind, cur.powerup.timeLeft] : null);
  setIf('wu', base.warmup, cur.warmup, cur.warmup);
  const bJp = base.jetpack ? (base.jetpackActive ? 2 : 1) : 0;
  const cJp = cur.jetpack ? (cur.jetpackActive ? 2 : 1) : 0;
  if (bJp !== cJp) { d.jp = cJp; changed = true; }
  setIf('gr', base.grapple, cur.grapple, cur.grapple ? 1 : 0);
  setIf('db', base.dualBlaster, cur.dualBlaster, cur.dualBlaster ? 1 : 0);
  setIf('ga', base.grappleAnchor, cur.grappleAnchor, cur.grappleAnchor ? packVec3(cur.grappleAnchor, 100) : null);
  return changed ? d : null;
}

function applyPlayerDiff(base, d) {
  const out = {
    ...base,
    pos: { ...base.pos },
    vel: { ...base.vel },
    up: { ...base.up },
    aim: { ...base.aim },
    awards: { ...(base.awards || {}) },
    weapons: [...(base.weapons || ['blaster'])],
    ammo: { ...(base.ammo || {}) },
    powerup: base.powerup ? { ...base.powerup } : null,
    grappleAnchor: base.grappleAnchor ? { ...base.grappleAnchor } : null,
  };
  if ('ds' in d) out.design = d.ds;
  if ('n' in d) out.name = d.n;
  if ('h' in d) out.human = !!d.h;
  if ('tm' in d) out.team = d.tm;
  if ('c' in d) out.color = d.c;
  if ('p' in d) out.pos = unpackVec3(d.p);
  if ('v' in d) out.vel = unpackVec3(d.v);
  if ('g' in d) out.grounded = d.g == null ? undefined : d.g === 1;
  if ('rg' in d) out.grinding = d.rg === 1;
  if ('bt' in d) out.diveTime = d.bt;
  if ('y' in d) out.yaw = Number(d.y) || 0;
  if ('pi' in d) out.pitch = Number(d.pi) || 0;
  if ('u' in d) out.up = unpackVec3(d.u, { x: 0, y: 1, z: 0 });
  if ('a' in d) out.aim = unpackVec3(d.a, { x: 0, y: 0, z: -1 });
  if ('hp' in d) out.hp = Number(d.hp) || 0;
  if ('sh' in d) out.shield = Number(d.sh) || 0;
  if ('al' in d) out.alive = !!d.al;
  if ('sc' in d) out.score = d.sc || 0;
  if ('k' in d) out.kills = d.k || 0;
  if ('d' in d) out.deaths = d.d || 0;
  if ('sa' in d) out.shotAck = d.sa || 0;
  if ('me' in d) out.motionEpoch = d.me || 0;
  if ('aw' in d) out.awards = d.aw || {};
  if ('rs' in d) out.respawn = Number(d.rs) || 0;
  if ('w' in d) out.weapon = d.w || 'blaster';
  if ('ws' in d) out.weapons = d.ws || ['blaster'];
  if ('am' in d) out.ammo = d.am || {};
  if ('dm' in d) out.damageMult = d.dm ?? 1;
  if ('pu' in d) out.powerup = Array.isArray(d.pu) ? { kind: d.pu[0], timeLeft: Number(d.pu[1]) || 0 } : null;
  if ('wu' in d) out.warmup = Number(d.wu);
  if ('jp' in d) { out.jetpack = d.jp >= 1; out.jetpackActive = d.jp === 2; }
  if ('gr' in d) out.grapple = !!d.gr;
  if ('db' in d) out.dualBlaster = !!d.db;
  if ('ga' in d) out.grappleAnchor = d.ga ? unpackVec3(d.ga) : null;
  return out;
}

export class SnapshotDeltaEncoder {
  constructor(keyframeInterval = 20) {
    this.keyframeInterval = Math.max(1, keyframeInterval);
    this.keyframe = null;
    this.baseById = null;
    this.framesSinceKeyframe = 0;
  }

  reset() {
    this.keyframe = null;
    this.baseById = null;
    this.framesSinceKeyframe = 0;
  }

  encode(snap, forceKeyframe = false) {
    const quantizedPlayers = (snap.players || []).map(quantizePlayer);
    const normalized = {
      authorityEpoch: snap.authorityEpoch,
      seq: snap.seq,
      sampledAt: Math.round(snap.sampledAt || 0),
      shotProtocol: snap.shotProtocol === 1 ? 1 : 0,
      phase: snap.phase,
      phaseEndsAt: snap.phaseEndsAt,
      mapId: snap.mapId,
      mode: snap.mode || 'ffa',
      worldTime: q(snap.worldTime, 1000),
      tideSeed: snap.tideSeed,
      scores: { blue: snap.scores?.blue ?? 0, red: snap.scores?.red ?? 0 },
      jackpot: snap.jackpot?.slice(),
      players: quantizedPlayers,
      events: snap.events || [],
      drops: snap.drops || [],
      pickups: snap.pickups || [],
      targetCooldowns: snap.targetCooldowns || [],
    };
    const canDelta = !forceKeyframe &&
      this.keyframe &&
      this.keyframe.authorityEpoch === normalized.authorityEpoch &&
      this.keyframe.mapId === normalized.mapId &&
      this.keyframe.shotProtocol === normalized.shotProtocol &&
      this.framesSinceKeyframe < this.keyframeInterval;

    if (!canDelta) {
      this.keyframe = normalized;
      this.baseById = new Map(quantizedPlayers.map(p => [p.id, p]));
      this.framesSinceKeyframe = 0;
      const pkt = {
        t: 'sk',
        e: normalized.authorityEpoch,
        q: normalized.seq,
        s: normalized.sampledAt,
        sp: normalized.shotProtocol,
        ph: normalized.phase,
        pe: normalized.phaseEndsAt,
        m: normalized.mapId,
        mo: normalized.mode,
        wt: normalized.worldTime,
        sc: normalized.scores,
        pl: quantizedPlayers.map(packPlayerFull),
      };
      if (normalized.events.length) pkt.ev = normalized.events;
      if (normalized.drops.length) pkt.dr = normalized.drops;
      if (normalized.pickups.length) pkt.pk = normalized.pickups;
      if (normalized.jackpot) pkt.j = normalized.jackpot;
      if (normalized.tideSeed != null) pkt.ts = normalized.tideSeed;
      if (normalized.targetCooldowns.length) pkt.tc = normalized.targetCooldowns;
      return pkt;
    }

    this.framesSinceKeyframe++;
    const base = this.keyframe;
    const curIds = new Set(quantizedPlayers.map(p => p.id));
    const added = [];
    const changed = [];
    for (const p of quantizedPlayers) {
      const bp = this.baseById.get(p.id);
      if (!bp) added.push(packPlayerFull(p));
      else {
        const diff = diffPlayer(bp, p);
        if (diff) changed.push(diff);
      }
    }
    const removed = base.players.filter(p => !curIds.has(p.id)).map(p => p.id);
    const pkt = {
      t: 'sd',
      e: normalized.authorityEpoch,
      q: normalized.seq,
      b: base.seq,
      s: normalized.sampledAt,
      wt: normalized.worldTime,
    };
    if (normalized.phase !== base.phase) pkt.ph = normalized.phase;
    if (normalized.phaseEndsAt !== base.phaseEndsAt) pkt.pe = normalized.phaseEndsAt;
    if (normalized.mode !== base.mode) pkt.mo = normalized.mode;
    if (!sameShallow(normalized.scores, base.scores)) pkt.sc = normalized.scores;
    if (changed.length) pkt.pc = changed;
    if (added.length) pkt.pa = added;
    if (removed.length) pkt.pr = removed;
    if (normalized.events.length) pkt.ev = normalized.events;
    if (!sameShallow(normalized.drops, base.drops)) pkt.dr = normalized.drops;
    if (!sameShallow(normalized.pickups, base.pickups)) pkt.pk = normalized.pickups;
    if (!sameShallow(normalized.jackpot, base.jackpot)) pkt.j = normalized.jackpot;
    if (normalized.tideSeed !== base.tideSeed) pkt.ts = normalized.tideSeed;
    if (!sameShallow(normalized.targetCooldowns, base.targetCooldowns)) pkt.tc = normalized.targetCooldowns;
    return pkt;
  }
}

export class SnapshotDeltaDecoder {
  constructor() {
    this.keyframes = new Map();
    this.epoch = 0;
  }

  reset() {
    this.keyframes.clear();
    this.epoch = 0;
  }

  decode(pkt) {
    if (!pkt || (pkt.t !== 'sk' && pkt.t !== 'sd')) return pkt;
    if (pkt.e !== this.epoch) {
      this.keyframes.clear();
      this.epoch = pkt.e;
    }
    if (pkt.t === 'sk') {
      const players = (pkt.pl || []).map(unpackPlayerFull);
      const snap = {
        type: 'snapshot',
        authorityEpoch: pkt.e,
        seq: pkt.q,
        sampledAt: pkt.s,
        shotProtocol: pkt.sp === 1 ? 1 : 0,
        phase: pkt.ph,
        phaseEndsAt: pkt.pe,
        mapId: pkt.m,
        mode: pkt.mo || 'ffa',
        worldTime: pkt.wt || 0,
        tideSeed: pkt.ts,
        scores: pkt.sc || { blue: 0, red: 0 },
        players,
        events: pkt.ev || [],
        drops: pkt.dr || [],
        pickups: pkt.pk || [],
        ...(pkt.j && { jackpot: pkt.j }),
        targetCooldowns: pkt.tc || [],
      };
      this.keyframes.set(snap.seq, snap);
      if (this.keyframes.size > 4) {
        const oldest = this.keyframes.keys().next().value;
        this.keyframes.delete(oldest);
      }
      return snap;
    }

    const base = this.keyframes.get(pkt.b);
    if (!base) return null;
    const removedSet = new Set(pkt.pr || []);
    const changedById = new Map((pkt.pc || []).map(d => [d.id, d]));
    const players = [];
    for (const bp of base.players) {
      if (removedSet.has(bp.id)) continue;
      const diff = changedById.get(bp.id);
      players.push(diff ? applyPlayerDiff(bp, diff) : {
        ...bp,
        pos: { ...bp.pos },
        vel: { ...bp.vel },
        up: { ...bp.up },
        aim: { ...bp.aim },
      });
    }
    for (const added of pkt.pa || []) players.push(unpackPlayerFull(added));
    return {
      type: 'snapshot',
      authorityEpoch: pkt.e,
      seq: pkt.q,
      sampledAt: pkt.s,
      shotProtocol: base.shotProtocol,
      phase: pkt.ph ?? base.phase,
      phaseEndsAt: pkt.pe ?? base.phaseEndsAt,
      mapId: base.mapId,
      mode: pkt.mo ?? base.mode,
      worldTime: pkt.wt ?? base.worldTime,
      tideSeed: pkt.ts ?? base.tideSeed,
      scores: pkt.sc ?? base.scores,
      players,
      events: pkt.ev || [],
      drops: pkt.dr ?? base.drops,
      pickups: pkt.pk ?? base.pickups,
      ...((pkt.j || base.jackpot) && { jackpot: pkt.j ?? base.jackpot }),
      targetCooldowns: pkt.tc ?? base.targetCooldowns,
    };
  }
}
