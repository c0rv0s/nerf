import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { SnapshotDeltaEncoder, SnapshotDeltaDecoder } from '../src/net-codec.js';
import { RED_ROCK_RANGE_BOUNDS } from '../src/map-rules.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

class TestClient {
  constructor(url, name, resumeToken, options = {}) {
    this.messages = [];
    this.waiters = [];
    this.ws = new WebSocket(url);
    this.opened = new Promise((resolveOpen, rejectOpen) => {
      this.ws.addEventListener('open', resolveOpen, { once: true });
      this.ws.addEventListener('error', rejectOpen, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      this.messages.push(message);
      for (const waiter of [...this.waiters]) {
        if (!waiter.predicate(message)) continue;
        clearTimeout(waiter.timer);
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        waiter.resolve(message);
      }
    });
    this.joined = this.opened.then(() => {
      this.send({ type: 'hello', name, resumeToken, ...options });
      return this.waitFor(message => message.type === 'joinedLobby');
    });
  }

  send(message) {
    this.ws.send(JSON.stringify(message));
  }

  waitFor(predicate, timeoutMs = 3000) {
    const existing = this.messages.find(predicate);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolveWait, rejectWait) => {
      const waiter = {
        predicate,
        resolve: resolveWait,
        timer: setTimeout(() => {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          rejectWait(new Error('Timed out waiting for multiplayer message'));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  close() {
    this.ws.close();
  }
}

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

async function startServer(port, env = {}) {
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      BIND_ADDRESS: '127.0.0.1',
      DATABASE_URL: '',
      VOTE_TIME: '0.5',
      MATCH_TIME: '10',
      PODIUM_TIME: '0.5',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolveStart, rejectStart) => {
    let output = '';
    const timer = setTimeout(() => rejectStart(new Error(`Server did not start: ${output}`)), 4000);
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (!output.includes('NERF Arena server listening')) return;
      clearTimeout(timer);
      resolveStart();
    });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.once('exit', (code) => {
      clearTimeout(timer);
      rejectStart(new Error(`Server exited before startup (${code}): ${output}`));
    });
  });
  return child;
}

test('The Orrery is publicly selectable and preserves the rotating deck clock', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port);
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });
  const url = `ws://127.0.0.1:${port}/ws`;
  const host = new TestClient(url, 'Host', 'orrery_host_token_1234567');
  const guest = new TestClient(url, 'Guest', 'orrery_guest_token_123456');
  clients.push(host, guest);
  const [joined] = await Promise.all([host.joined, guest.joined]);
  host.send({ type: 'voteMap', mapId: 'orrery' });
  guest.send({ type: 'voteMap', mapId: 'orrery' });
  const playing = await host.waitFor(message =>
    message.type === 'phaseChanged' && message.phase === 'playing', 4000);
  assert.equal(playing.mapId, 'orrery');
  host.send({
    type: 'hostSnapshot', authorityEpoch: playing.authorityEpoch, seq: 1,
    snapshot: {
      worldTime: 12.5,
      players: [{ id: joined.slotId, name: 'Host', human: true,
        pos: { x: 44.5, y: 10, z: 0 }, hp: 100, alive: true,
        weapons: ['blaster'], ammo: {} }],
      events: [], drops: [],
    },
  });
  const snapshot = await guest.waitFor(message => message.type === 'snapshot' && message.seq === 1);
  assert.equal(snapshot.worldTime, 12.5);
  assert.deepEqual(snapshot.players.find(player => player.id === joined.slotId).pos,
    { x: 44.5, y: 10, z: 0 });
});

test('Red Rock Range measures 500 by 400 metres', () => {
  assert.deepEqual(RED_ROCK_RANGE_BOUNDS, {
    width: 500, depth: 400, halfX: 250, halfZ: 200, expansionPerEdge: 21.5,
  });
});

for (const [mapId, fromX, fromZ, x, z] of [
  ['oldwest', 999, 999, 250, 200],
  ['olympus', 999, 999, 430, 430],
  ['orrery', 0, 79, 0, 79], // Flagship helm
  ['orrery', 999, 999, 65, 90],
  ['arena', -74, -5, -74, -5],
  ['arena', 999, -999, 80, -62],
]) {
  test(`${mapId} snapshot maps (${fromX}, ${fromZ}) to (${x}, ${z})`, {
    skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
  }, async t => {
    const port = await freePort();
    const server = await startServer(port);
    const clients = [];
    t.after(async () => {
      for (const client of clients) client.close();
      server.kill('SIGTERM');
      await once(server, 'exit').catch(() => {});
    });

    const url = `ws://127.0.0.1:${port}/ws`;
    const host = new TestClient(url, 'Host', mapId + "_bounds_host_12345");
    clients.push(host);
    const hostJoined = await host.joined;
    const guest = new TestClient(url, 'Guest', mapId + "_bounds_guest_1234");
    clients.push(guest);
    await guest.joined;

    host.send({ type: 'voteMap', mapId });
    guest.send({ type: 'voteMap', mapId });
    const playing = await host.waitFor(message =>
      message.type === 'phaseChanged' && message.phase === 'playing', 4000);

    host.send({
      type: 'hostSnapshot',
      authorityEpoch: playing.authorityEpoch,
      seq: 1,
      snapshot: {
        players: [{
          id: hostJoined.slotId,
          name: 'Host',
          human: true,
          pos: { x: fromX, y: 0.1, z: fromZ },
          hp: 100,
          alive: true,
          weapons: ['blaster'],
          ammo: {},
        }],
        events: [],
        drops: [],
      },
    });

    const snapshot = await guest.waitFor(message => message.type === 'snapshot' && message.seq === 1);
    const hostState = snapshot.players.find(player => player.id === hostJoined.slotId);
    assert.deepEqual(hostState.pos, { x, y: 0.1, z });
  });
}

test('guest input follows the host spawn and loadout snapshots include dropped weapons', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port);
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });

  const url = `ws://127.0.0.1:${port}/ws`;
  const host = new TestClient(url, 'Host', 'integration_host_token_123456');
  clients.push(host);
  const hostJoined = await host.joined;
  const guest = new TestClient(url, 'Guest', 'integration_guest_token_12345');
  clients.push(guest);
  const guestJoined = await guest.joined;

  host.send({ type: 'voteMap', mapId: 'canopy' });
  guest.send({ type: 'voteMap', mapId: 'canopy' });
  const playing = await host.waitFor(message =>
    message.type === 'phaseChanged' && message.phase === 'playing', 4000);
  const epoch = playing.authorityEpoch;
  const hostSlot = hostJoined.slotId;
  const guestSlot = guestJoined.slotId;
  let snapshotSeq = 1;

  await new Promise(resolveWait => setTimeout(resolveWait, 80));
  host.send({
    type: 'hostSnapshot',
    authorityEpoch: epoch,
    seq: snapshotSeq,
    snapshot: {
      worldTime: 1.25,
      players: [{
        id: hostSlot,
        name: 'Host',
        human: true,
        pos: { x: -22, y: 0.1, z: -22 },
        hp: 100,
        alive: true,
        weapons: ['blaster'],
        ammo: {},
      }],
      events: [],
      drops: [],
    },
  });
  const initialSnapshot = await guest.waitFor(message =>
    message.type === 'snapshot' && message.seq === snapshotSeq);
  const adjustedHostMeta = await host.waitFor(message =>
    message.type === 'lobbyMeta' && message.phase === 'playing' &&
    message.phaseEndsAt > playing.phaseEndsAt);
  assert.ok(adjustedHostMeta.phaseEndsAt >= playing.phaseEndsAt + 50);
  assert.equal(initialSnapshot.phaseEndsAt, adjustedHostMeta.phaseEndsAt);
  assert.equal(initialSnapshot.worldTime, 1.25);
  const canonical = initialSnapshot.players.find(player => player.id === guestSlot).pos;
  const shifted = {
    x: canonical.x + (canonical.x === 0 ? 17 : -Math.sign(canonical.x) * 17),
    y: canonical.y,
    z: canonical.z,
  };
  const grappleAnchor = { x: shifted.x, y: 30, z: shifted.z };
  const sampledAt = Date.now() - 75;

  snapshotSeq++;
  host.send({
    type: 'hostSnapshot',
    authorityEpoch: epoch,
    seq: snapshotSeq,
    snapshot: {
      sampledAt,
      players: [
        {
          id: hostSlot,
          name: 'Host',
          human: true,
          pos: { x: -22, y: 0.1, z: -22 },
          hp: 100,
          alive: true,
          weapons: ['blaster'],
          ammo: {},
        },
        {
          id: guestSlot,
          name: 'Guest',
          human: true,
          pos: shifted,
          vel: { x: 12, y: -3, z: 4 },
          hp: 100,
          shield: 75,
          alive: true,
          weapon: 'scatter',
          weapons: ['blaster', 'scatter'],
          ammo: { scatter: 7 },
          damageMult: 2,
          powerup: { kind: 'silver', timeLeft: 24.5 },
          grapple: true,
          grappleAnchor,
        },
      ],
      events: [{
        type: 'damage',
        attackerId: guestSlot,
        targetId: hostSlot,
        amount: 175,
        headshot: true,
      }],
      drops: [
        {
          id: 'integration:points:1',
          kind: 'points',
          amount: 250,
          pos: { x: 0, y: 0.1, z: 0 },
        },
        {
          id: 'integration:drop:2',
          kind: 'drop',
          weapon: 'scatter',
          amount: 7,
          pos: { x: 1, y: 0.1, z: 0 },
        },
        {
          id: 'integration:gold:3',
          kind: 'gold',
          timeLeft: 12.75,
          pos: { x: 2, y: 0.1, z: 0 },
        },
      ],
      pickups: [
        { id: 'map-3', timer: 22.5 },
        { id: 'invalid-pickup', timer: 10 },
      ],
      targetCooldowns: [
        { id: 'target-poster-0', cooldown: 29.25 },
        { id: 'target-poster-0', cooldown: 5 },
        { id: 'not-a-target', cooldown: 30 },
      ],
    },
  });
  const shiftedSnapshot = await guest.waitFor(message =>
    message.type === 'snapshot' && message.seq === snapshotSeq);
  const guestState = shiftedSnapshot.players.find(player => player.id === guestSlot);
  assert.equal(guestState.weapon, 'scatter');
  assert.deepEqual(guestState.vel, { x: 12, y: -3, z: 4 });
  assert.ok(Math.abs(shiftedSnapshot.sampledAt - sampledAt) < 500);
  assert.deepEqual(guestState.weapons, ['blaster', 'scatter']);
  assert.deepEqual(guestState.ammo, { scatter: 7 });
  assert.equal(guestState.shield, 75);
  assert.equal(guestState.damageMult, 2);
  assert.deepEqual(guestState.powerup, { kind: 'silver', timeLeft: 24.5 });
  assert.equal(guestState.grapple, true);
  assert.deepEqual(guestState.grappleAnchor, grappleAnchor);
  assert.deepEqual(shiftedSnapshot.events, [{
    type: 'damage',
    attackerId: guestSlot,
    targetId: hostSlot,
    amount: 175,
    headshot: true,
  }]);
  assert.deepEqual(shiftedSnapshot.pickups, [{ id: 'map-3', timer: 22.5 }]);
  assert.deepEqual(shiftedSnapshot.drops.map(drop => ({
    id: drop.id,
    kind: drop.kind,
    weapon: drop.weapon,
    amount: drop.amount,
    timeLeft: drop.timeLeft,
  })), [
    { id: 'integration:points:1', kind: 'points', weapon: undefined, amount: 250, timeLeft: undefined },
    { id: 'integration:drop:2', kind: 'drop', weapon: 'scatter', amount: 7, timeLeft: undefined },
    { id: 'integration:gold:3', kind: 'gold', weapon: undefined, amount: 0, timeLeft: 12.75 },
  ]);
  assert.deepEqual(shiftedSnapshot.targetCooldowns, [
    { id: 'target-poster-0', cooldown: 29.25 },
  ]);

  const inputSampledAt = Date.now() - 40;
  guest.send({
    type: 'input',
    authorityEpoch: epoch,
    seq: 1,
    sampledAt: inputSampledAt,
    pos: shifted,
    vel: { x: 0, y: 0, z: 0 },
    alive: true,
    weapon: 'scatter',
    grappleAnchor,
  });
  const accepted = await host.waitFor(message =>
    message.type === 'remoteInput' &&
    message.slotId === guestSlot &&
    message.input.seq === 1);
  assert.deepEqual(accepted.input.pos, shifted);
  assert.ok(Math.abs(accepted.input.sampledAt - inputSampledAt) < 500);
  assert.equal(accepted.input.weapon, 'scatter');
  assert.deepEqual(accepted.input.grappleAnchor, grappleAnchor);

  await new Promise(resolveWait => setTimeout(resolveWait, 350));
  const recoveryPos = {
    ...shifted,
    x: shifted.x >= 0 ? shifted.x - 45 : shifted.x + 45,
  };
  guest.send({
    type: 'input',
    authorityEpoch: epoch,
    seq: 2,
    sampledAt: Date.now(),
    pos: recoveryPos,
    vel: { x: 19.5, y: 0, z: 0 },
    alive: true,
    weapon: 'scatter',
  });
  const recoveredInput = await host.waitFor(message =>
    message.type === 'remoteInput' &&
    message.slotId === guestSlot &&
    message.input.seq === 2);
  assert.deepEqual(recoveredInput.input.pos, recoveryPos);

  snapshotSeq++;
  host.send({
    type: 'hostSnapshot',
    authorityEpoch: epoch,
    seq: snapshotSeq,
    snapshot: {
      players: [
        {
          id: hostSlot,
          name: 'Host',
          human: true,
          pos: { x: -22, y: 0.1, z: -22 },
          hp: 100,
          alive: true,
          weapons: ['blaster'],
          ammo: {},
        },
        {
          id: guestSlot,
          name: 'Guest',
          human: true,
          pos: shifted,
          hp: 0,
          alive: false,
          respawn: 3,
          weapons: ['blaster', 'scatter'],
          ammo: { scatter: 7 },
        },
      ],
      events: [],
      drops: [],
    },
  });
  await guest.waitFor(message => message.type === 'snapshot' && message.seq === snapshotSeq);

  const respawned = { x: 22, y: 0.1, z: 22 };
  snapshotSeq++;
  host.send({
    type: 'hostSnapshot',
    authorityEpoch: epoch,
    seq: snapshotSeq,
    snapshot: {
      players: [
        {
          id: hostSlot,
          name: 'Host',
          human: true,
          pos: { x: -22, y: 0.1, z: -22 },
          hp: 100,
          alive: true,
          weapons: ['blaster'],
          ammo: {},
        },
        {
          id: guestSlot,
          name: 'Guest',
          human: true,
          pos: respawned,
          hp: 100,
          alive: true,
          weapons: ['blaster'],
          ammo: {},
        },
      ],
      events: [],
      drops: [],
    },
  });
  await guest.waitFor(message => message.type === 'snapshot' && message.seq === snapshotSeq);
  guest.send({
    type: 'input',
    authorityEpoch: epoch,
    seq: 3,
    pos: respawned,
    vel: { x: 0, y: 0, z: 0 },
    alive: true,
    weapon: 'blaster',
  });
  const acceptedRespawn = await host.waitFor(message =>
    message.type === 'remoteInput' &&
    message.slotId === guestSlot &&
    message.input.seq === 3);
  assert.deepEqual(acceptedRespawn.input.pos, respawned);
});

test('stalled clients do not ping-pong host authority and restart the match', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port, {
    HOST_SNAPSHOT_TIMEOUT_MS: '200',
    HOST_INITIAL_SNAPSHOT_TIMEOUT_MS: '200',
  });
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });

  const url = `ws://127.0.0.1:${port}/ws`;
  const first = new TestClient(url, 'First', 'failover_first_token_12345');
  clients.push(first);
  await first.joined;
  const second = new TestClient(url, 'Second', 'failover_second_token_1234');
  clients.push(second);
  await second.joined;

  await first.waitFor(message =>
    message.type === 'phaseChanged' && message.phase === 'playing', 4000);
  first.messages = [];
  second.messages = [];

  // Neither rendered client publishes snapshots. Authority may fail over once,
  // but it must not bounce back to the already-stalled host every timeout.
  await new Promise(resolveWait => setTimeout(resolveWait, 1100));
  const firstChanges = first.messages.filter(message => message.type === 'hostChanged');
  const secondChanges = second.messages.filter(message => message.type === 'hostChanged');
  assert.equal(firstChanges.length, 1);
  assert.equal(secondChanges.length, 1);
  assert.equal(firstChanges[0].authorityEpoch, secondChanges[0].authorityEpoch);
});

test('initial host loading grace is longer than the runtime snapshot timeout', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port, {
    HOST_SNAPSHOT_TIMEOUT_MS: '200',
    HOST_INITIAL_SNAPSHOT_TIMEOUT_MS: '900',
  });
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });

  const url = `ws://127.0.0.1:${port}/ws`;
  const host = new TestClient(url, 'Loading Host', 'loading_host_token_12345678');
  clients.push(host);
  await host.joined;
  const guest = new TestClient(url, 'Loading Guest', 'loading_guest_token_123456');
  clients.push(guest);
  await guest.joined;
  await host.waitFor(message =>
    message.type === 'phaseChanged' && message.phase === 'playing', 4000);
  host.messages = [];
  guest.messages = [];

  await new Promise(resolveWait => setTimeout(resolveWait, 450));
  assert.equal(host.messages.some(message => message.type === 'hostChanged'), false);
  assert.equal(guest.messages.some(message => message.type === 'hostChanged'), false);

  const changed = await guest.waitFor(message => message.type === 'hostChanged', 2000);
  assert.equal(changed.isHost, true);
});

test('host failover carries combat state forward and pauses the match clock', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port, {
    HOST_SNAPSHOT_TIMEOUT_MS: '200',
    HOST_INITIAL_SNAPSHOT_TIMEOUT_MS: '200',
  });
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });

  const url = `ws://127.0.0.1:${port}/ws`;
  const host = new TestClient(url, 'Host', 'handoff_host_token_123456789');
  clients.push(host);
  const hostJoined = await host.joined;
  const guest = new TestClient(url, 'Guest', 'handoff_guest_token_12345678');
  clients.push(guest);
  const guestJoined = await guest.joined;
  const playing = await host.waitFor(message =>
    message.type === 'phaseChanged' && message.phase === 'playing', 4000);

  host.send({
    type: 'hostSnapshot',
    authorityEpoch: playing.authorityEpoch,
    seq: 1,
    snapshot: {
      players: [
        {
          id: hostJoined.slotId,
          name: 'Host',
          human: true,
          pos: { x: -10, y: 0.1, z: -10 },
          hp: 43,
          shield: 0,
          alive: true,
          score: 750,
          kills: 3,
          deaths: 2,
          weapon: 'hyper',
          weapons: ['blaster', 'hyper'],
          ammo: { hyper: 3 },
        },
        {
          id: guestJoined.slotId,
          name: 'Guest',
          human: true,
          pos: { x: 10, y: 0.1, z: 10 },
          hp: 100,
          shield: 29,
          alive: true,
          score: 500,
          kills: 2,
          deaths: 1,
          weapon: 'scatter',
          weapons: ['blaster', 'scatter'],
          ammo: { scatter: 4 },
          powerup: { kind: 'gold', timeLeft: 17 },
        },
      ],
      scores: { blue: 1250, red: 900 },
      events: [{ type: 'damage', attackerId: hostJoined.slotId, targetId: guestJoined.slotId, amount: 68 }],
      drops: [],
      pickups: [{ id: 'map-2', timer: 15 }],
    },
  });
  await guest.waitFor(message => message.type === 'snapshot' && message.seq === 1);

  const changed = await guest.waitFor(message =>
    message.type === 'hostChanged' &&
    message.isHost === true &&
    message.authorityEpoch > playing.authorityEpoch, 3000);
  assert.ok(changed.snapshot);
  assert.equal(changed.snapshot.authorityEpoch, changed.authorityEpoch);
  assert.equal(changed.phaseEndsAt, changed.snapshot.phaseEndsAt);
  assert.equal(Number.isFinite(changed.snapshot.phaseEndsAt), true);
  assert.ok(changed.snapshot.phaseEndsAt > playing.phaseEndsAt);
  assert.deepEqual(changed.snapshot.events, []);
  assert.deepEqual(changed.snapshot.pickups, [{ id: 'map-2', timer: 15 }]);

  const restoredHost = changed.snapshot.players.find(player => player.id === hostJoined.slotId);
  const restoredGuest = changed.snapshot.players.find(player => player.id === guestJoined.slotId);
  assert.equal(restoredHost.hp, 43);
  assert.equal(restoredHost.score, 750);
  assert.equal(restoredHost.weapon, 'hyper');
  assert.deepEqual(restoredHost.ammo, { hyper: 3 });
  assert.equal(restoredGuest.shield, 29);
  assert.equal(restoredGuest.damageMult, 3);
  assert.deepEqual(restoredGuest.powerup, { kind: 'gold', timeLeft: 17 });
});


test('shot requests, life and seam frames survive relay and acknowledgements survive host handoff', {
  skip: typeof WebSocket === 'undefined' ? 'Requires Node WebSocket' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port, {HOST_SNAPSHOT_TIMEOUT_MS:'500',HOST_INITIAL_SNAPSHOT_TIMEOUT_MS:'500'});
  const clients=[];
  t.after(async()=>{for(const c of clients)c.close();server.kill('SIGTERM');await once(server,'exit').catch(()=>{});});
  const host=new TestClient(`ws://127.0.0.1:${port}/ws`,'Host','shots_host_123456789');clients.push(host);const h=await host.joined;
  const guest=new TestClient(`ws://127.0.0.1:${port}/ws`,'Guest','shots_guest_12345678');clients.push(guest);const g=await guest.joined;
  host.send({type:'voteMap',mapId:'bloom'});guest.send({type:'voteMap',mapId:'bloom'});
  const playing=await host.waitFor(m=>m.type==='phaseChanged'&&m.phase==='playing',4000);
  const player=(id)=>({id,pos:{x:20,y:0,z:0},vel:{x:0,y:0,z:0},hp:100,alive:true,weapons:['blaster','scatter'],ammo:{scatter:5},weapon:'scatter'});
  host.send({type:'hostSnapshot',authorityEpoch:playing.authorityEpoch,seq:1,snapshot:{players:[player(h.slotId),player(g.slotId)],events:[],drops:[]}});
  await guest.waitFor(m=>m.type==='snapshot'&&m.seq===1);
  const request={seq:1,weapon:'scatter',life:0,sampledAt:Date.now(),aim:{x:1,y:0,z:0},up:{x:1,y:0,z:0}};
  guest.send({type:'input',authorityEpoch:playing.authorityEpoch,seq:1,pos:{x:20,y:0,z:0},vel:{x:0,y:0,z:0},firing:false,shots:[request],life:0,motionEpoch:3});
  const input=(await host.waitFor(m=>m.type==='remoteInput'&&m.input.seq===1)).input;
  assert.equal(input.firing,false);assert.deepEqual(input.shots,[request]);assert.equal(input.motionEpoch,3);
  const vrRequest = {...request, seq:2, vrMuzzle:{x:30,y:40,z:0}, handSide:-1};
  guest.send({type:'input',authorityEpoch:playing.authorityEpoch,seq:2,pos:{x:20,y:0,z:0},vel:{x:0,y:0,z:0},shots:[vrRequest],life:0});
  const vrInput=(await host.waitFor(m=>m.type==='remoteInput'&&m.input.seq===2)).input;
  assert.ok(Math.abs(Math.hypot(...Object.values(vrInput.shots[0].vrMuzzle))-1.5)<1e-10);
  assert.deepEqual(vrInput.shots[0].aim,request.aim);
  assert.equal(vrInput.shots[0].handSide,-1);

  host.send({type:'hostSnapshot',authorityEpoch:playing.authorityEpoch,seq:2,snapshot:{shotProtocol:1,players:[player(h.slotId),{...player(g.slotId),shotAck:1,motionEpoch:3,aim:{x:1,y:0,z:0},up:{x:1,y:0,z:0},ammo:{scatter:4}}],events:[],drops:[]}});
  const snap=await guest.waitFor(m=>m.type==='snapshot'&&m.seq===2);
  assert.equal(snap.shotProtocol,1);
  const state=snap.players.find(p=>p.id===g.slotId);assert.equal(state.shotAck,1);assert.equal(state.motionEpoch,3);assert.deepEqual(state.up,{x:1,y:0,z:0});assert.deepEqual(state.aim,{x:1,y:0,z:0});
  const changed=await guest.waitFor(m=>m.type==='hostChanged'&&m.isHost,2000);
  assert.equal(changed.mapId, 'bloom');
  assert.equal(changed.snapshot.players.find(p=>p.id===g.slotId).shotAck,1);
});

test('compact inputs, Sanctum portal teleports, and WebRTC rtcSignal relay work end to end', {
  skip: typeof WebSocket === 'undefined' ? 'Requires Node WebSocket' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port);
  const clients = [];
  t.after(async () => {
    for (const c of clients) c.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });
  const url = `ws://127.0.0.1:${port}/ws`;
  const host = new TestClient(url, 'Host', 'p2p_host_token_12345678');
  clients.push(host);
  const h = await host.joined;
  const guest = new TestClient(url, 'Guest', 'p2p_guest_token_1234567');
  clients.push(guest);
  const g = await guest.joined;

  host.send({ type: 'voteMap', mapId: 'sanctum' });
  guest.send({ type: 'voteMap', mapId: 'sanctum' });
  const playing = await host.waitFor(m => m.type === 'phaseChanged' && m.phase === 'playing', 4000);
  const epoch = playing.authorityEpoch;
  const guestConnId = playing.slots.find(s => s.id === g.slotId).connId;

  // Compact packed input at Sanctum NE portal entrance, then immediate portal jump to SW exit.
  host.send({
    type: 'hostSnapshot',
    authorityEpoch: epoch,
    seq: 1,
    snapshot: {
      players: [
        { id: h.slotId, pos: { x: 0, y: 0.1, z: 0 }, hp: 100, alive: true },
        { id: g.slotId, pos: { x: 28, y: 0.1, z: 45.8 }, hp: 100, alive: true },
      ],
      events: [],
      drops: [],
    },
  });
  await guest.waitFor(m => m.type === 'snapshot' && m.seq === 1);

  guest.send({
    t: 'i',
    e: epoch,
    q: 1,
    p: [28, 0.1, 45.9],
    v: [0, 0, 8],
    y: 0,
    pi: 0,
    a: [0, 0, -1],
    s: Date.now(),
    w: 'blaster',
    l: 0,
  });
  const firstIn = await host.waitFor(m => m.type === 'remoteInput' && m.input.seq === 1);
  assert.equal(firstIn.input.pos.x, 28);

  // Jump ~106m immediately through the Sanctum corner portal; server must accept without stalling.
  guest.send({
    t: 'i',
    e: epoch,
    q: 2,
    p: [-28, 0.1, -44.5],
    v: [0, 0, 0],
    y: 0,
    pi: 0,
    a: [0, 0, -1],
    s: Date.now(),
    w: 'blaster',
    l: 0,
    me: 1,
  });
  const portalIn = await host.waitFor(m => m.type === 'remoteInput' && m.input.seq === 2);
  assert.equal(portalIn.input.pos.x, -28);
  assert.equal(portalIn.input.motionEpoch, 1);

  // WebRTC signaling relay between host and guest.
  host.send({
    type: 'rtcSignal',
    to: guestConnId,
    authorityEpoch: epoch,
    signal: { kind: 'offer', sdp: { type: 'offer', sdp: 'v=0' } },
  });
  const offer = await guest.waitFor(m => m.type === 'rtcSignal' && m.signal?.kind === 'offer');
  assert.equal(offer.fromSlotId, h.slotId);
  assert.equal(offer.signal.sdp.sdp, 'v=0');
});

test('compact relay stays compatible, gives late joiners a base and preserves host migration', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port);
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });
  const join = async (name, compact = 1) => {
    const client = new TestClient(`ws://127.0.0.1:${port}/ws`, name, name + '_relay_resume_token', { compact });
    clients.push(client);
    await client.joined;
    return client;
  };
  const host = await join('Host');
  const guest = await join('Guest');
  const legacy = await join('Legacy', 0);
  host.send({ type: 'voteMap', mapId: 'pinball' });
  const playing = await host.waitFor(msg => msg.type === 'phaseChanged' && msg.phase === 'playing');
  const { authorityEpoch, slots, mapId } = playing;
  assert.equal(mapId, 'pinball');
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const send = seq => {
    const snapshot = encoder.encode({
      ...playing, seq, sampledAt: Date.now(), shotProtocol: 1, worldTime: seq * .025,
      scores: { blue: seq * 100, red: 0 }, jackpot: [0, slots[1].id, seq * 10, 0],
      players: slots.filter(s => s.human).map((s, i) => ({
        ...s, pos: { x: seq + i, y: 4, z: 28 }, hp: 100, score: i ? 0 : seq * 100,
      })),
    });
    host.send({ type: 'hostSnapshot', authorityEpoch, seq, snapshot });
  };
  for (const seq of [1, 2]) {
    send(seq);
    const packet = await guest.waitFor(m => m.q === seq);
    assert.equal(packet.t, seq === 1 ? 'sk' : 'sd');
    const state = decoder.decode(packet);
    const previousFormat = await legacy.waitFor(m => m.type === 'snapshot' && m.seq === seq);
    assert.ok(JSON.stringify(packet).length < JSON.stringify(previousFormat).length * .5);
    assert.equal(state.players[0].pos.x, seq);
    assert.equal(state.scores.blue, seq * 100);
    assert.deepEqual(state.jackpot, previousFormat.jackpot);
    assert.equal(state.jackpot[2], seq * 10);
  }
  const late = await join('Late');
  send(3);
  const first = await late.waitFor(m => m.q === 3);
  assert.equal(first.t, 'sk');
  assert.equal(new SnapshotDeltaDecoder().decode(first).players.length, 4);
  host.send({ type: 'leaveLobby' });
  const migration = await guest.waitFor(m => m.type === 'hostChanged' && m.authorityEpoch > authorityEpoch);
  assert.equal(migration.isHost, true);
  assert.equal(migration.snapshot.jackpot[2], 30);
  assert.equal(migration.snapshot.scores.blue, 300);
});

test('eight-player room waits for its host, isolates matchmaking and sends smaller motion updates', {
  skip: typeof WebSocket === 'undefined' ? 'Requires the Node WebSocket client' : false,
}, async (t) => {
  const port = await freePort();
  const server = await startServer(port, { VOTE_TIME: '0.18' });
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.close();
    server.kill('SIGTERM');
    await once(server, 'exit').catch(() => {});
  });
  const connect = async options => {
    const n = clients.length;
    const player = new TestClient(`ws://127.0.0.1:${port}/ws`, 'Runner' + n, 'large_room_resume_token_' + n, options);
    clients.push(player);
    return player.joined;
  };
  const { lobbyId, room } = await connect({ createRoom: true, compact: 1 });
  assert.match(room, /^[A-F\d]{8}$/);
  const outsider = await connect({});
  assert.notEqual(outsider.lobbyId, lobbyId);
  for (let i = 1; i < 8; i++) {
    const player = await connect({ room: room.toLowerCase(), compact: i === 1 ? 0 : 1 });
    assert.equal(player.lobbyId, lobbyId);
  }
  const [host, , legacy, guest] = clients;
  guest.send({ type: 'voteMap', mapId: 'pinball' });
  guest.send({ type: 'startRoom' });
  await clients[1].waitFor(msg => msg.type === 'phaseChanged' && msg.phase === 'playing');
  assert.equal(host.messages.some(msg => msg.type === 'phaseChanged'), false);
  host.send({ type: 'startRoom' });
  const phase = await host.waitFor(msg => msg.type === 'phaseChanged' && msg.phase === 'playing');
  assert.equal(phase.mapId, 'pinball');
  const encoder = new SnapshotDeltaEncoder();
  const frames = 42;
  for (let seq = 1; seq <= frames; seq++) {
    const players = phase.slots.map((s, i) => ({
      ...s, pos: { x: i * 3 - 10, y: 0, z: 20 - seq / 4 }, vel: { x: 0, y: 0, z: -10 },
      yaw: seq * .01, pitch: i * .05, hp: 100, score: seq * i, weapons: ['blaster', 'pulsar'],
      ammo: { pulsar: 59 }, aim: { x: Math.sin(seq * .01), y: 0, z: -Math.cos(seq * .01) },
    }));
    const snapshot = encoder.encode({ ...phase, seq, sampledAt: Date.now(), worldTime: seq / 40, players });
    host.send({ type: 'hostSnapshot', authorityEpoch: phase.authorityEpoch, seq, snapshot });
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  await legacy.waitFor(m => m.type === 'snapshot' && m.seq === frames);
  const size = messages => messages.reduce((n, m) => n + Buffer.byteLength(JSON.stringify(m)), 0);
  const fullSize = size(legacy.messages.filter(m => m.type === 'snapshot'));
  for (const client of clients.slice(3)) {
    await client.waitFor(m => m.q === frames);
    const decoder = new SnapshotDeltaDecoder();
    const packets = client.messages.filter(m => ['sd', 'sk'].includes(m.t));
    assert.equal(packets.length, frames);
    const received = packets.map(m => decoder.decode(m));
    assert.ok(received.every(s => s.players.length === 8));
    assert.equal(received.at(-1).players.at(-1).score, frames * 7);
    const compactSize = size(packets);
    assert.ok(compactSize < fullSize * .3);
    if (client === guest) t.diagnostic(`42 frames per guest: ${compactSize} compact bytes vs ${fullSize} full bytes`);
  }
});
