// Mouse delivery and rendering in Chrome. Display scanout is outside this test.
import { enterPortal } from './atrium.mjs';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
const maps = process.argv.slice(2);
const seconds = Number(process.env.NERF_TEST_SECONDS || 8);
assert.ok(seconds >= 2 && seconds < 300);
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio'] });
const errors = [];
try {
  const page = await browser.newPage({
    viewport:{ width:1512, height:900 }, deviceScaleFactor:2, serviceWorkers:'block',
  });
  page.on('pageerror', e => errors.push(e.message));
  const session = await page.context().newCDPSession(page);
  await page.goto(base.href, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.__start);
  await enterPortal(page, 'pinball');
  await page.waitForFunction(() => __game()?.mapDef?.id === 'pinball' && maploading.hidden);
  for (const id of maps.length ? maps : ['pinball', 'fortress']) {
    if (!await page.evaluate(key => key === __game().mapDef.id, id)) {
      await page.evaluate(key => __start(key,'ffa'), id);
      await page.waitForFunction(key => __game()?.mapDef?.id === key && maploading.hidden, id);
    }
    if (!await page.evaluate(() => document.pointerLockElement?.id === 'game')) await page.mouse.click(750,450);
    await page.waitForFunction(() => !!document.pointerLockElement && !__game().paused);
    await page.waitForTimeout(650);
    await page.evaluate(() => {
      const {player, world} = __game();
      const start = performance.now(), before = __perf().queue;
      const samples = { pointerrawupdate:[], mousemove:[] };
      let aimChecks = 0, misaligned = 0;
      function measure(event) {
        if (!event.movementX && !event.movementY) return;
        samples[event.type].push(performance.now() - event.timeStamp);
        if (!player.alive || world.escher) return;
        aimChecks++;
        // Three wraps Euler angles after rotating the camera for recoil.
        const delta = player.yaw - player.camera.rotation.y;
        if (Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) > .00001) misaligned++;
      }
      for (const type in samples) document.addEventListener(type, measure);
      window.finishMeasurement = () => {
        const elapsed = (performance.now() - start) / 1000;
        for (const type in samples) document.removeEventListener(type, measure);
        const {queue, p95FrameMs, p95WorkMs, pixelRatio, visualTier} = __perf();
        const median = values => values.length ? +values.sort((a,b) => a-b)[values.length>>1].toFixed(2) : null;
        return {
          fps: +((queue.submitted-before.submitted)/elapsed).toFixed(1),
          skipped:queue.skipped-before.skipped, p95FrameMs, p95WorkMs, pixelRatio, visualTier,
          rawMs:median(samples.pointerrawupdate), mousemoveMs:median(samples.mousemove), aimChecks, misaligned,
        };
      };
    });
    const start = Date.now();
    const move = setInterval(() => {
      const t = Date.now()-start;
      session.send('Input.dispatchMouseEvent', {
        type:'mouseMoved', x:750+Math.round(165*Math.sin(t*.0025)),
        y:447+Math.round(11*Math.sin(t*.0035)), timestamp:Date.now()/1000,
      }).catch(e => errors.push(e.message));
    }, 5);
    try { await page.waitForTimeout(1000*seconds); }
    finally { clearInterval(move); }
    const result = await page.evaluate(() => window.finishMeasurement());
    console.log(id, JSON.stringify(result));
    if (id !== 'prism') assert.ok(result.aimChecks > 20);
    assert.equal(result.misaligned, 0);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
