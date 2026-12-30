import { CALLS, EFFECTS } from './audio-cues.js';

const SPRITE = 'arcade/effects.mp3';
const ANNOUNCER = 'arcade/calls.mp3';
const FX_TRIM = .5;
const MASTER_TRIM = .9;
const MUSIC_LUFS = -19;
const MIX = {
  blaster: .4, scatter: .6, pulsar: .275, disc: .46, zooka: .6, hyper: .5,
  parasite: .48, whomp: .65, loophole: .55, refractor: .46, bolt: .55,
  equip: .36, dry: .35, tap: .25, impact: .19, ricochet: .31, whizz: .32,
  hit: .43, hurt: .42, kill: .56, coin: .41, pin: .51, boing: .51, land: .28,
  shoe: .145, grit: .19, hoof: .22, cheer: .19, jump: .23, death: .41,
  hookFire: .44, hookLatch: .47, hookRelease: .36, hookMiss: .26, ignition: .34,
  shieldup: .36, pickup: .31, powerup: .42, explode: .52, zip: .35, charge: .25,
};
const INTERVAL = { hit: .048, hurt: .07, impact: .06, ricochet: .072, whizz: .24,
  coin: .05, tap: .05, kill: .16, pin: .13, cheer: 2.8, shoe: .045, grit: .045, hoof: .075,
  hookFire: .07, hookLatch: .07, hookRelease: .07, hookMiss: .12, ignition: .14 };
const BANKS = { shoe: 2, grit: 4, hoof: 3, blaster: 5, pulsar: 4, impact: 4 };
const DIRECT = new Set(['hit', 'kill', 'coin', 'tap', 'cheer']);
const REFLECTIONS = {
  arena: .13, pinball: .078, atrium: .12, orrery: .17, sanctum: .21,
  afterhours: .19, powderkeg: .052,
  city: .067, prism: .1, fortress: .06, tidebreaker: .04, oldwest: .03,
};
const AMBIENCE = {
  afterhours: ['crowd', .036, .87], powderkeg: ['forest', .079, .62],
  pinball: ['crowd', .068], arena: ['crowd', .052], atrium: ['crowd', .045],
  canopy: ['forest', .105], fortress: ['forest', .066], mycelium: ['forest', .085, .78],
  tidebreaker: ['surf', .18], reef: ['surf', .17, .65],
  oldwest: ['forest', .05, .68], city: ['ship', .045, 1.48], orrery: ['ship', .055],
  asteroids: ['ship', .082], prism: ['ship', .055, 1.36], sanctum: ['ship', .058, .8],
  olympus: ['ship', .082, .77], solar: ['ship', .065, 1.1], bloom: ['ship', .074, .86],
};
const SAMPLE_GROUPS = {
  impact: ['impactMetal_000.ogg', 'impactMetal_002.ogg'],
  explosion: ['explosionCrunch_000.ogg', 'explosionCrunch_003.ogg'],
  chomp: ['gator-chomp.mp3'],
  splashstep: ['water-step-1.ogg', 'water-step-2.ogg'],
};
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
let ctx, mixer, rainAmbience, arena, bed, call, sampleWarmPromise;
let masterVolume = 1, effectsVolume = 1, voiceVolume = .75;
let output = null;
const noiseBuffers = new Map(), sampleBuffers = new Map(), sampleLoads = new Map();
const sampleSequence = new Map(), lastPlayed = new Map();
const listener = { x: 0, y: 0, z: 0 };
const falls = [];
let activeSpatial = 0, activeSamples = 0;
let underwater = false, nextRetry = 0;

// Leave normal levels linear. Round off only the rare summed peaks above -2 dB.
function safetyCurve() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 2048 - 1;
    curve[i] = Math.abs(x) < .8 ? x : Math.sign(x) * (.8 + .16 * Math.tanh((Math.abs(x) - .8) / .16));
  }
  return curve;
}

function ac() {
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    ctx = new Context({ latencyHint: 'interactive' });
    const master = ctx.createGain(), fx = ctx.createGain(), voice = ctx.createGain();
    const bedGain = ctx.createGain(), action = ctx.createGain(), direct = ctx.createGain();
    const music = ctx.createGain();
    music.gain.value = 0;
    const surface = ctx.createBiquadFilter();
    surface.type = 'lowpass';
    surface.Q.value = -.8;
    surface.frequency.value = Math.min(21000, ctx.sampleRate * .47);
    const room = ctx.createGain(), reflection = ctx.createBiquadFilter();
    room.gain.value = 0;
    reflection.type = 'lowpass';
    reflection.frequency.value = 4100;
    // Two shared, damped reflections give indoor shots a short tail.
    action.connect(reflection);
    for (const [time, gain] of [[.046, .8], [.109, .46]]) {
      const delay = ctx.createDelay(.15), level = ctx.createGain();
      delay.delayTime.value = time;
      level.gain.value = gain;
      reflection.connect(delay).connect(level).connect(room);
    }
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 14;
    limiter.ratio.value = 10;
    limiter.attack.value = .002;
    limiter.release.value = .115;
    master.gain.value = MASTER_TRIM * masterVolume;
    fx.gain.value = FX_TRIM * effectsVolume;
    voice.gain.value = voiceVolume;
    room.connect(surface);
    bedGain.connect(surface);
    action.connect(surface);
    // Keep the fader after compression. A volley must never duck the soundtrack.
    surface.connect(limiter);
    direct.connect(limiter);
    limiter.connect(fx).connect(master);
    voice.connect(master);
    music.connect(master);
    const safety = ctx.createWaveShaper();
    safety.curve = safetyCurve();
    master.connect(safety).connect(ctx.destination);
    mixer = { master, fx, voice, music, direct, bedGain, action, limiter, room, surface };
  }
  return ctx;
}

function bus() { return mixer.action; }
function smooth(node, value, seconds = .015) {
  const now = ctx.currentTime;
  node.gain.cancelScheduledValues(now);
  node.gain.setTargetAtTime(value, now, seconds);
}
export function setMasterVolume(value) {
  masterVolume = clamp(value);
  if (mixer) smooth(mixer.master, MASTER_TRIM * masterVolume);
}
export function setEffectsVolume(value) {
  effectsVolume = clamp(value);
  if (mixer) smooth(mixer.fx, FX_TRIM * effectsVolume);
}
export function setVoiceVolume(value) {
  voiceVolume = clamp(value);
  if (mixer) smooth(mixer.voice, voiceVolume);
}

export function setMusicLevel(element, volume, lufs) {
  const gain = clamp(volume) * 10 ** ((MUSIC_LUFS - lufs) / 20);
  if (!mixer?.track) {
    try {
      const source = ac().createMediaElementSource(element);
      source.connect(mixer.music);
      mixer.track = source;
      element.volume = 1;
    } catch {
      // A browser without media-element routing can still stream the track.
      element.volume = clamp(MASTER_TRIM * masterVolume * gain);
      return;
    }
  }
  smooth(mixer.music, gain, .022);
}

function loadSampleFile(file) {
  if (sampleBuffers.has(file)) return Promise.resolve(sampleBuffers.get(file));
  if (sampleLoads.has(file)) return sampleLoads.get(file);
  const load = fetch('./assets/sfx/' + file)
    .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('sample unavailable')))
    .then(data => ctx.decodeAudioData(data))
    .then(buffer => { sampleBuffers.set(file, buffer); return buffer; })
    .catch(() => null)
    .finally(() => sampleLoads.delete(file));
  sampleLoads.set(file, load);
  return load;
}

// Resume inside the user gesture, including a second gesture after an interruption.
export function warmAudioSamplesInBackground() {
  try {
    const a = ac();
    if (a.state !== 'running') a.resume().catch(() => {});
  } catch { return Promise.resolve(); }
  if (!sampleWarmPromise || (ctx.currentTime >= nextRetry &&
      (!sampleBuffers.has(SPRITE) || !sampleBuffers.has(ANNOUNCER)))) {
    nextRetry = ctx.currentTime + 8;
    sampleWarmPromise = Promise.all([loadSampleFile(SPRITE), loadSampleFile(ANNOUNCER)])
      .then(async () => {
        for (const file of Object.values(SAMPLE_GROUPS).flat()) {
          await new Promise(resolve => setTimeout(resolve, 35));
          await loadSampleFile(file);
        }
      });
  }
  return sampleWarmPromise;
}

export async function warmOlympusImpactAudio() {
  if (!ctx) return;
  noiseBuffer(ctx, 1.7);
  await Promise.all([...SAMPLE_GROUPS.impact, ...SAMPLE_GROUPS.explosion].map(loadSampleFile));
}

export function setListener(pos, forward, up) {
  listener.x = pos.x; listener.y = pos.y; listener.z = pos.z;
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
    l.forwardX.value = forward.x; l.forwardY.value = forward.y; l.forwardZ.value = forward.z;
    l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z;
  } else {
    l.setPosition(pos.x, pos.y, pos.z);
    l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
  }
  for (const { at, panner } of falls) {
    if (panner.positionY) panner.positionY.value = Math.max(at.bottom+1, Math.min(at.top-1, pos.y));
  }
}

function distanceSq(p) {
  return (p.x - listener.x) ** 2 + (p.y - listener.y) ** 2 + (p.z - listener.z) ** 2;
}

// One panner per event. The panner alone controls distance falloff.
function spatial(at) {
  if (!at || !ctx.createPanner) return bus();
  const p = ctx.createPanner();
  p.panningModel = distanceSq(at) < 22 * 22 && activeSpatial < 8 ? 'HRTF' : 'equalpower';
  p.distanceModel = 'inverse';
  p.refDistance = 4;
  p.rolloffFactor = .58;
  if (p.positionX) {
    p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z;
  } else p.setPosition(at.x, at.y, at.z);
  p.connect(bus());
  return p;
}
function connectOutput(node) { node.connect(output || bus()); }

function playClip(name, at, gain, rate) {
  const buffer = sampleBuffers.get(SPRITE);
  if (!buffer) return false;
  const a = ctx, now = a.currentTime;
  const interval = INTERVAL[name];
  if (interval) {
    const key = at ? name + ':world' : name;
    if (now - lastPlayed.get(key) < interval) return true;
    lastPlayed.set(key, now);
  }
  if (BANKS[name]) {
    const key = at ? name + ':world' : name;
    const n = ((sampleSequence.get(key) ?? -1) + 1) % BANKS[name];
    sampleSequence.set(key, n);
    name += n;
  }
  const region = EFFECTS[name];
  if (!region || buffer.duration < region[0] + region[1]) return false;
  const source = a.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate * (.965 + Math.random() * .07);
  const level = a.createGain();
  level.gain.value = gain;
  const destination = !at && DIRECT.has(name) ? mixer.direct : spatial(at);
  source.connect(level).connect(destination);
  activeSamples++;
  if (at) activeSpatial++;
  source.onended = () => {
    activeSamples--;
    if (at) activeSpatial--;
    if (at && destination !== bus()) destination.disconnect();
  };
  const delay = name === 'hookLatch' ? .062 : name === 'hookMiss' ? .11 : 0;
  source.start(now + delay, region[0], region[1]);
  return true;
}

function stopCall() {
  if (!call) return;
  smooth(call.level, 0, .01);
  if (ctx.currentTime < call.until) call.source.stop(ctx.currentTime + .055);
  call = null;
  smooth(bus(), 1, .09);
}
export function callout(name, priority = 1) {
  const buffer = sampleBuffers.get(ANNOUNCER), clip = CALLS[name];
  if (!buffer || !clip || !masterVolume || !voiceVolume || ctx.state !== 'running') return false;
  const now = ctx.currentTime;
  if (call && now < call.until && priority < 4) return false;
  if (now - lastPlayed.get(name) < (priority >= 3 ? 2 : 7)) return false;
  stopCall();
  lastPlayed.set(name, now);
  const source = ctx.createBufferSource(), level = ctx.createGain();
  source.buffer = buffer;
  source.connect(level).connect(mixer.voice);
  level.gain.value = .82;
  const duration = clip[1];
  call = { source, level, until: now + duration + (priority < 2 ? 1.8 : .5) };
  smooth(bus(), 1 - .5 * voiceVolume, .04);
  bus().gain.setTargetAtTime(1, now + duration - .17, .16);
  source.start(now, clip[0], duration);
  return true;
}

function startFalls(at, i) {
  const panner = ctx.createPanner(), level = ctx.createGain();
  panner.panningModel = 'equalpower';
  panner.distanceModel = 'inverse';
  panner.refDistance = Math.max(4, at.width*.67);
  panner.rolloffFactor = 1.45;
  panner.setPosition(at.x,at.bottom+1,at.z);
  level.gain.value = 0;
  panner.connect(level).connect(mixer.bedGain);
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, 3);
  source.loop = true;
  source.playbackRate.value = .89+i*.17;
  for (const [hz, amount] of [[315,.4],[2350,.025]]) {
    const wash=ctx.createBiquadFilter(), mix=ctx.createGain();
    wash.type='lowpass';
    wash.frequency.value=hz;
    wash.Q.value=-2;
    mix.gain.value=amount;
    source.connect(wash).connect(mix).connect(panner);
  }
  falls.push({ at, panner, level, source });
  source.start(0,i*.77);
  smooth(level,.65,.22);
}

export function setArenaAudio(id, cascades) {
  if (!ctx || id === arena) return;
  arena = id;
  smooth(mixer.room, REFLECTIONS[id] || 0, .075);
  stopCall();
  lastPlayed.clear();
  for (const fall of falls) {
    smooth(fall.level,0,.075);
    fall.source.stop(ctx.currentTime+.5);
  }
  falls.length = 0;
  if (ctx.createPanner) cascades?.forEach(startFalls);
  if (bed) {
    smooth(bed.level, 0, .12);
    bed.source.stop(ctx.currentTime + .75);
    bed = null;
  }
  const ambience = AMBIENCE[id];
  if (!ambience) return;
  const [file, volume, rate = 1] = ambience;
  loadSampleFile('arcade/' + file + '.mp3').then(buffer => {
    if (arena !== id || !buffer || bed) return;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    level.gain.value = 0;
    source.connect(level).connect(mixer.bedGain);
    bed = { source, level };
    source.start();
    smooth(level, volume, .42);
  });
}

export function setSubmerged(active) {
  if (!mixer || active === underwater) return;
  underwater = active;
  const cutoff = mixer.surface.frequency;
  cutoff.cancelScheduledValues(ctx.currentTime);
  cutoff.setTargetAtTime(active ? 1050 : Math.min(21000, ctx.sampleRate * .47),
    ctx.currentTime, active ? .046 : .028);
}

let quiet = false;
export function setAudioPaused(paused) {
  if (!mixer || quiet === paused) return;
  quiet = paused;
  smooth(mixer.bedGain, paused ? 0 : 1, .075);
  if (paused) { stopCall(); setEquipmentAudio(); }
}

export function stepSound(wading, at = null) {
  if (wading) sfx('splashstep', at);
  else if (arena === 'oldwest') sfx('hoof', at);
  else if (arena === 'mycelium' || arena === 'canopy' || arena === 'fortress' || arena === 'olympus') sfx('grit', at);
  else sfx('shoe', at);
}

// Trigger on the closest pass, once per dart. Contacts play their own cue.
export function flyBy(p) {
  if (!ctx || p.heard || p.owner?.isPlayer) return;
  const dx = p.pos.x - listener.x;
  if (Math.abs(dx) > 2.65) return;
  const dy = p.pos.y - listener.y, dz = p.pos.z - listener.z;
  const d = dx * dx + dy * dy + dz * dz;
  if (d > 7 || d < .34 || dx * p.vel.x + dy * p.vel.y + dz * p.vel.z < 0) return;
  p.heard = true;
  sfx('whizz', p.pos);
}

export function audioStats() {
  return { state: ctx?.state, arena, activeSamples, activeSpatial,
    jetpack: motors.has('motor'), winch: motors.has('winch'), rail: motors.has('rail'), skis: motors.has('skis'),
    effects: sampleBuffers.has(SPRITE), calls: sampleBuffers.has(ANNOUNCER),
    ambience: !!bed, waterfalls:falls.length, underwater, cutoff: mixer?.surface.frequency.value,
    compression: mixer?.limiter.reduction || 0, musicRouted: !!mixer?.track,
    levels: mixer && { master: mixer.master.gain.value, effects: mixer.fx.gain.value,
      voice: mixer.voice.gain.value, music: mixer.music.gain.value } };
}

function blip({ freq = 440, end = freq, type = 'square', dur = 0.1, vol = 0.15, delay = 0 }) {
  try {
    const a = ac();
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(end, 1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    connectOutput(g);
    o.start(t); o.stop(t + dur + 0.02);
  } catch { /* audio blocked — fine */ }
}

function waveBreak() {
  try {
    const a = ac();
    const t = a.currentTime;
    const source = a.createBufferSource();
    source.buffer = noiseBuffer(a, 1);
    const hp = a.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 45;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1450;
    const g = a.createGain();
    g.gain.setValueAtTime(.12, t);
    g.gain.exponentialRampToValueAtTime(.001, t + .78);
    source.connect(hp).connect(lp).connect(g);
    connectOutput(g);
    source.start(t); source.stop(t + .81);
  } catch { /* audio blocked — fine */ }
}

// Inhale as the swimmer surfaces.
function airGasp() {
  try {
    const a = ac();
    const t = a.currentTime;
    const source = a.createBufferSource();
    source.buffer = noiseBuffer(a, 0.52);
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(330, t);
    hp.frequency.exponentialRampToValueAtTime(640, t + 0.28);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1250, t);
    lp.frequency.exponentialRampToValueAtTime(2650, t + 0.25);
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.07, t + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    source.connect(hp).connect(lp).connect(gain);
    connectOutput(gain);
    source.start(t);
    source.stop(t + 0.49);
  } catch { /* audio blocked — fine */ }
}

function sample(group, { vol = 0.12, rate = 1, delay = 0, alternate = false } = {}) {
  try {
    const a = ac();
    const files = SAMPLE_GROUPS[group];
    if (!files?.length) return;
    // Once the Atrium has warmed at least one variation, play from the ready
    // subset. Randomly choosing a cold sibling used to start a fetch/decode in
    // the middle of combat even though an equivalent sample was already ready.
    const readyFiles = files.filter(file => sampleBuffers.has(file));
    const candidates = readyFiles.length ? readyFiles : files;
    const index = alternate
      ? (sampleSequence.get(group) || 0)
      : Math.floor(Math.random() * candidates.length);
    const file = candidates[index % candidates.length];
    if (alternate) sampleSequence.set(group, index + 1);
    const buffer = sampleBuffers.get(file);
    if (!buffer) {
      // Keep the procedural layer audible now; this sample joins the existing
      // background queue and will be available on a later shot.
      loadSampleFile(file);
      return;
    }
    const source = a.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    const g = a.createGain();
    g.gain.value = vol;
    source.connect(g);
    connectOutput(g);
    source.start(a.currentTime + delay);
  } catch { /* audio blocked — fine */ }
}

function snap(freq, vol, delay = 0) {
  blip({ freq, end: freq * .32, dur: .026, vol, type: 'triangle', delay });
}

const SFX = {
  railLock: () => {
    snap(2170,.15); snap(1060,.14,.038);
    blip({freq:196,end:610,dur:.13,vol:.08,type:'triangle'});
  },
  railRelease: () => { snap(1370,.1); snap(2050,.07,.04); },
  railWarning: () => {
    for (const delay of [0,.18]) {
      blip({freq:470,end:440,dur:.135,vol:.16,type:'triangle',delay});
      blip({freq:701,end:660,dur:.12,vol:.07,type:'triangle',delay});
    }
  },
  railHit: () => {
    snap(760,.21); snap(2380,.12,.053);
    blip({freq:320,end:64,dur:.26,vol:.16,type:'triangle'});
  },
  hookFire: () => { snap(1640, .18); blip({ freq: 1120, end: 350, dur: .15, vol: .13, type: 'triangle' }); },
  hookLatch: () => { snap(2780, .17, .062); snap(810, .15, .074); },
  hookRelease: () => { snap(1960, .14); snap(930, .13, .044); },
  hookMiss: () => blip({ freq: 690, end: 140, dur: .2, vol: .09, type: 'triangle', delay: .11 }),
  ignition: () => { snap(1290, .14); snap(520, .18, .03); },
  blaster:  () => { snap(2470, .13);
                    blip({ freq: 980, end: 240, dur: 0.07, vol: 0.1, type: 'triangle' });
                    blip({ freq: 190, end: 95, dur: 0.08, vol: 0.07, type: 'sine' }); },
  scatter:  () => { snap(1680, .18); snap(2690, .11, .08);
                    blip({ freq: 180, end: 52, dur: 0.18, vol: 0.19, type: 'triangle' }); },
  pulsar:   () => { snap(2950, .11);
                    blip({ freq: 1250, end: 270, dur: 0.055, vol: 0.085, type: 'triangle' }); },
  zooka:    () => { snap(1480, .19);
                    blip({ freq: 230, end: 38, dur: 0.26, vol: 0.22, type: 'triangle' }); },
  hyper:    () => { snap(3160, .16);
                    blip({ freq: 2100, end: 180, dur: 0.15, vol: 0.14, type: 'triangle' }); },
  bolt:     () => { snap(2750, .17); snap(3430, .08, .045);
                    blip({ freq: 690, end: 105, dur: .16, vol: .15, type: 'triangle' }); },
  arcstrike:() => { snap(3300, .16); snap(1820, .12, .021); snap(3920, .075, .048);
                    blip({ freq: 350, end: 72, dur: .135, vol: .19, type: 'sine' }); },
  whomp:    () => { snap(1580, .19); snap(820, .16, .052);
                    blip({ freq: 120, end: 40, dur: 0.35, vol: 0.28, type: 'sine' });
                    blip({ freq: 300, end: 80, dur: 0.15, vol: 0.15, type: 'square' }); },
  disc:     () => { snap(2140, .14);
                    blip({ freq: 1100, end: 1600, dur: 0.12, vol: 0.07, type: 'triangle' }); },
  impact:   () => { snap(1630, .13); snap(370, .12, .008); },
  ricochet: () => { snap(3120, .12); snap(1940, .09, .027); },
  footstep: () => { snap(650 + Math.random()*90, .04);
                    blip({ freq: 105 + Math.random() * 24, end: 58, dur: 0.09, vol: 0.045, type: 'sine' }); },
  splashstep: () => sample('splashstep', { vol: 0.2, rate: 1, alternate: true }),
  gasp:     () => airGasp(),
  land:     () => { snap(490, .085); snap(630, .052, .032);
                    blip({ freq: 92, end: 38, dur: 0.18, vol: 0.11, type: 'sine' }); },
  equip:    () => { blip({ freq: 720, end: 480, dur: 0.045, vol: 0.045, type: 'square' });
                    blip({ freq: 260, end: 190, dur: 0.075, vol: 0.045, type: 'triangle', delay: 0.035 }); },
  dry:      () => { blip({ freq: 180, end: 120, dur: 0.045, vol: 0.065, type: 'square' });
                    blip({ freq: 95, end: 70, dur: 0.06, vol: 0.04, type: 'triangle', delay: 0.035 }); },
  coin:     () => { blip({ freq: 990, dur: 0.07, vol: 0.14, type: 'square' });
                    blip({ freq: 1320, dur: 0.18, vol: 0.14, type: 'square', delay: 0.07 }); },
  hit:      () => {
                    blip({ freq: 1400, end: 1000, dur: 0.05, vol: 0.07, type: 'triangle' }); },
  hurt:     () => blip({ freq: 200, end: 90, dur: 0.18, vol: 0.2, type: 'sawtooth' }),
  chomp:    () => sample('chomp', { vol: 1.275, rate: 1 }),
  gatorhit: () => { sample('impact', { vol: 0.13, rate: 0.72 });
                    snap(850, .09);
                    blip({ freq: 120, end: 55, dur: 0.16, vol: 0.14, type: 'sawtooth' }); },
  jump:     () => blip({ freq: 300, end: 500, dur: 0.1, vol: 0.06, type: 'triangle' }),
  boing:    () => blip({ freq: 180, end: 700, dur: 0.25, vol: 0.16, type: 'triangle' }),
  shieldup: () => { blip({ freq: 500, end: 900, dur: 0.14, vol: 0.13, type: 'sine' });
                    blip({ freq: 900, end: 1400, dur: 0.16, vol: 0.12, type: 'sine', delay: 0.1 }); },
  pickup:   () => { blip({ freq: 600, end: 900, dur: 0.08, vol: 0.12, type: 'triangle' });
                    blip({ freq: 900, end: 1200, dur: 0.08, vol: 0.12, type: 'triangle', delay: 0.07 }); },
  star:     () => { for (let i = 0; i < 4; i++) blip({ freq: 700 + i * 200, dur: 0.09, vol: 0.12, type: 'triangle', delay: i * 0.06 }); },
  powerup:  () => { for (let i = 0; i < 5; i++) blip({ freq: 400 + i * 180, dur: 0.12, vol: 0.14, type: 'square', delay: i * 0.08 }); },
  portal:   () => {
    snap(1560, .125);
    blip({ freq: 180, end: 1180, dur: 0.28, vol: 0.15, type: 'sine' });
    blip({ freq: 1320, end: 210, dur: 0.38, vol: 0.12, type: 'triangle', delay: 0.08 });
  },
  kill:     () => { blip({ freq: 500, end: 800, dur: 0.1, vol: 0.14 }); blip({ freq: 800, end: 1100, dur: 0.12, vol: 0.14, delay: 0.09 }); },
  death:    () => blip({ freq: 400, end: 60, dur: 0.48, vol: 0.17, type: 'triangle' }),
  siren:    () => {
    for (let i = 0; i < 4; i++) {
      blip({ freq: i % 2 ? 510 : 340, end: i % 2 ? 340 : 510, dur: 0.72,
        vol: 0.105, type: 'sawtooth', delay: i * 0.68 });
    }
  },
  wave:     () => {
    waveBreak();
    blip({ freq: 82, end: 34, dur: 0.78, vol: 0.18, type: 'sine' });
  },
  explode:  () => { sample('explosion', { vol: 0.33, rate: 0.84 });
                    blip({ freq: 150, end: 30, dur: 0.4, vol: 0.24, type: 'sine' });
                    blip({ freq: 90, end: 25, dur: 0.5, vol: 0.12, type: 'triangle', delay: 0.03 }); },
  thunder:  () => thunder(),
};

function noiseBuffer(a, seconds = 2) {
  const key = seconds;
  if (noiseBuffers.has(key)) return noiseBuffers.get(key);
  const buffer = a.createBuffer(1, Math.floor(a.sampleRate * seconds), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffers.set(key, buffer);
  return buffer;
}

function thunder() {
  try {
    const a = ac();
    const t = a.currentTime;
    const noise = a.createBufferSource();
    noise.buffer = noiseBuffer(a, 1.7);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + 1.55);
    const g = a.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.26, t + 0.045);
    g.gain.exponentialRampToValueAtTime(0.018, t + 1.65);
    noise.connect(lp).connect(g);
    connectOutput(g);
    noise.start(t);
    noise.stop(t + 1.75);

    blip({ freq: 58, end: 28, type: 'sine', dur: 1.25, vol: 0.18, delay: 0.03 });
    blip({ freq: 92, end: 38, type: 'sine', dur: 0.72, vol: 0.08, delay: 0.18 });
  } catch { /* audio blocked — fine */ }
}

export function setRainAmbience(level = 0) {
  const target = clamp(level);
  if ((!rainAmbience && !target) || rainAmbience?.target === target) return;
  try {
    const a = ac();
    if (!rainAmbience) {
      const source = a.createBufferSource();
      source.buffer = noiseBuffer(a, 3);
      source.loop = true;
      const hp = a.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 650;
      const lp = a.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const gain = a.createGain();
      gain.gain.value = 0.001;
      source.connect(hp).connect(lp).connect(gain).connect(mixer.bedGain);
      source.start();
      rainAmbience = { gain };
    }
    rainAmbience.target = target;
    const now = a.currentTime;
    rainAmbience.gain.gain.cancelScheduledValues(now);
    rainAmbience.gain.gain.setTargetAtTime(0.036 * target, now, 0.25);
  } catch { /* audio blocked — fine */ }
}

// Only run loops while the equipment is doing work.
const motors = new Map();
function drive(name, active) {
  const running = motors.get(name);
  if (!!running === active) return;
  const jet = name === 'motor', now = ctx.currentTime;
  if (!active) {
    const { source, rate, level } = running;
    rate.cancelScheduledValues(now);
    level.cancelScheduledValues(now);
    const decay = jet ? .069 : .024;
    rate.setTargetAtTime(rate.value * .43, now, decay * 1.65);
    level.setTargetAtTime(0, now, decay);
    source.stop(now + decay * 6);
    motors.delete(name);
    return;
  }

  const buffer = sampleBuffers.get(SPRITE);
  const [start, duration] = EFFECTS[name];
  const gain = ctx.createGain();
  let source, rate, volume, speed;
  if (buffer && buffer.duration >= start + duration) {
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = start + duration;
    rate = source.playbackRate;
    speed = 1;
    volume = jet ? .31 : .36;
  } else {
    source = ctx.createOscillator();
    source.type = 'triangle';
    rate = source.frequency;
    speed = jet ? 170 : 357;
    volume = jet ? .16 : .06;
  }
  const when = now + (jet ? 0 : .075);
  rate.setValueAtTime(speed * (jet ? .52 : .76), when);
  rate.setTargetAtTime(speed, when, jet ? .083 : .059);
  const level = gain.gain;
  level.value = 0;
  level.setTargetAtTime(volume, when, .022);
  source.connect(gain).connect(bus());
  source.onended = () => gain.disconnect();
  if (source.buffer) source.start(when, start);
  else source.start(when);
  motors.set(name, { source, rate, level });
  if (jet) sfx('ignition');
}

// Low electric whir with a pulse at each pair of rail joints.
function railMotor(speed) {
  const now = ctx.currentTime;
  let motor = motors.get('rail');
  if (!speed) {
    if (!motor) return;
    motor.level.setTargetAtTime(0,now,.025);
    motor.source.stop(now+.15);
    motor.pulse.stop(now+.15);
    motors.delete('rail');
    return;
  }
  if (!motor) {
    const source = ctx.createOscillator(), pulse = ctx.createOscillator();
    const gain = ctx.createGain(), depth = ctx.createGain(), envelope = ctx.createGain();
    source.type = 'triangle';
    gain.gain.value = .052;
    depth.gain.value = .023;
    envelope.gain.value = 0;
    pulse.connect(depth).connect(gain.gain);
    source.connect(gain).connect(envelope).connect(bus());
    source.onended = () => envelope.disconnect();
    envelope.gain.setTargetAtTime(1,now,.042);
    source.start(); pulse.start();
    motor = { source,pulse,level:envelope.gain,speed:0 };
    motors.set('rail',motor);
  }
  if (Math.abs(motor.speed-speed)<.15) return;
  motor.speed = speed;
  motor.source.frequency.setTargetAtTime(58+speed*5,now,.09);
  motor.pulse.frequency.setTargetAtTime(speed/1.8,now,.09);
}

function skiGlide(speed) {
  const now = ctx.currentTime;
  let skis = motors.get('skis');
  if (speed < 1) {
    if (!skis) return;
    skis.level.setTargetAtTime(0,now,.04);
    skis.source.stop(now+.24);
    motors.delete('skis');
    return;
  }
  if (!skis) {
    const source = ctx.createBufferSource(), edge = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noiseBuffer(ctx,1.7);
    source.loop = true;
    edge.type = 'bandpass';
    edge.Q.value = .66;
    gain.gain.value = 0;
    source.connect(edge).connect(gain).connect(bus());
    source.onended = () => gain.disconnect();
    source.start();
    skis = { source, level:gain.gain, frequency:edge.frequency, speed:0 };
    motors.set('skis',skis);
  }
  if (Math.abs(skis.speed-speed)<.25) return;
  skis.speed = speed;
  const pace = Math.min(1,speed/25);
  skis.frequency.setTargetAtTime(670+pace*2260,now,.09);
  skis.level.setTargetAtTime(.12*pace,now,.06);
}

export function setEquipmentAudio(thrust = false, reeling = false, grindSpeed = 0, skiSpeed = 0) {
  if (!mixer) return;
  const audible = !quiet && ctx.state === 'running' && masterVolume > 0 && effectsVolume > 0;
  drive('motor', audible && thrust);
  drive('winch', audible && reeling);
  railMotor(audible ? grindSpeed : 0);
  skiGlide(audible && !grindSpeed ? skiSpeed : 0);
}

// The Whomper's ratchet speeds up as the spring loads.
export function startWhomperWarmup(at = null, duration = 3, startProgress = 0) {
  try {
    const a = ac();
    const t = a.currentTime;
    const riseTime = Math.max(0.2, duration);
    const progress = Math.max(0, Math.min(0.98, startProgress));
    const ramped = (from, to) => from * Math.pow(to / from, progress);
    const output = a.createGain();
    output.gain.setValueAtTime(0.001, t);
    output.gain.exponentialRampToValueAtTime(0.035 + progress * 0.07, t + 0.08);
    output.gain.exponentialRampToValueAtTime(0.115, t + riseTime * 0.94);
    output.gain.exponentialRampToValueAtTime(0.001, t + riseTime + 0.08);

    output.connect(spatial(at));

    const low = a.createOscillator();
    low.type = 'triangle';
    low.frequency.setValueAtTime(ramped(82, 720), t);
    low.frequency.exponentialRampToValueAtTime(720, t + riseTime);
    const lowGain = a.createGain();
    lowGain.gain.value = 0.42;
    low.connect(lowGain).connect(output);

    const high = a.createOscillator();
    high.type = 'sine';
    high.frequency.setValueAtTime(ramped(210, 1680), t);
    high.frequency.exponentialRampToValueAtTime(1680, t + riseTime);
    const highGain = a.createGain();
    highGain.gain.value = 0.24;
    high.connect(highGain).connect(output);

    const pawl = a.createOscillator();
    pawl.type = 'triangle';
    const click = a.createGain();
    click.gain.value = 0;
    pawl.connect(click).connect(output);
    for (let dt = .045; dt < riseTime; ) {
      const tension = progress + (1 - progress) * dt / riseTime;
      const when = t + dt;
      pawl.frequency.setValueAtTime(1530 + 880 * tension, when);
      pawl.frequency.exponentialRampToValueAtTime(420, when + .023);
      click.gain.setValueAtTime(0, when);
      click.gain.linearRampToValueAtTime(1, when + .001);
      click.gain.exponentialRampToValueAtTime(.001, when + .029);
      dt += .305 - .232 * tension;
    }
    low.start(t); high.start(t); pawl.start(t);
    const naturalStop = t + riseTime + 0.12;
    low.stop(naturalStop); high.stop(naturalStop); pawl.stop(naturalStop);

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      try {
        const now = a.currentTime;
        output.gain.cancelScheduledValues(now);
        output.gain.setTargetAtTime(0.001, now, 0.025);
        low.stop(now + 0.09);
        high.stop(now + 0.09);
        pawl.stop(now + 0.09);
      } catch { /* source already ended */ }
    };
  } catch {
    return () => {};
  }
}


const FALLBACK = { shoe: 'footstep', grit: 'footstep', hoof: 'footstep',
  parasite: 'hyper', loophole: 'zooka', refractor: 'hyper', pin: 'boing', tap: 'dry' };

export function sfx(name, at = null) {
  if (!masterVolume || !effectsVolume || !ctx || ctx.state !== 'running') return;
  if (at) {
    const d = distanceSq(at);
    if (!Number.isFinite(d) || d > 90 * 90 || (activeSpatial >= 12 && d > 15 * 15) ||
      (d > 32 * 32 && (name === 'impact' || name === 'ricochet')) || activeSpatial >= 20) return;
  }
  try {
    if (MIX[name] && playClip(name, at, MIX[name], 1)) return;
    const fn = SFX[FALLBACK[name] || name];
    if (fn) {
      output = spatial(at);
      fn();
    }
  } catch { /* A suspended audio device must not interrupt play. */ }
  finally { output = null; }
}
