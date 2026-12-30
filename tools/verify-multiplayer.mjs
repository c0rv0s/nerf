// Optional Chrome regression against a local game server.
import { enterPortal } from './atrium.mjs';
import assert from 'node:assert/strict';
import { createServer, connect } from 'node:net';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { LOBBY_MAPS, mapPlayerLimit } from '../src/map-rules.js';
import { ARENA_THEMES } from '../src/soundtrack.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const output = process.env.NERF_CAPTURE_DIR;
const arena = process.env.NERF_TEST_ARENA || 'pinball';
const map = LOBBY_MAPS.find(m => m.id === arena);
assert.ok(map, 'Unknown test arena ' + arena);
const limit = mapPlayerLimit(map);
const delayMs = Number(process.env.NERF_TEST_DELAY_MS || 0);
assert.ok(delayMs >= 0 && delayMs <= 250);
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: [
  '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--ignore-gpu-blocklist',
] });
// Delay the wire in both directions without tying delivery to a tab's frame rate.
const proxy = createServer(client => {
  const upstream = connect(Number(base.port || 80),base.hostname);
  for (const [a,b] of [[client,upstream],[upstream,client]]) {
    a.setNoDelay(true);
    a.on('data', data => setTimeout(() => { if (!b.destroyed) b.write(data); }, delayMs));
    a.on('close', () => b.destroy());
    a.on('error', () => a.destroy());
  }
});
if (delayMs) {
  proxy.listen(0,'127.0.0.1');
  await once(proxy,'listening');
}
const errors = [];
const pages = [];
const snap = async (page, name) => {
  if (output) await page.screenshot({ path: output + '/' + name + '.jpg', quality: 94 });
};
const stats = page => page.evaluate(() => {
  const m = window.__mp?.(), game = window.__game?.(), p=game?.player;
  return {
    phase: m?.phase, role: m?.path, host: m?.shouldHost, slot: m?.slotId,
    epoch: m?.authorityEpoch, time: game?.timeLeft, map: game?.mapDef?.id, loading: !maploading.hidden,
    locked: !!document.pointerLockElement, network: m?.transport, seq: m?.seq,
    sent: m?.p2pInputsSent, received: m?.p2pSnapshotsReceived, feedback: m?.recoveredFeedback,
    inputs: m?.p2pInputsReceived, humans: m?.characters.filter(c => c.human).length,
    roster: m?.characters.length,
    peers: m?.p2pOpenPeers, bytes: window.traffic,
    rtt: m?.rttMs, buffered: m?.bufferedBytes, age: m?.lastSnapshotAgeMs,
    local:[p?.pos.toArray(),p?.alive,p?.deaths,game?.paused],
    guests:Array.from(game?.remoteHumans || [], ([id,c]) => [
      id,c.pos.toArray(),c.alive,c.deaths,c.shotAck,game.remoteInputs?.get(id)?.seq,
    ]),
  };
});
async function open(name, room = '', relay = false) {
  const page = await browser.newPage({ viewport: { width: 1160, height: 730 }, serviceWorkers: 'block' });
  pages.push(page);
  page.on('pageerror', e => { if (!errors.length) console.error(name, e.stack); errors.push(e); });
  page.on('console', msg => {
    if (msg.type() === 'error') console.error(name, msg.text().slice(0, 250));
  });
  page.setDefaultTimeout(18000);
  await page.addInitScript(({ relay, skew, delay, relayPort }) => {
    window.Audio = class extends Audio {
      constructor(...args) { super(...args); window.soundtrack = this; }
    };
    const now = Date.now;
    Date.now = () => now() + skew;
    window.RTCPeerConnection = relay ? undefined : class extends RTCPeerConnection {
      constructor() { super({ iceServers: [] }); }
    };
    window.traffic = { outgoing: 0, incoming: 0, frames: 0, fullFrames: 0, lost: 0 };
    if (delay && !relay) {
      const send = RTCDataChannel.prototype.send;
      let serial = 0;
      RTCDataChannel.prototype.send = function(data) {
        if (this.ordered) return send.call(this,data);
        if (++serial % 15 === 0) { traffic.lost++; return; }
        // Let newer datagrams overtake the occasional late one.
        const jitter = serial % 11 === 0 ? 66 : (serial * 7) % 15;
        setTimeout(() => {
          if (this.readyState === 'open') send.call(this,data);
        },delay+jitter);
      };
    }
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        if (relayPort) {
          const address = new URL(args[0]);
          address.hostname = '127.0.0.1';
          address.port = relayPort;
          args[0] = address.href;
        }
        super(...args);
        this.addEventListener('message', e => {
          const pkt = JSON.parse(e.data);
          if (['sd', 'sk'].includes(pkt.t)) {
            traffic.incoming += e.data.length;
            traffic.frames++;
            if (pkt.t === 'sk') traffic.fullFrames++;
          }
        });
      }
      send(data) {
        const msg = JSON.parse(data);
        if (msg.type === 'hostSnapshot') traffic.outgoing += data.length;
        if (msg.t === 'i' && msg.sh?.length) traffic.sentShot = msg.sh.at(-1).q;
        return super.send(data);
      }
    };
  }, { relay, skew: room ? 240000 : 0, delay:delayMs, relayPort:relay && delayMs ? proxy.address().port : 0 });
  const url = new URL(base);
  url.searchParams.set('quality', 'low');
  if (room) url.searchParams.set('room', room);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__mp);
  if (map.secret) await page.evaluate(async id => {
    (await import('./src/secret-maps.js')).unlockSecretMap(id);
  }, arena);
  if (!room) await enterPortal(page, 'multiplayer');
  else assert.equal(await page.inputValue('#mpCode'), room);
  await page.fill('#mpName', name);
  await snap(page, 'join-' + name);
  await page.click(room ? '#mpJoin' : '#mpHost');
  await page.waitForFunction(() => __mp().room && __mp().slotId);
  return page;
}
const ready = page => page.waitForFunction(id => {
  const g = __game();
  return maploading.hidden && g?.mapDef?.id === id &&
    (g.multiplayerHost || (g.multiplayer && g.mpSyncedSelf && __mp().snapshotCount > 2));
}, arena);
const wait = (page, predicate) => page.waitForFunction(predicate);
const seeRunner = (page, id, finish, offhand) => page.waitForFunction(({ id, finish, offhand }) => {
  const g = __game(), c = g.characters.find(ch => ch.id === id);
  if (!c?.mesh?.visible || !c._gun || c._gun.parent !== c.mesh) return false;
  const matches = (model, template) => model?.children.length === template.children.length &&
    model.children.every((part, i) => {
      const base = template.children[i];
      if (part.geometry !== base.geometry) return false;
      if (finish && base._baseMaterial)
        return part.material.map?.image?.src.endsWith('/power-' + finish + '.webp');
      return part.material === (base._baseMaterial || base.material);
    });
  if (!matches(c._gun, g.player.vmWeapons[c.weapon])) return false;
  const band = c.mesh.runner.band;
  if (finish ? !band?.visible || band.material !== c._gun.children[0].material : band?.visible) return false;
  if (offhand === 'dual') return matches(c._dualGun, g.player.dualBlasterViewmodel);
  if (offhand === 'grapple') return matches(c._grappleGun, g.player.grappleLauncher)
    && c._gun.position.x > 0 && c._grappleGun.position.x < 0;
  return true;
}, { id, finish, offhand });
try {
  const host = await open('Rad');
  const room = await host.evaluate(() => __mp().room);
  const guest = await open('Sparks', room);
  const choice = '#mpMaps [data-arena="' + arena + '"]';
  await host.click(choice);
  await guest.click(choice);
  await host.click('#mpModes [data-mode="tdm"]');
  await guest.click('#mpModes [data-mode="tdm"]');
  await host.waitForFunction(selector => document.querySelector(selector).textContent === '2', choice + ' strong');
  assert.ok(await host.evaluate(()=>{
    const cards=[...document.querySelectorAll('#mpMaps [data-arena]')].map(b=>b.getBoundingClientRect());
    return cards.every((a,i)=>cards.slice(i+1).every(b=>a.right<=b.left||a.bottom<=b.top));
  }),'non-overlapping ballot cards');
  await snap(host, 'room');
  await host.click('#mpStart');
  await Promise.all([ready(host), ready(guest)]);
  await wait(guest, () => __mp().p2pSnapshotsReceived > 10 && __mp().p2pInputsSent > 10);
  await wait(host, () => __mp().p2pInputsReceived > 10);
  const direct = await Promise.all([stats(host), stats(guest)]);
  assert.ok(Math.abs(direct[0].time - direct[1].time) < 1);
  assert.equal(await guest.evaluate(() => __game().mode), 'tdm');
  console.log('Direct connection', JSON.stringify(direct));
  assert.deepEqual(direct.map(m => m.roster), [limit,limit], 'host and guest roster');
  const fallback = await open('Zip', room, true);
  await ready(fallback);
  if (ARENA_THEMES[arena]) {
    for (const client of [host, guest, fallback]) {
      await client.waitForFunction(title => tracktitle.textContent === title &&
        soundtrack.currentTime > .1 && !soundtrack.error, ARENA_THEMES[arena].title);
    }
  }
  await wait(fallback, () => traffic.frames > 25 && __mp().characters.filter(c => c.human).length === 3);
  assert.equal((await stats(fallback)).network, 'ws');
  assert.ok(await fallback.evaluate(() => traffic.frames > 5 * traffic.fullFrames));
  if (['oldwest','powderkeg','afterhours'].includes(arena)) {
    for(const page of [host,guest,fallback]) await page.waitForFunction(id=>{
      const g=__game(), skier=id==='powderkeg', rider=id==='oldwest';
      const legs=g.scene.getObjectByName('First-person skis');
      if(!!legs!==skier || (legs && legs.runner.body.name!==g.player.design)) return false;
      return g.characters.every(ch=>{
        if (ch.isPlayer) return true;
        const rig=ch.mesh?.runner;
        return rig?.skis===skier && !!rig.horse===rider && rig.body.name===ch.design &&
          rig.legs.every(l=>l.wheels.length===(skier||rider?0:3));
      });
    },arena);
  }
  if(arena==='afterhours') {
    await host.evaluate(()=>__game().world.scoreTargets[0].setCooldown(9));
    for(const peer of [guest,fallback])await wait(peer,()=>{
      const w=__game().world;
      return w.scoreTargets[0].cooldown>5 &&
        w.colliders.some(c=>c.dynamic&&c.min.z< -27&&c.max.z> -27&&c.min.x===-4&&c.min.y>4);
    });
  }
  if(arena==='powderkeg') {
    const cable=()=>__game().scene.getObjectByName('Express gondola').position.toArray();
    const [a,b,c]=await Promise.all([host,guest,fallback].map(page=>page.evaluate(cable)));
    for(const other of [b,c])assert.ok(Math.hypot(...a.map((v,i)=>v-other[i]))<4,'shared lift phase');
  }
  await fallback.bringToFront();
  if (await fallback.locator('#catchtitle').isVisible()) await fallback.click('#catchtitle');
  await wait(fallback, () => !!document.pointerLockElement && __game().player.alive);
  const start = await fallback.evaluate(() => __game().player.pos.toArray());
  const id = (await stats(fallback)).slot;
  const direction = () => {
    const t=__game().world.tide;
    return [t.seed,t.directionX,t.directionZ];
  };
  let wave;
  if(arena==='tidebreaker'){
    wave=await host.evaluate(direction);
    assert.deepEqual(await guest.evaluate(direction),wave);
    assert.deepEqual(await fallback.evaluate(direction),wave);
  }
  if (arena === 'reef') {
    await host.evaluate(id => {
      const ch = __game().remoteHumans.get(id);
      ch._drownT = 23;
    }, id);
    await wait(fallback, () => __game().player._drownT >= 23);
    await wait(fallback, () => document.querySelector('#jetpackstatus').textContent.includes('AIR '));
    console.log('Relay swimmer received the breath countdown');
  }
  if (arena === 'arena') {
    for (const page of [host, guest, fallback]) {
      assert.deepEqual(await page.evaluate(() => {
        const {world:w} = __game();
        return [w.lifts.length, w.skateLinks.length, w.scoreTargets.filter(t => t.points === 100).length];
      }), [5,8,3]);
    }
    await host.evaluate(() => {
      const g = __game(), t = g.world.scoreTargets.at(-1);
      g.projectiles.fire(g.player,t.pos.clone().setZ(t.pos.z + 4),t.normal.clone().negate(),'blaster');
    });
    await Promise.all([host,guest,fallback].map(page => wait(page, () => {
      const t = __game().world.scoreTargets.at(-1);
      return t.cooldown > 20 && !t.mesh.visible;
    })));
    console.log('Range hit reached both peers and broke the target');
  }
  if (arena === 'city') {
    const seePose = (grounded, moving = false) => Promise.all([host, guest].map(page =>
      page.waitForFunction(({ id, grounded, moving }) => {
        const c = __game().characters.find(ch => ch.id === id);
        const rig = c?.mesh?.runner;
        return rig && c.alive && c.grounded === grounded && (grounded ? rig.air < .12 : rig.air > .8)
          && (!moving || (rig.pace > .35 && Math.abs(rig.hips.position.x) > .03));
      }, { id, grounded, moving })));
    await seePose(true);
    await fallback.keyboard.press('Space');
    await seePose(false);
    await seePose(true);
    await fallback.keyboard.down('w');
    await seePose(true, true);
    await fallback.keyboard.up('w');
    await fallback.evaluate(() => {
      const { player:p,world:w } = __game();
      const { schedule,pose } = w.transit;
      const rail = schedule.atDistance(pose.distance+60);
      p.pos.fromArray(rail.position);
      p.vel.set(0,-1,0);
      p.grounded = false;
      p.yaw = Math.atan2(-rail.tangent[0],-rail.tangent[2]);
    });
    await wait(fallback, () => __game().player.grind && __audio().rail);
    const seeGrind = active => Promise.all([host,guest].map(page =>
      page.waitForFunction(({ id,active }) => {
        const c = __game().characters.find(ch => ch.id === id);
        return c?.grinding === active && (active ? c.mesh.runner.slide>.8 : c.mesh.runner.slide<.1);
      },{ id,active })));
    await seeGrind(true);
    await fallback.keyboard.press('Space');
    await wait(fallback, () => !__game().player.grind && !__audio().rail);
    await seeGrind(false);
    console.log('Both viewers see relay strides, jumps, grinds and release');
  }
  if (arena === 'olympus') {
    for (const kind of ['gold', 'silver', 'jetpack']) {
      await host.evaluate(({ id, kind }) => {
        const { remoteHumans, pickups } = __game();
        const runner = remoteHumans.get(id);
        pickups.addDrop({ kind, pos:runner.pos.clone() });
        pickups.update(0, [runner]);
      }, { id, kind });
      await fallback.waitForFunction(kind => {
        const p = __game().player;
        return kind === 'jetpack' ? !!p.jetpack : p.skinKind === kind &&
          p.mainDrum.material.map?.image?.src.endsWith('/power-' + kind + '.webp');
      }, kind);
      if (kind !== 'jetpack') await Promise.all([host, guest].map(page => seeRunner(page, id, kind)));
    }
    await fallback.keyboard.down('Space');
    await wait(fallback, () => __audio().jetpack && __game().player.jetpack.fuel < 7.6);
    await host.waitForFunction(id => __game().remoteHumans.get(id)?.jetpack?.active, id);
    await fallback.keyboard.up('Space');
    await wait(fallback, () => !__audio().jetpack && !__game().player.jetpack.active);
    const bot = await host.evaluate(() => {
      const { characters, pickups } = __game();
      const c = characters.find(c => !c.isPlayer && !c.remoteHuman && c.alive);
      pickups.addDrop({ kind:'gold', pos:c.pos.clone() });
      pickups.update(0, [c]);
      return c.id;
    });
    await Promise.all(pages.map(page => seeRunner(page, bot, 'gold')));
    await host.evaluate(id => { __game().characters.find(c => c.id === id).powerup.timeLeft = .01; }, bot);
    await Promise.all(pages.map(page => seeRunner(page, bot, null)));
    console.log('Bot and guest finishes, expiry, fuel, thrust audio and remote flight OK');
  }
  if (arena === 'oldwest') {
    await host.evaluate(id => {
      const { remoteHumans, pickups } = __game(), runner = remoteHumans.get(id);
      for (const kind of ['gold','dual-blaster']) {
        pickups.addDrop({ kind, pos:runner.pos.clone() });
        pickups.update(0, [runner]);
      }
    }, id);
    await Promise.all([host, guest].map(page => seeRunner(page, id, 'gold', 'dual')));
    console.log('Both gold Secret Shots visible to host and guest');
  }
  if (arena === 'canopy') {
    await host.evaluate(id => {
      const { remoteHumans, pickups, projectiles } = __game();
      const runner = remoteHumans.get(id), start = runner.pos.clone();
      runner.pos.copy(pickups.items.find(it => it.active && it.def.kind === 'grapple').def.pos);
      pickups.update(0, [runner]);
      runner.pos.copy(start);
      const fire = projectiles.fire.bind(projectiles);
      projectiles.fire = (owner, origin, dir, weapon, offset) => {
        if (owner === runner) window.relaySide = Math.sign(offset.dot(dir.clone().cross(owner.up)));
        return fire(owner, origin, dir, weapon, offset);
      };
    }, id);
    await wait(fallback, () => {
      const p = __game().player;
      return p.grappleViewmodel.visible && p.grappleViewmodel.position.x > 0 && p.viewmodel.position.x < 0;
    });
    await Promise.all([host, guest].map(page => seeRunner(page, id, null, 'grapple')));
  }
  await fallback.keyboard.down('w');
  await fallback.mouse.down();
  await fallback.waitForFunction(start => {
    const player = __game().player;
    return player.alive && traffic.sentShot >= 2 &&
      player.pos.distanceTo({ x: start[0], y: start[1], z: start[2] }) > .4;
  }, start);
  await fallback.mouse.up();
  await fallback.keyboard.up('w');
  if(arena==='oldwest') {
    for(const page of [host,guest])await page.waitForFunction(id=>{
      const ch=__game().characters.find(c=>c.id===id);
      if(!ch?.horseVisual || ch.horseHeading==null) return false;
      const dir=ch.horseVisual.getWorldDirection(ch.pos.clone());
      return dir.x*Math.sin(ch.horseHeading)+dir.z*Math.cos(ch.horseHeading)>.99;
    },id);
  }
  const lastShot = await fallback.evaluate(async () => {
    const { multiplayer } = await import('./src/multiplayer.js');
    return multiplayer.shotSeq;
  });
  await fallback.waitForFunction(async seq => {
    const { multiplayer } = await import('./src/multiplayer.js');
    return traffic.sentShot === seq && multiplayer.pendingShots.length === 0 &&
      multiplayer.lastSnapshot?.players.find(p => p.id === multiplayer.slotId)?.shotAck === seq;
  }, lastShot);
  await snap(fallback, 'relay');
  assert.equal(await fallback.isVisible('#scores'), true);
  assert.equal(await guest.isVisible('#scores'), true);
  const relay = await stats(fallback);
  assert.equal(relay.bytes.sentShot, lastShot);
  const directAfter = await stats(guest);
  if (delayMs) {
    assert.ok(relay.rtt >= 2*delayMs - 5);
    assert.ok(directAfter.bytes.lost > 0 && (await stats(host)).bytes.lost > 0);
    assert.ok(directAfter.received > direct[1].received);
    assert.ok(Math.abs(directAfter.time - relay.time) < 1);
    console.log('Simulated relay RTT', relay.rtt, 'ms. Direct guest dropped', directAfter.bytes.lost, 'updates');
  }
  console.log('Mixed room frames', relay.bytes.frames, directAfter.bytes.frames - direct[1].bytes.frames);
  assert.ok(directAfter.bytes.frames - direct[1].bytes.frames < relay.bytes.frames * .75);
  await host.waitForFunction(({ start, id, lastShot }) => {
    const runner = __game().remoteHumans?.get(id);
    return runner?.shotAck === lastShot && runner.pos.distanceTo({ x: start[0], y: start[1], z: start[2] }) > .4;
  }, { start, id, lastShot });
  if (arena === 'canopy') assert.equal(await host.evaluate(() => window.relaySide), -1, 'left-hand relay shot');
  const before = await stats(fallback);
  const playhead = client => client.evaluate(() => [tracktitle.textContent, soundtrack.currentTime]);
  const musicBefore = await Promise.all([playhead(guest), playhead(fallback)]);
  assert.equal(before.roster, limit, 'late join roster');
  console.log('Late join and firing', JSON.stringify(before));
  await fallback.evaluate(async () => {
    const { multiplayer } = await import('./src/multiplayer.js');
    multiplayer.ws.close(4001, 'local reconnect check');
  });
  await wait(fallback, () => __game().mpConnectionPaused);
  await fallback.waitForFunction(seq => __mp().seq > seq && !__game().mpConnectionPaused, before.seq);
  assert.equal((await stats(fallback)).slot, id);
  await host.close();
  await wait(guest, () => __game()?.multiplayerHost && __mp().shouldHost && maploading.hidden);
  await fallback.waitForFunction(epoch => __mp().authorityEpoch > epoch && __mp().seq >= 8, before.epoch);
  await ready(fallback);
  const after = await Promise.all([stats(guest), stats(fallback)]);
  const musicAfter = await Promise.all([playhead(guest), playhead(fallback)]);
  for (const [i, [title, time]] of musicAfter.entries()) {
    assert.equal(title, musicBefore[i][0]);
    assert.ok(time >= musicBefore[i][1], 'Music restarted during host migration');
  }
  console.log('Music continued through reconnection and host change', musicAfter);
  assert.deepEqual(after.map(m => m.roster), [limit,limit], 'migrated roster');
  assert.equal(after[0].epoch, after[1].epoch);
  assert.equal(after[1].humans, 2);
  assert.ok(Math.abs(after[0].time - after[1].time) < 1);
  assert.equal(after[1].slot, id);
  if(wave){
    assert.deepEqual(await guest.evaluate(direction),wave);
    assert.deepEqual(await fallback.evaluate(direction),wave);
    console.log('Wave schedule survived join and host migration',wave);
  }
  assert.ok(after[0].time <= before.time + 1);
  console.log('Reconnected and migrated', JSON.stringify(after));
  assert.deepEqual(errors, []);
} catch (err) {
  for (const [index, page] of pages.entries()) {
    if (page.isClosed()) continue;
    console.error('Client', index, JSON.stringify(await stats(page)));
    await snap(page, 'failed-' + index);
  }
  throw err;
} finally {
  if (proxy.listening) proxy.close();
  await browser.close();
}
