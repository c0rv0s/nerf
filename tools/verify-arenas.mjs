// Cycle through every arena, including locked ones, without touching a player's saves.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { mapPlayerLimit } from '../src/map-rules.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const output = process.env.NERF_CAPTURE_DIR;
const fixedMode = process.env.NERF_TEST_MODE;
if (fixedMode) assert.ok(['ffa','tdm'].includes(fixedMode));
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--mute-audio', '--disable-background-timer-throttling', '--ignore-gpu-blocklist',
] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width:1280, height:720 }, serviceWorkers:'block' });
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => {
    let seed = 227;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  });
  page.on('pageerror', e => {
    if (errors.length < 6) console.error(e.stack);
    errors.push(e.message);
  });
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0,350));
  });
  await page.goto(base.href, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.()?.player && maploading.hidden);
  const all = await page.evaluate(async () => (await import('/src/maps.js')).MAPS.map(m => m.id));
  const ids = process.argv.length > 2 ? process.argv.slice(2) : [...all, all[0]];
  const snap = async name => {
    if (output) await page.screenshot({ path: output + '/' + name + '.jpg', quality: 91 });
  };
  for (const [i,id] of ids.entries()) {
    assert.ok(all.includes(id));
    await page.evaluate(([id, mode]) => __start(id, mode), [id, fixedMode || (i%2 ? 'tdm' : 'ffa')]);
    await page.waitForFunction(id => __game()?.mapDef?.id === id && maploading.hidden,id);
    const stats = await page.evaluate(async () => {
      const [{ pointHitsWorld, spawnHeading }, { getTextureLoadProgress }] =
        await Promise.all([import('/src/engine.js'), import('/src/maps.js')]);
      const g = __game(), w = g.world, p = g.player;
      const start = p.pos.toArray(), pitch = p.pitch;
      const { openingView } = await import('/src/spawn-visual.js');
      const view = g.mode === 'ffa' && openingView(g.mapDef.id, w.spawnsAll);
      g.paused = true;
      document.getElementById('clickcatch').style.display = 'none';
      const near = [];
      const { LOBBY_MAPS, mapMatchTime } = await import('/src/map-rules.js');
      const { bounds, spawns } = LOBBY_MAPS.find(m => m.id === g.mapDef.id);
      const outside = [...w.spawnsAll, ...w.waypoints.map(n => n.pos), ...w.pickups.map(n => n.pos)]
        .filter(v => Math.abs(v.x) > (bounds.x ?? bounds) || Math.abs(v.z) > (bounds.z ?? bounds));
      const obsolete = spawns.filter(([x,y,z]) =>
        !w.spawnsAll.some(v => Math.hypot(v.x-x,v.y-y,v.z-z) < .35));
      const freeItems = w.spawnsAll.filter(v => w.pickups.some(o => v.distanceTo(o.pos) < 2.5))
        .map(v => v.toArray());
      const blocked = [];
      if (!w.escher) for (const pos of w.spawnsAll) {
        const yaw = spawnHeading(pos,p.eyeHeight,w), probe = pos.clone();
        if ([.6, 1.4].some(h => pointHitsWorld(probe.copy(pos).setY(pos.y+h),.28,w))) blocked.push(pos.toArray());
        for (let d = .4; d<2.5; d+=.3) {
          probe.set(pos.x-d*Math.sin(yaw),pos.y+p.eyeHeight,pos.z-d*Math.cos(yaw));
          if (pointHitsWorld(probe,.05,w)) { near.push(pos.toArray()); break; }
        }
      }
      __step(.16);
      const textures = getTextureLoadProgress(g.mapDef.id);
      const { drawCalls, triangles } = __bench(0);
      return { ...__mapVisualAudit(), near, textures, drawCalls, triangles, memory:__perf().memory,
        outside:outside.map(v => v.toArray()), obsolete, blocked, freeItems, seconds:mapMatchTime(g.mapDef.id),
        roster:g.characters.length, mode:g.mode, starts:w.spawnsAll.length,
        start, pitch, entryError: view ? p.pos.distanceTo(view.pos) : 0 };
    });
    await snap(id);
    const state = await page.evaluate(() => {
      const g=__game(), p=g.player;
      const start = p.pos.clone();
      p.firing=true;
      p.keys.KeyW=true;
      p.dash.pending=true;
      __step(.8);
      const advanced = p.pos.distanceTo(start);
      p.firing=p.keys.KeyW=false;
      __step(2.8);
      const invalid = g.characters.filter(ch => ![...ch.pos.toArray(),...ch.vel.toArray(),ch.hp,ch.score].every(Number.isFinite));
      const oldTime=g.timeLeft, duration=g.world.matchTime || 300;
      const checks = [];
      function walk(height, path) {
        const start = p.pos.clone().set(path[0][0], height+.1, path[0][1]);
        p.spawn(start);
        p.keys.KeyW = true;
        for (const [x,z] of path.slice(1)) {
          let frames = 0;
          while (Math.hypot(p.pos.x-x,p.pos.z-z) > .58) {
            p.yaw = Math.atan2(p.pos.x-x,p.pos.z-z);
            p.update(.016, () => {});
            if (++frames > 220 || Math.abs(p.pos.y-height) > .45)
              throw Error(g.mapDef.id + ' cannot reach ' + [x,z] + ' from ' + p.pos.toArray());
          }
        }
        p.keys.KeyW = false;
        checks.push(path.length-1);
      }
      if (g.mapDef.id === 'solar') {
        const loop = [[70,4],[70,-12],[82,-12],[82,4],[70,4]];
        walk(7.45, loop);
        walk(7.45, loop.reverse());
      }
      if (g.mapDef.id === 'fortress') {
        for (const s of [-1,1]) {
          walk(0, [[73*s,0],[90*s,0],[74*s,0]]);
          walk(5, [[-39*s,43.5*s],[-39*s,54.6*s],[-19*s,54.6*s],[-19*s,43.5*s]]);
        }
        const nodes = g.world.waypoints, reached = new Set([0]);
        for (const i of reached) for (const j of nodes[i].links) reached.add(j);
        if (reached.size !== nodes.length) throw Error('Detached fortress waypoints');
      }
      const jumps = {
        pinball: [[13.28,.02,10.4],[13.28,16]],
        fortress: [[.84,7.82,-5],[-1.85,-5]],
        olympus: [[11.15,60.52,0],[8.35,0]],
        tidebreaker: [[-24,8.02,36.3],[-24,38.65]],
      };
      function grind(start,[x,z]) {
        p.spawn(p.pos.clone().fromArray(start));
        p.yaw = Math.atan2(start[0]-x,start[2]-z);
        const advance = () => p.update(1/60,()=>{});
        for (let i=0;i<10;i++) advance();
        p.wantJump = p.keys.KeyW = true;
        for (let i=0;i<65 && !p.grind;i++) advance();
        p.keys.KeyW = false;
        if (!p.grind) throw Error('Missed rail from '+start);
        const before = p.pos.clone();
        for (let i=0;i<15;i++) advance();
        if (!p.grind || before.distanceTo(p.pos)<3) throw Error('Rail stalled');
        p.wantJump = p.keys.KeyD = true;
        advance();
        p.keys.KeyD = false;
        if (p.grind || p.grounded || p.vel.y<5) throw Error('Cannot jump off rail');
      }
      if (jumps[g.mapDef.id]) grind(...jumps[g.mapDef.id]);
      if (g.world.mounted && g.world.grindRails) throw Error('Mounted arena has skate rails');
      if (g.mapDef.id === 'city') {
        const { transit:rail } = g.world, dt = 1/60;
        const local = point => rail.group.worldToLocal(point.clone());
        for (const {x,y,z,yaw} of g.world.transitStations) {
          rail.update(0,y===10 ? 12 : 0,[]);
          for (const s of [-5.3,5.3]) grind([x+Math.sin(yaw)*s,y+.025,z+Math.cos(yaw)*s],[x,z]);
        }
        for (const sign of [-1,1]) {
          rail.update(0,6,[]);
          const point = rail.schedule.atDistance(rail.pose.distance+(sign>0 ? 10 : 17));
          p.spawn(p.pos.clone().fromArray(point.position));
          p.yaw = Math.atan2(-point.tangent[0]*sign,-point.tangent[2]*sign);
          p.pos.y -= .4;
          p.update(dt,()=>{});
          if (!p.grind) throw Error('Failed to catch rail near moving train');
          let i=0;
          const advance = () => { rail.update(dt,6+(++i)*dt,[p]); p.update(dt,()=>{}); };
          while (i<90 && p.grind) advance();
          if (!p.trainBump || p.grind) throw Error('Train failed to knock off skater');
          for (let j=0;j<22;j++) advance();
          if (Math.abs(local(p.pos).z)<2.85) throw Error('Skater stuck to moving train');
        }
        for (const t of [6, 9.45, 11.2, rail.schedule.cycle-2]) for (const side of [-1,1]) {
          rail.update(0, t, []);
          if (rail.pose.station >= 0) throw Error('Expected a moving train');
          const dir = p.pos.clone().set(0,0,side).transformDirection(rail.group.matrixWorld);
          p.spawn(rail.group.localToWorld(p.pos.clone().set(0,.007,0)));
          p.yaw = Math.atan2(-dir.x,-dir.z);
          p.update(0, () => {});
          p.cooldown = 0;
          p.firing = p.keys.KeyW = true;
          let shot, exited = false;
          for (let i=1; i<=35; i++) {
            rail.update(dt, t+i*dt, [p]);
            p.wantJump = i===7;
            p.update(dt, (...args) => {
              g.projectiles.fire(...args);
              shot = g.projectiles.projectiles.at(-1);
            });
            p.firing = false;
            g.projectiles.update(dt, []);
            if (i===5 && (!g.projectiles.projectiles.includes(shot) || side*local(shot.pos).z < 3))
              throw Error('Train blocked a dart at ' + [t,side]);
            const here = local(p.pos);
            if (side*here.z > 3.1 && here.y > .3) { exited = true; break; }
          }
          p.keys.KeyW = false;
          if (!exited) throw Error('Train blocked a jump at ' + [t,side]);
        }
        rail.update(0, g.world._t, []);
      }
      g.timeLeft=.005;
      g.paused=false;
      g.lastT=performance.now();
      return { invalid:invalid.map(ch=>ch.name), oldTime, duration, advanced, walked:checks.reduce((a,b)=>a+b,0) };
    });
    await page.waitForSelector('#endscreen.visible');
    await page.waitForTimeout(460);
    await page.evaluate(id=>{
      const g=__game(), slots=g.podiumPresentation.winnerSlots;
      const skis=id==='powderkeg', mounted=id==='oldwest';
      const legs=g.scene.getObjectByName('First-person skis');
      if (!!legs!==skis || legs?.visible) throw Error(id+' first-person skis on podium');
      if (g.world.skiSpray?.visible) throw Error(id+' ski spray on podium');
      const check=(group,design)=>{
        const rig=group.runner;
        if(rig.skis!==skis || !!rig.horse!==mounted || rig.body.name!==design ||
          rig.legs.some(l=>l.wheels.length!==(mounted||skis?0:3))) throw Error(id+' outfit for '+design);
      };
      for(const c of g.characters)if(c.mesh)check(c.mesh,c.design);
      slots.forEach((slot,i)=>{
        const {body}=slot.group.runner;
        check(slot.group,g.victoryTransition.result.ranked[i].design);
        body.computeBoundingBox();
        const peak=slot.baseY+slot.hopHeight+(body.boundingBox.max.y+body.position.y)*slot.baseScale;
        if(peak>=slot.name.position.y-slot.name.scale.y*.5) throw Error(id+' name covers '+body.name);
      });
    },id);
    await snap(id + '-podium');
    console.log(id, JSON.stringify({ ...stats, ...state }));
    if (stats.near.length) errors.push(id + " blocked spawns " + JSON.stringify(stats.near));
    assert.equal(state.duration, stats.seconds);
    if (ids.indexOf(id) === i && stats.mode === 'ffa') {
      assert.ok(stats.entryError < .55, id + ' opening position');
      assert.ok(state.advanced > 2.5, id + ' opening route');
    }
    for (const issue of ['outside','obsolete','blocked','invalidStarts','freeItems'])
      assert.deepEqual(stats[issue], [], id + ' ' + issue);
    assert.equal(stats.textures.total, stats.textures.ready);
    assert.equal(stats.roster, id === 'olympus' ? 16 : mapPlayerLimit(id));
    assert.ok(stats.starts && stats.drawCalls > 10);
    assert.ok(state.oldTime>0 && state.oldTime<state.duration);
    assert.deepEqual(state.invalid, []);
    if (stats.unresolved || stats.wallFeatureOverlaps) errors.push(id + ' surface audit ' + JSON.stringify(stats));
  }
  assert.deepEqual([...new Set(errors)], []);
  console.log('All ' + ids.length + ' rounds passed');
} finally {
  await browser.close();
}
