// Start from an empty Chrome profile. No origin storage outside this test is touched.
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
    if (/\/(src|textures|assets|music)\//.test(r.url())) failed.push(r.url());
  });
  await page.goto(base.href, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => navigator.serviceWorker?.controller);
  const installed = await page.evaluate(async () => {
    const key = (await caches.keys()).find(k => k.endsWith('-core'));
    return (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname);
  });
  assert.ok(installed.includes('/assets/vendor/three-r187.js'));
  assert.ok(installed.includes('/textures/pinball-grandstand.webp'));
  assert.ok(installed.includes('/music/track1.mp3'));
  console.log(installed.length, 'shell and Quick Play assets installed');
  await page.context().setOffline(true);
  await page.goto(base.href+'?source=pwa', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.__start);
  await page.click('#choose');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#maps img')).every(img => img.naturalWidth));
  await page.click('#back');
  await page.click('#quick');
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
  assert.deepEqual([...new Set(failed)], []);
  assert.deepEqual(errors, []);
  console.log('Offline menu, previews, match, music playback and seeking OK');
} finally {
  await browser.close();
}
