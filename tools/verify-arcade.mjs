// Optional Chrome gameplay and input checks against a local server.
import { enterAtrium, enterPortal } from './atrium.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const output = process.env.NERF_CAPTURE_DIR;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--ignore-gpu-blocklist'] });
const errors = [];
async function snapshot(page, id) {
  if (output) await page.screenshot({ path: output + '/' + id + '.jpg', quality: 92 });
}
async function open(touch) {
  const page = await browser.newPage({
    hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
    viewport: touch ? { width: 844, height: 390 } : { width: 1440, height: 810 },
  });
  page.setDefaultTimeout(18000);
  page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 300));
  });
  if (!touch) await page.addInitScript(() => {
    const lock = Element.prototype.requestPointerLock;
    window.locks = [];
    Element.prototype.requestPointerLock = function(...args) {
      locks.push(!!args[0]?.unadjustedMovement);
      return lock.apply(this, args);
    };
  });
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__start);
  return page;
}

async function checkInputs(touch) {
  const page = await open(touch);
  const name = touch ? 'touch' : 'mouse';
  const click = id => touch ? page.tap('#' + id) : page.click('#' + id);
  await page.waitForFunction(() => window.__game?.()?.atrium && maploading.hidden);
  assert.equal(await page.locator('#menu, #titlebtn').count(), 0);
  await snapshot(page, name + '-arrival');
  if (touch) await click('mobilePause');
  await click('pauseprefs');
  await page.fill('#mouselook', '50');
  await page.fill('#touchlook', '175');
  await snapshot(page, name + '-settings');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__start);
  assert.deepEqual(await page.evaluate(() => [mouselook.value, touchlook.value]), ['50', '175']);
  await enterPortal(page, 'pinball');
  await page.waitForFunction(() => window.__game()?.mapDef?.id === 'pinball' && maploading.hidden);
  await page.waitForFunction(touch => touch ? !mobilecontrols.hidden : document.pointerLockElement?.id === 'game', touch);
  const look = async amount => {
    const angle = () => page.evaluate(() => [__game().player.yaw, __game().player.pitch]);
    const [yaw, pitch] = await angle();
    if (touch) {
      const session = await page.context().newCDPSession(page);
      for (const [type, points] of [
        ['touchStart', [{ x: 458, y: 125 }]], ['touchMove', [{ x: 518, y: 145 }]], ['touchEnd', []],
      ]) await session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await session.detach();
    } else {
      await page.evaluate(() => {
        document.dispatchEvent(new PointerEvent('pointerrawupdate', { pointerType: 'mouse' }));
        document.dispatchEvent(new MouseEvent('mousemove', { movementX: 60, movementY: 20 }));
      });
    }
    const [x, y] = await angle();
    const rad = .0022 * amount * (touch ? 2.4 : .8);
    assert.ok(Math.abs(yaw - x - rad * 60) < .0001, name + ' yaw ' + (yaw - x));
    assert.ok(Math.abs(pitch - y - rad * 20) < .0001, name + ' pitch ' + (pitch - y));
  };
  await look(touch ? 1.75 : .5);
  if (touch) await click('mobileDash');
  else await page.keyboard.press('q');
  await page.waitForFunction(() => __game().player.dash.cooldown > 0);
  if (touch) await click('mobilePause');
  else await page.evaluate(() => document.exitPointerLock());
  await click('pauseprefs');
  await click('resetlook');
  assert.deepEqual(await page.evaluate(() => [mouselook.value, touchlook.value]), ['100', '100']);
  await page.waitForTimeout(370);
  await click('catchtitle');
  await page.waitForFunction(() => !__game().paused && clickcatch.style.display === 'none');
  await look(1);
  if (!touch) {
    const requests = await page.evaluate(() => window.locks);
    assert.ok(requests.length >= 2 && !requests.includes(true), 'Use system tracking on entry and resume');
    const change = await page.evaluate(() => {
      const p=__game().player;
      const [yaw,pitch]=[p.yaw,p.pitch];
      const motion={ movementX: 25, movementY: -15, pointerType: 'mouse' };
      document.dispatchEvent(new PointerEvent('pointerrawupdate', motion));
      document.dispatchEvent(new MouseEvent('mousemove', motion));
      return [p.yaw-yaw, p.pitch-pitch, p.yaw-p.camera.rotation.y, p.pitch-p.camera.rotation.x];
    });
    assert.deepEqual(change.map(v=>Math.round(v*10000)), [-440,264,0,0]);
  }
  console.log(name + ' sensitivity, persistence, reset, dash and resume OK');
  await page.route('**/api/leaderboard?score=*', route =>
    route.fulfill({ json: { qualifies: true } }));
  const finish = async () => {
    await page.evaluate(() => {
      const g = __game();
      g.timeLeft = .01;
      g.player.score = 12345;
      g.player.kills = 9;
      g.player.awards = { jackpot: 2 };
    });
    await page.waitForSelector('#endscreen.visible #highscorename');
    await page.waitForTimeout(550);
    assert.equal(await page.evaluate(() => __game().roundRecord.medal), 1);
  };
  await finish();
  await snapshot(page, name + '-podium');
  if (!touch) {
    await page.keyboard.down('Tab');
    await page.waitForSelector('#endscreen #scoreboard:visible');
    await page.keyboard.up('Tab');
    await page.waitForSelector('#endscreen #scoreboard', { state:'hidden' });
  }
  await click('standings');
  await page.waitForSelector('#endscreen #scoreboard:visible');
  await snapshot(page, name + '-standings');
  await click('standings');
  if (touch) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    await snapshot(page, name + '-podium-portrait');
    await page.setViewportSize({ width: 844, height: 390 });
  }
  await click('rematch');
  const playing = id => page.waitForFunction(id => __game()?.mapDef?.id === id &&
    !__game().over && !__game().paused && maploading.hidden, id);
  await playing('pinball');
  assert.equal(await page.evaluate(() => __game().player.score), 0);
  await finish();
  const next = await page.evaluate(() => __game().nextArena.id);
  await click('nextarena');
  await playing(next);
  assert.notEqual(next, 'pinball');
  await finish();
  await click('againbtn');
  await page.waitForFunction(() => __game()?.atrium && maploading.hidden);
  await page.addInitScript(() => {
    window.tags = [];
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...rest) {
      if (this.canvas.width === 512 && this.canvas.height === 128) tags.push(text);
      return draw.call(this, text, ...rest);
    };
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enterAtrium(page);
  assert.ok(await page.evaluate(() => tags.some(s => s.includes('★ BEST ' + (12345).toLocaleString()))));
  await page.evaluate(() => {
    const { world, player } = __game();
    const gate = world.portals.find(p => p.map === 'pinball');
    player.pos.set(gate.x, .1, gate.z - 9);
    player.yaw = Math.PI;
    player.pitch = .18;
  });
  await page.waitForTimeout(200);
  await snapshot(page, name + '-medals');
  await page.evaluate(() => {
    const { world, player } = __game();
    tags.length = 0;
    player.pos.set(world.modePad.x, .6, world.modePad.z);
    player.vel.set(0, 0, 0);
  });
  await page.waitForFunction(() => __game().mode === 'tdm');
  await page.waitForTimeout(1330);
  assert.ok(await page.evaluate(() => __game().mode === 'tdm' &&
    tags.includes('TEAM DEATHMATCH') && !tags.some(t => t.includes('BEST '))));
  await enterPortal(page, 'arena');
  assert.equal(await page.evaluate(() => __game().mode), 'tdm');
  console.log(name + ' standings, podium, replay, next arena, Atrium and medals OK');
  await page.close();
}

async function observeGear(page) {
  await page.waitForFunction(() => __audio().effects);
  await page.evaluate(async () => {
    const { EFFECTS } = await import('./src/audio-cues.js');
    const cues = new Map(['motor','ignition','hookFire','hookLatch','hookRelease','hookMiss','winch']
      .map(key => [EFFECTS[key][0], key]));
    const start = AudioBufferSourceNode.prototype.start;
    window.gearCues = [];
    AudioBufferSourceNode.prototype.start = function(...args) {
      const key = cues.get(args[1]);
      if (key) gearCues.push(key);
      return start.apply(this, args);
    };
  });
}

async function checkArrival() {
  const page = await open(false);
  await page.waitForFunction(() => window.__game?.()?.atrium && maploading.hidden);
  const z = await page.evaluate(() => __game().player.pos.z);
  await page.keyboard.down('w');
  await page.waitForFunction(z => document.pointerLockElement && __game().player.pos.z < z - 1, z);
  await page.keyboard.up('w');
  await page.evaluate(() => {
    const { player:p, world:{multiplayerPad:pad} } = __game();
    p.yaw = Math.atan2(p.pos.x - pad.x, p.pos.z - pad.z);
    p.vel.set(0, 0, 0);
  });
  await page.keyboard.down('w');
  await page.waitForSelector('#mpName');
  await page.keyboard.up('w');
  await page.fill('#mpName', 'Atrium');
  await page.waitForTimeout(1600);
  assert.equal(await page.inputValue('#mpName'), 'Atrium');
  await page.click('#mpBack');
  await enterAtrium(page);
  await page.waitForFunction(() => document.querySelector('#mpOverlay').hidden);
  await page.evaluate(() => {
    const { player:p, world:{modePad:pad} } = __game();
    p.yaw = Math.atan2(p.pos.x - pad.x, p.pos.z - pad.z);
  });
  await page.keyboard.down('w');
  await page.waitForFunction(() => __game().mode === 'tdm');
  await page.keyboard.up('w');
  console.log('Walked into multiplayer, returned to Atrium and walked to the mode switch');
  await page.close();
}

async function checkJetpack() {
  const page = await open(false);
  await enterAtrium(page);
  await page.evaluate(() => __start('olympus', 'ffa'));
  await page.waitForFunction(() => !__game().paused && maploading.hidden);
  await observeGear(page);
  await page.evaluate(() => {
    const { player:p, pickups } = __game();
    p.pos.copy(pickups.items.find(i => i.def.kind === 'jetpack' && i.active).def.pos);
    pickups.update(0, [p]);
    p.pos.set(-20, 91, 26);
    p.vel.set(0, 0, 0);
  });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __game().player.pos.y > 94 && __audio().jetpack);
  await page.waitForTimeout(500);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => !__audio().jetpack);
  assert.deepEqual(await page.evaluate(() => gearCues), ['motor','ignition']);
  await page.evaluate(() => { __game().player.jetpack.fuel = .24; });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __audio().jetpack);
  await page.waitForFunction(() => __game().player.jetpack.cooldown > 0 && !__audio().jetpack);
  await page.evaluate(() => { __game().player.jetpack.cooldown = .01; });
  await page.waitForFunction(() => __audio().jetpack);
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForFunction(() => __game().paused && !__audio().jetpack);
  await page.keyboard.up('Space');
  console.log('Jetpack ignition, continuous thrust, release, exhaustion, refill and pause OK');
  await page.close();
}

async function checkGrapple() {
  const page = await open(false);
  await enterPortal(page, 'canopy');
  await page.waitForFunction(() => __game()?.mapDef?.id === 'canopy' && maploading.hidden &&
    document.pointerLockElement?.id === 'game');
  await observeGear(page);
  const hands = () => page.evaluate(() => {
    const p = __game().player;
    return [Math.sign(p.viewmodel.position.x), Math.sign(p.muzzleFlash.position.x),
      p.grappleViewmodel.visible ? Math.sign(p.grappleViewmodel.position.x) : 0];
  });
  assert.deepEqual(await hands(), [1,1,0]);
  await page.evaluate(() => {
    const { player:p, pickups, projectiles } = __game();
    const start = p.pos.clone();
    p.pos.copy(pickups.items.find(it => it.active && it.def.kind === 'grapple').def.pos);
    pickups.update(0, [p]);
    p.pos.copy(start);
    // Aim at the council tree from both ground and treetop spawns.
    const crown = p.world.grappleFoliageTargets.find(t => t.center.x === 0 && t.center.z === 0);
    p.yaw = Math.atan2(start.x, start.z);
    p.pitch = Math.atan2(crown.center.y - start.y - p.eyeHeight, Math.hypot(start.x, start.z));
    p.onMouseMove(0, 0); // Sync the camera before right-clicking between frames.
    p.weapons.scatter = true;
    p.ammo.scatter = 4;
    const fire = projectiles.fire.bind(projectiles);
    window.shots = [];
    projectiles.fire = (who, origin, dir, id, offset) => {
      if (who === p) shots.push([id, Math.sign(offset.dot(dir.clone().cross(p.up))), p.grappleAttached]);
      fire(who, origin, dir, id, offset);
    };
  });
  await page.waitForFunction(() => __game().player.grappleViewmodel.visible);
  assert.deepEqual(await hands(), [-1,-1,1]);
  await snapshot(page, 'grapple-equipped');
  const grapple = async () => {
    await page.mouse.down({ button:'right' });
    await page.mouse.up({ button:'right' });
  };
  await grapple();
  await page.waitForFunction(() => __game().player.grappleVisual.cable.visible && __audio().winch);
  await page.mouse.down();
  await page.waitForFunction(() => shots.length);
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => shots[0]), ['blaster',-1,true]);
  const checkCable = () => page.evaluate(() => {
    const p = __game().player, cable = p.grappleVisual.cable;
    const start = cable.position.clone().multiplyScalar(2).sub(p.grappleAnchor);
    const muzzle = p.grappleMuzzle.getWorldPosition(p.pos.clone());
    return cable.visible && start.distanceTo(muzzle) < .0001 && p.camera.worldToLocal(muzzle).x > 0;
  });
  assert.ok(await checkCable());
  await snapshot(page, 'grapple-swing');
  await page.keyboard.press('2');
  await page.waitForFunction(() => __game().player.weapon === 'scatter');
  await page.mouse.down();
  await page.waitForFunction(() => shots.some(([id]) => id === 'scatter'));
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => shots.at(-1)), ['scatter',-1,true]);
  assert.ok(await checkCable());
  await grapple();
  await page.waitForFunction(() => !__game().player.grappleVisual.cable.visible && !__audio().winch);
  assert.deepEqual(await hands(), [-1,-1,1]);
  await page.evaluate(() => {
    const p = __game().player;
    p.pos.set(0, 250, 0);
    p.pitch = 1.4;
    p.vel.set(0,0,0);
  });
  await page.waitForTimeout(150);
  await grapple();
  await page.waitForFunction(() => gearCues.includes('hookMiss'));
  assert.deepEqual(await page.evaluate(() => gearCues),
    ['hookFire', 'hookLatch', 'winch', 'hookRelease', 'hookFire', 'hookMiss']);
  assert.equal(await page.evaluate(() => __audio().winch), false);
  await page.evaluate(() => { __game().player.pos.y = __game().world.killY - 10; });
  await page.waitForFunction(() => !__game().player.alive);
  await page.waitForFunction(() => __game().player.alive && __game().player.viewmodel.visible);
  assert.deepEqual(await hands(), [1,1,0]);
  console.log('Canopy pickup, left fire, right grapple, tether, weapon swap and respawn OK');
  await page.close();
}

try {
  await checkArrival();
  await checkJetpack();
  await checkGrapple();
  await checkInputs(false);
  await checkInputs(true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
