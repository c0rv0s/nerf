// NERF_TEST_URL=http://127.0.0.1:3000 node tools/measure-performance.mjs arena canopy
// Set REFERENCE_URL to alternate with a second local build and check replay parity.
// Frame throughput includes GPU drain. Simulation times exclude rendering.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.NERF_TEST_URL || 'http://127.0.0.1:3000';
const reference = process.env.REFERENCE_URL;
const maps = process.argv.slice(2);
if (!maps.length) maps.push('arena','canopy','mycelium','city','reef','olympus');
const frames = Number(process.env.FRAMES || 600);
const seconds = Number(process.env.DURATION || 120);
const seed = Number(process.env.SEED ?? 773);
const mode = process.env.NERF_TEST_MODE || 'ffa';
const probes = process.env.PROBES === '1';
const batch = Number(process.env.BATCH || 16);
const views = Number(process.env.VIEWS || 0);
const quality = process.env.QUALITY || 'high';
assert.ok(['ffa','tdm'].includes(mode) && Number.isSafeInteger(seed));
assert.ok(Number.isSafeInteger(views) && views >= 0 && views < 1800);
assert.ok(Number.isSafeInteger(batch) && batch > 0);
assert.ok(Number.isSafeInteger(frames) && frames >= 30);
assert.ok(seconds > 0 && seconds + .016*frames < 295);
const launch = () => chromium.launch({ channel:'chrome', args:['--mute-audio'] });
const browser = await launch();
let referenceBrowser;

async function prepare(url, driver = browser) {
  const base = new URL(url);
  assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
  base.searchParams.set('quality', quality);
  const compact = views && quality !== 'high';
  const page = await driver.newPage({
    viewport:compact ? {width:640,height:360} : {width:1512,height:900},
    deviceScaleFactor:compact ? 1 : 2, serviceWorkers:'block',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = undefined;
    window.seedMatch = seed => {
      Math.random = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
    };
    seedMatch(882);
  });
  // UUIDs and pitch variation consume different numbers of random values
  // when meshes or decoded samples are cached. Isolate both from gameplay.
  await page.route(/\/(assets\/vendor\/three-r187|src\/audio)\.js(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const initial = route.request().url().includes('/src/audio.js') ? 1356 : 43;
    const header = `const Math=Object.create(globalThis.Math);
      let testSeed=${initial};
      Math.random=()=>((testSeed=Math.imul(1664525,testSeed)+1013904223>>>0)/4294967296);\n`;
    await route.fulfill({ response, body:header + await response.text() });
  });
  // Expose the production functions in this test page only.
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    const body = await response.text() + '\nwindow.replay = { step, renderFrame, glow, stop: () => renderer.setAnimationLoop(null) };';
    await route.fulfill({response,body});
  });
  await page.goto(base.href,{ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.()?.player && maploading.hidden);
  // A pointer-lock or animation callback between load and replay would add
  // a variable-length physics tick before the first fixed input.
  await page.evaluate(() => replay.stop());
  return {page, errors};
}

// Read the finished framebuffer on a separate run. Readback stalls the GPU.
async function captureViews(page) {
  return page.evaluate(async ({views,seed,quality}) => {
    if (__perf().graphicsMode !== quality) throw Error('Unexpected graphics mode');
    const {world,player} = __game(), camera = player.camera;
    const gl = document.querySelector('#game').getContext('webgl2');
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(4*width*height);
    const target = camera.position.clone(), results = [];
    seedMatch(seed);
    let clock = 60000;
    performance.now = () => clock;
    try {
      for (let i=0; i<views; i++) {
        __step(.16);
        clock += 160;
        const wp = world.waypoints, spawns = world.spawns.ffa;
        camera.position.copy(i%2 && spawns.length ? spawns[(i*13>>1)%spawns.length] : wp[i*13%wp.length].pos);
        camera.position.y += 1.55 + (i%4===0 ? 3.25 : 0);
        target.copy(wp[(i*7+30)%wp.length].pos);
        target.y += 1.5;
        camera.lookAt(target);
        camera.updateMatrixWorld(true);
        const {drawCalls,triangles} = __bench(0);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if (gl.getError()) throw Error('WebGL readback failed');
        const hash = await crypto.subtle.digest('SHA-256',pixels);
        results.push({drawCalls,triangles,rgba:btoa(String.fromCharCode(...new Uint8Array(hash)))});
      }
    } finally {
      delete performance.now;
    }
    return {width,height,results};
  }, {views,seed,quality});
}

async function play({page,errors}, id) {
  await page.bringToFront();
  const loadMs = await page.evaluate(async ({id,mode}) => {
    seedMatch(535);
    const t = performance.now();
    await __start(id,mode);
    if (__game().mapDef?.id !== id) throw Error('Failed to enter '+id);
    __game().paused = true;
    while (!maploading.hidden) await new Promise(requestAnimationFrame);
    return Math.round(performance.now()-t);
  }, {id,mode});
  if (views) {
    const captures = await captureViews(page);
    assert.deepEqual(errors,[]);
    return {id,mode,seed,quality,...captures};
  }
  const result = await page.evaluate(async ({frames,seconds,probes,batch,seed}) => {
    const g = __game(), {world, player} = g;
    const {hasLOS, pointHitsWorld, findPath} = await import('/src/engine.js');
    const bot = g.characters.find(c => c._evasionWaypoint);
    const wp = world.waypoints;
    const gl = document.querySelector('#game').getContext('webgl2');
    const pixel = new Uint8Array(4);
    const drain = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    const now = performance.now.bind(performance);
    const round = n => +n.toFixed(3);
    const { drawCalls, triangles, pixelRatio, shadows, contacts, postprocessing } = __bench(1);
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const samples = postprocessing ? replay.glow.sceneTarget.samples : gl.getParameter(gl.SAMPLES);
    const quality = {width,height,pixelRatio,samples,shadows,contacts,postprocessing};
    const bench = { drawCalls, triangles, ...quality };
    const time = (n,fn) => {
      const t = now();
      let sum = 0;
      for (let i=0; i<n; i++) sum += fn(i);
      return [round((now()-t)*1000/n),sum];
    };
    const test = (n,fn) => {
      time(Math.min(n,24),fn);
      const runs = Array.from({length:3},()=>time(n,fn)).sort((a,b)=>a[0]-b[0]);
      return runs[1];
    };
    drain();
    const us = {};
    if (probes && bot && wp.length) {
      const at = i => wp[i%wp.length].pos;
      const rays = Array.from({length:256}, (_,i) => {
        const eye = at(i*23+2).clone(), goal = at(i*17+9).clone();
        eye.y += 1.5;
        goal.y += 1.4;
        return [eye,goal];
      });
      us.escape = test(48, i => bot._evasionWaypoint((i*37)%wp.length,player));
      us.path = test(8000, i => findPath(world,(i*13)%wp.length,(i*17+7)%wp.length)?.length || 0);
      us.sight = test(5000, i => hasLOS(...rays[i%256],world));
      us.hit = test(30000, i => pointHitsWorld(rays[i%256][0],.13,world));
      us.footing = test(8000, i => bot._hasWalkableSupportAt(at(i).x,at(i).z,at(i).y));
    }
    seedMatch(seed);
    let clock = 600000;
    performance.now = () => clock;
    const advance = i => {
      if (i % 15 === 0) {
        const k = i / 15;
        player.keys.KeyW = k%16<8;
        player.keys.KeyD = k%16>=6 && k%16<12;
        if (k%11===2) player.wantJump = true;
        if (k%10===1) player.yaw += .707;
        player.firing = k%6!==1;
      }
      replay.step(.016);
      clock += 16;
    };
    const summary = samples => {
      samples.sort((a,b)=>a-b);
      return {
        p95:round(samples[Math.floor(samples.length*.95)]),
        p999:round(samples[Math.floor(samples.length*.999)]),
        max:round(samples.at(-1)),
        over60Hz:samples.filter(ms=>ms>1000/60).length,
        over90Hz:samples.filter(ms=>ms>1000/90).length,
      };
    };
    const submit = [], ticks = [], snapshots = [];
    const capture = () => snapshots.push([
      g.timeLeft, g.characters.map(c=>[
        c.design,c.team,...c.pos.toArray(),...c.vel.toArray(),c.weapon,{...c.ammo},
        c.hp,c.alive,c.kills,c.deaths,c.score,
      ]),
      g.projectiles.projectiles.map(p=>[p.shotGroup.weaponId,...p.pos.toArray(),...p.vel.toArray(),p.life,p.bounced]),
      g.pickups.items.map(p=>[p.active,p.timer,p.ttl]),
    ]);
    capture();
    let frameMs, simUs;
    try {
      g.paused = false;
      const start = now();
      for (let i=0;i<frames;i++) {
        const t = now();
        advance(i);
        replay.renderFrame(.016);
        submit.push(now()-t);
        if (i%60===0 || i===frames-1) capture();
        // Bound the GPU backlog. Count the drain in total throughput only.
        if ((i+1)%batch===0 || i===frames-1) drain();
      }
      frameMs = round((now()-start)/frames);
      const count = Math.ceil(seconds/.016);
      const simulationStart = now();
      for (let i=0;i<count;i++) {
        const t = now();
        advance(i+frames);
        ticks.push(now()-t);
        if (i%60===0 || i===count-1) capture();
      }
      simUs = round(1000*(now()-simulationStart)/count);
    } finally {
      delete performance.now;
      g.paused = true;
    }
    if (g.over || g.timeLeft <= 0) throw Error('Match ended during replay');
    return { frameMs, simUs, frames, batch, steps:ticks.length, submitMs:summary(submit),
      stepMs:summary(ticks), us, snapshots, bench, error:gl.getError() };
  }, {frames,seconds,probes,batch,seed});
  assert.equal(result.error,0);
  assert.deepEqual(errors,[]);
  const { snapshots, ...stats } = result;
  const state = createHash('sha256').update(JSON.stringify(snapshots)).digest('hex');
  return {id,mode,seed,loadMs,...stats,state,checkpoints:snapshots.length};
}

try {
  const working = await prepare(base);
  // Solar Flare can differ by one color level between tabs of the same build.
  if (reference && views) referenceBrowser = await launch();
  const original = reference && await prepare(reference,referenceBrowser);
  for (const [index,id] of maps.entries()) {
    if (!original) {
      console.log(JSON.stringify(await play(working,id)));
      continue;
    }
    // Alternate order to spread out shader-cache and thermal effects.
    const pair = index%2 ? [working,original] : [original,working];
    const first = await play(pair[0],id), second = await play(pair[1],id);
    const [before,after] = index%2 ? [second,first] : [first,second];
    if (views) {
      assert.equal(before.width,after.width);
      assert.equal(before.height,after.height);
      for (let i=0; i<views; i++) {
        assert.equal(before.results[i].rgba,after.results[i].rgba,id+' pixels changed at view '+i);
      }
      console.log(JSON.stringify({id,quality,width:before.width,height:before.height,matched:views}));
      continue;
    }
    const speedup = +(before.frameMs/after.frameMs).toFixed(3);
    console.log(JSON.stringify({id,before,after,speedup}));
    for (const k of ['width','height','pixelRatio','samples','shadows','contacts','postprocessing']) {
      assert.equal(after.bench[k],before.bench[k],id+' '+k);
    }
    for (const [name,[,sum]] of Object.entries(before.us)) {
      assert.equal(after.us[name][1],sum,id+' '+name+' results changed');
    }
    assert.equal(after.state,before.state,id+' gameplay changed');
  }
} finally {
  await Promise.all([browser.close(),referenceBrowser?.close()]);
}
