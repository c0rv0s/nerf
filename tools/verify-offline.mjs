// Start from an empty Chrome profile. No origin storage outside this test is touched.
import { enterPortal } from './atrium.mjs';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width:1120, height:682 } });
  const errors = [], failed = [];
  await page.addInitScript(() => {
    window.Audio = class extends Audio {
      constructor(...args) { super(...args); window.soundtrack = this; }
    };
  });
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', r => {
    if (/\/(src|textures|assets|music)\//.test(r.url())) failed.push([r.url(),r.failure()?.errorText].join(' '));
  });
  await page.goto(base.href, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => navigator.serviceWorker?.controller);
  const installed = await page.evaluate(async () => {
    const key = (await caches.keys()).find(k => k.endsWith('-core'));
    return (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname);
  });
  assert.ok(installed.includes('/assets/vendor/three-r187.js'));
  assert.ok(installed.includes('/src/arena-outfits.js'));
  assert.ok(installed.includes('/src/soundtrack.js'));
  assert.ok(installed.includes('/textures/pinball-grandstand.webp'));
  assert.deepEqual(installed.filter(path => path.startsWith('/music/')), ['/music/track1.mp3']);
  for (const id of ['afterhours','powderkeg'])
    assert.ok(installed.includes('/assets/arenas/'+id+'.webp'));
  console.log(installed.length, 'core assets installed');
  await page.context().setOffline(true);
  await page.goto(base.href+'?source=pwa', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.__start);
  await page.waitForFunction(() => {
    const g = window.__game?.();
    if (!g?.atrium || !maploading.hidden) return false;
    const views = [];
    g.scene.traverse(node => {
      const uniforms = node.material?.uniforms;
      if (uniforms?.uSign && uniforms?.uView) views.push(uniforms.uView.value.image);
    });
    return views.length === g.world.portals.length + 1 && views.every(img => img?.naturalWidth);
  });
  await enterPortal(page, 'pinball');
  await page.waitForFunction(() => window.__game()?.mapDef?.id === 'pinball' && maploading.hidden && !__game().paused);
  await page.mouse.down();
  await page.waitForTimeout(750);
  await page.mouse.up();
  await page.waitForFunction(() => soundtrack?.currentTime > .1 || soundtrack?.error, null, {timeout: 3500});
  const report = await page.evaluate(() => ({ sound:__audio(), weapons:__game().player.weapon,
    music: soundtrack.currentTime, trackError: soundtrack.error?.code,
    arena:__game().mapDef.name, time:__game().timeLeft, draws:__bench(0).drawCalls }));
  console.log(report);
  assert.ok(report.sound.effects && report.sound.calls && report.sound.ambience);
  assert.ok(report.music > .1 && !report.trackError, 'offline music playback');
  await page.evaluate(() => { soundtrack.currentTime = 12; });
  await page.waitForFunction(() => !soundtrack.seeking && soundtrack.currentTime > 12.1);
  const ranges = await page.evaluate(async () => {
    const results = [];
    for (const range of ['bytes=12-43', 'bytes=-25', 'bytes=999999999-']) {
      const r = await fetch('./music/track1.mp3', {headers: {Range: range}});
      results.push([r.status, (await r.arrayBuffer()).byteLength]);
    }
    return results;
  });
  assert.deepEqual(ranges, [[206,32], [206,25], [416,0]]);
  assert.ok(report.draws > 10 && report.time > 0);
  async function visit(id, query='') {
    await page.goto(base.href+query, { waitUntil:'domcontentloaded' });
    await enterPortal(page,id);
    // Finish background requests before navigating away.
    await page.evaluate(async()=> (await import('./src/audio.js')).warmAudioSamplesInBackground());
    await page.waitForFunction(() => soundtrack.currentTime > .1 && !soundtrack.error);
    if (await page.evaluate(() => navigator.onLine)) {
      // Chrome can suspend a long stream before reading the final bytes.
      await page.evaluate(() => { soundtrack.currentTime = soundtrack.duration * .65; });
      await page.waitForFunction(() => !soundtrack.seeking && soundtrack.buffered.length &&
        soundtrack.buffered.end(soundtrack.buffered.length - 1) >= soundtrack.duration - .1);
    } else {
      assert.equal(await page.textContent('#tracktitle'), 'Foam Dart Rumble');
    }
  }
  for (const id of ['afterhours','powderkeg','oldwest']) {
    // Red Rock textures cache on the first visit.
    if (id==='oldwest') {
      await page.context().setOffline(false);
      await visit(id);
      await page.waitForFunction(async()=>!!(await caches.match('/textures/horse-coat.webp')));
      await page.context().setOffline(true);
    }
    await visit(id,'?source=pwa');
    await page.waitForFunction(()=>__audio().effects && __audio().ambience);
    const ready=await page.evaluate(id=>{
      const {characters}=__game();
      return characters.length===8 && __bench(0).drawCalls>10 && characters.every(ch=>{
        if(ch.isPlayer)return true;
        const rig=ch.mesh.runner;
        return rig.body.name===ch.design && !!rig.horse===(id==='oldwest') && rig.skis===(id==='powderkeg');
      });
    },id);
    assert.ok(ready,id+' offline gate');
    console.log('Offline roster OK',id);
  }
  assert.deepEqual([...new Set(failed)], []);
  assert.deepEqual(errors, []);
  console.log('Offline Atrium, previews, match, music playback and seeking OK');
} finally {
  await browser.close();
}
