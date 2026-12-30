// Check the live audio graph in a disposable Chrome profile.
import { enterPortal } from './atrium.mjs';
import { ARENA_THEMES, SHARED_MUSIC } from '../src/soundtrack.js';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(14000);
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    const samples = new Float32Array(2048);
    AudioNode.prototype.connect = function(dest, ...args) {
      if (dest === this.context.destination) {
        const meter = this.context.createAnalyser();
        connect.call(this, meter);
        window.peak = () => {
          meter.getFloatTimeDomainData(samples);
          let value = 0;
          for (const sample of samples) value = Math.max(value, Math.abs(sample));
          return value;
        };
      }
      return connect.call(this, dest, ...args);
    };
    window.Audio = class extends Audio {
      constructor(...args) { super(...args); window.soundtrack = this; }
    };
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__audio);
  const clips = await page.evaluate(async () => {
    const { EFFECTS, CALLS } = await import('./src/audio-cues.js');
    const { WEAPONS } = await import('./src/weapons.js');
    const decoder = new OfflineAudioContext(1, 1, 44100);
    let total = 0;
    for (const [file, cues] of [['effects', EFFECTS], ['calls', CALLS]]) {
      const encoded = await fetch('assets/sfx/arcade/' + file + '.mp3');
      const buffer = await decoder.decodeAudioData(await encoded.arrayBuffer());
      const pcm = buffer.getChannelData(0);
      let end = 0;
      for (const [name, [start, length]] of Object.entries(cues)) {
        if (start < end || start + length > buffer.duration) throw Error(name + ' clip bounds');
        end = start + length;
        let peak = 0;
        for (let i = Math.ceil(start * buffer.sampleRate); i < end * buffer.sampleRate; i++)
          peak = Math.max(peak, Math.abs(pcm[i]));
        if (peak < .05) throw Error(name + ' silent');
        total++;
      }
    }
    for (const { sound, rof } of Object.values(WEAPONS)) {
      const bank = Object.entries(EFFECTS).filter(([key]) => key.replace(/\d+$/, '') === sound);
      if (!bank.length || bank.some(([, [, length]]) => length / .965 >= 1 / rof))
        throw Error(sound + ' missing or too long for firing interval');
    }
    return total;
  });
  console.log(clips, 'clips decoded with all blasters within their firing interval');
  await page.click('#pauseprefs');
  const values = () => page.evaluate(() =>
    [volumeslider.value, effectsslider.value, voiceslider.value, musicslider.value]);
  assert.deepEqual(await values(), ['100', '85', '75', '100']);
  await page.fill('#effectsslider', '0');
  await page.fill('#voiceslider', '0');
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.__audio);
  assert.deepEqual(await values(), ['100', '0', '0', '100']);
  await enterPortal(page, 'pinball');
  await page.waitForFunction(() => __audio().musicRouted && soundtrack.currentTime > .25 && peak() > .01);
  async function finishTrack(name) {
    await page.evaluate(() => { soundtrack.currentTime = soundtrack.duration - .25; });
    await page.waitForFunction(title => tracktitle.textContent !== title && !soundtrack.paused &&
      soundtrack.currentTime > .25 && peak() > .01, name);
  }
  const played = new Set();
  while (played.size < SHARED_MUSIC.length) {
    const [name, src] = await page.evaluate(() => [tracktitle.textContent, soundtrack.currentSrc]);
    assert.ok(!played.has(name), 'Early repeat: ' + name);
    played.add(name);
    const track = SHARED_MUSIC.find(t => t.title === name);
    assert.ok(track, 'Unexpected track on Pinball Panic: ' + name);
    assert.equal(src, new URL(track.src, url).href);
    await finishTrack(name);
  }
  console.log('Shared music rotation and reshuffle OK', [...played].join(' → '));
  for (const [arena, theme] of Object.entries(ARENA_THEMES)) {
    await page.evaluate(id => __start(id, 'ffa'), arena);
    await page.waitForFunction(title => tracktitle.textContent === title && !soundtrack.paused &&
      soundtrack.currentTime > .25 && peak() > .01, theme.title);
    assert.equal(await page.evaluate(() => soundtrack.currentSrc), new URL(theme.src, url).href);
    await finishTrack(theme.title);
    const next = await page.textContent('#tracktitle');
    assert.ok(played.has(next), 'Expected shared music after ' + theme.title);
    console.log(arena, theme.title, '→', next);
  }
  await page.evaluate(() => document.exitPointerLock());
  await page.click('#pauseprefs');
  await page.fill('#musicslider', '0');
  await page.waitForFunction(() => __audio().levels.music < .0001 && peak() < .0001);
  await page.fill('#effectsslider', '50');
  await page.waitForFunction(() => Math.abs(__audio().levels.effects - .25) < .001);
  await page.evaluate(async () => (await import('./src/audio.js')).sfx('scatter'));
  await page.waitForFunction(() => peak() > .01);
  await page.fill('#voiceslider', '75');
  await page.fill('#musicslider', '100');
  await page.waitForFunction(() => __audio().levels.voice > .74 && __audio().levels.music > .45);
  await page.fill('#volumeslider', '0');
  await page.waitForFunction(() => __audio().levels.master < .0001 && peak() < .0001);
  await page.fill('#volumeslider', '100');
  await page.waitForFunction(() => peak() > .01);
  await page.click('#quitbtn');
  await page.waitForFunction(() => __game()?.atrium && maploading.hidden && soundtrack.paused && __audio().levels.music < .0001);
  console.log('Independent effects, voice, music, master mute and return to Atrium OK');
  // Meter a separate graph so the music and arena bed can't mask silent motors.
  await page.evaluate(async () => {
    const a = window.gear = await import('./src/audio.js?gear');
    a.setEffectsVolume(.85);
    await a.warmAudioSamplesInBackground();
    if (!a.audioStats().effects) throw Error('Equipment bank did not load');
  });
  for (const jet of [true, false]) {
    await page.evaluate(jet => gear.setEquipmentAudio(jet, !jet), jet);
    await page.waitForTimeout(jet ? 2200 : 1100);
    await page.waitForFunction(() => peak() > .025);
    await page.evaluate(() => gear.setEquipmentAudio());
    await page.waitForTimeout(550);
    assert.ok(await page.evaluate(() => peak() < .001));
  }
  console.log('Jetpack and winch loops remain audible past the loop point and fade on release');
  await page.evaluate(() => gear.setEquipmentAudio(false,false,0,20));
  await page.waitForFunction(() => gear.audioStats().skis && peak()>.004);
  await page.evaluate(() => gear.setEquipmentAudio(false,false,18,20));
  assert.ok(await page.evaluate(() => !gear.audioStats().skis && gear.audioStats().rail));
  await page.evaluate(() => gear.setEquipmentAudio());
  await page.waitForTimeout(550);
  assert.ok(await page.evaluate(() => peak() < .001));
  // Simulate a failed clip download. Keep triggers distinct from weather.
  await page.route('**/assets/sfx/arcade/effects.mp3', route => route.abort());
  await page.evaluate(async () => {
    const cold = await import('./src/audio.js?cold');
    const { WEAPONS } = await import('./src/weapons.js');
    await cold.warmAudioSamplesInBackground();
    if (cold.audioStats().effects) throw Error('Expected an unavailable clip bank');
    const proto = AudioScheduledSourceNode.prototype;
    const original = proto.start;
    const starts = [];
    proto.start = function(...args) {
      starts.push(this);
      return original.apply(this, args);
    };
    try {
      for (const cue of [...Object.values(WEAPONS).map(w => w.sound), 'impact', 'ricochet', 'arcstrike',
        'hookFire', 'hookLatch', 'hookRelease', 'hookMiss', 'ignition']) {
        starts.length = 0;
        cold.sfx(cue);
        if (!starts.length || starts.some(source => !(source instanceof OscillatorNode)))
          throw Error(cue + ' has missing or noisy fallback');
      }
      cold.setEquipmentAudio(true, true);
      if (!cold.audioStats().jetpack || !cold.audioStats().winch) throw Error('Missing motor fallback');
      cold.setAudioPaused(true);
      if (cold.audioStats().jetpack || cold.audioStats().winch) throw Error('Motor kept running during pause');
    } finally { proto.start = original; }
  });
  assert.deepEqual(errors, []);
  console.log('All blasters and contacts play without samples or noise buffers');
} finally {
  await browser.close();
}
