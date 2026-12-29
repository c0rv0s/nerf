import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';

import {
  chooseCombatIntent,
  combatTargetScore,
  leadTarget, pickupUtility, skirtGap, teammateInCombat,
} from '../src/bot-strategy.js';
import { weaponShotCooldown } from '../src/weapon-cadence.js';

const bot = (extra = {}) => ({
  hp: 100, shield: 0, score: 1000, weapons: { blaster: true, pulsar: true },
  ammo: { blaster: Infinity, pulsar: 0 }, speedMult: 1, ...extra,
});

test('a runner at the inner lip follows the ring instead of steering into the hole', () => {
  const pos={x:44,z:0}, velocity={x:-4,z:3};
  const steer=skirtGap(pos,velocity,41,0,(x,z)=>Math.hypot(x,z)>=43);
  assert.ok(steer.x>0 && steer.z>0);
  assert.deepEqual(skirtGap(pos,velocity,41,0,(x,z)=>Math.abs(z)<1 && x>43),{x:1,z:0});
  assert.deepEqual(skirtGap(pos,velocity,41,0,()=>false),{x:0,z:0});
});

test('only one teammate investigates a sighting, using the reported position', () => {
  const runner = { alive:true, team:'blue', pos:new Vector3() };
  const rival = { alive:true, team:'red', pos:new Vector3(1,0,0) };
  const report = { ...runner, target:rival, _lastSeenTargetPos:new Vector3(54,0,0) };
  const remote = { ...report, _lastSeenTargetPos:new Vector3(88,0,0) };
  const group = [runner, rival, report];
  assert.equal(teammateInCombat(runner, group), report);
  assert.equal(teammateInCombat(runner, [runner, rival, remote]), null);
  assert.equal(teammateInCombat({...runner,team:'ffa-1'}, group), null);
  group.push({ ...runner, _strategyGoal:rival });
  assert.equal(teammateInCombat(runner, group), null);
  group.pop();
  rival.alive = false;
  assert.equal(teammateInCombat(runner, group), null);
});

test('bots prefer a nearby leader over an equally healthy low scorer', () => {
  const self = bot();
  const leader = { hp: 100, shield: 0, score: 5000 };
  const trailer = { hp: 100, shield: 0, score: 300 };
  assert.ok(
    combatTargetScore(self, leader, 24, { isLeader: true }) >
    combatTargetScore(self, trailer, 15),
  );
});

test('low health makes reachable sustain more valuable than ordinary loot', () => {
  const self = bot({ hp: 28 });
  const context = { leaderScore: 3000, weaponPickupAmmo: { pulsar: 60 } };
  const health = pickupUtility(self, { kind: 'health' }, 22, context);
  const ammo = pickupUtility(self, { kind: 'ammo', weapon: 'pulsar' }, 10, context);
  assert.ok(health > ammo);
});

test('bots seek ammo for owned dry weapons but ignore ammo for unowned weapons', () => {
  const self = bot();
  const context = { leaderScore: 1000, weaponPickupAmmo: { pulsar: 60, hyper: 5 } };
  assert.ok(pickupUtility(self, { kind: 'ammo', weapon: 'pulsar' }, 12, context) > 0);
  assert.equal(pickupUtility(self, { kind: 'ammo', weapon: 'hyper' }, 2, context), -Infinity);
});

test('bots value the second Secret Shot only until dual wield is equipped', () => {
  const pickup = { kind: 'dual-blaster' };
  const context = { leaderScore: 1000 };
  assert.ok(pickupUtility(bot({ dualBlaster: false }), pickup, 12, context) > 0);
  assert.equal(pickupUtility(bot({ dualBlaster: true }), pickup, 12, context), -Infinity);
});

test('a healthy trailing bot attacks while a hurt leader preserves its life', () => {
  const enemy = { hp: 100, shield: 0 };
  assert.equal(chooseCombatIntent(bot({ score: 500 }), enemy, null, { leaderScore: 4000 }), 'engage');
  assert.equal(chooseCombatIntent(bot({ hp: 45, score: 4000 }), enemy, null, { leaderScore: 4000 }), 'evade');
});

test('bot weapon cooldown preserves each weapon fire rate', () => {
  const secretShot = weaponShotCooldown(3.2, 1, 0.1);
  const pulsator = weaponShotCooldown(9, 1, 0.1);
  assert.ok(pulsator < secretShot / 2);
  assert.equal(weaponShotCooldown(3.2, 2, 0), 1 / 6.4);
});

test('bots aim beams directly and lob heavy rounds above moving targets', () => {
  const target = new Vector3(0,1,38), origin = new Vector3(0,1,0), velocity = new Vector3(10,0,0);
  leadTarget(target,origin,velocity,{ speed:0, beam:true },25);
  assert.deepEqual(target.toArray(), [0,1,38]);
  leadTarget(target,origin,velocity,{ speed:38, gravity:true },25);
  assert.deepEqual(target.toArray(), [4,11,38]);
});

test('crowding splits long pickup races without driving bots away from a close fight', () => {
  const item = {kind:'silver'};
  const pressure = { ahead:1, crowd:2 };
  assert.ok(pickupUtility(bot(),item,24,{ahead:1,crowd:1}) > pickupUtility(bot(),{kind:'weapon'},31));
  assert.ok(pickupUtility(bot(),item,24,pressure) < pickupUtility(bot(),{kind:'weapon'},31));
  assert.equal(pickupUtility(bot(),item,5,pressure),pickupUtility(bot(),item,5));
  const hurt = bot({hp:22});
  assert.ok(pickupUtility(hurt,{kind:'health'},25,pressure) > pickupUtility(hurt,item,25));
});

test('a quiet bot seeks a duel without joining a pileup or delaying healing', () => {
  const score = (self, kind, rivals, quiet) =>
    pickupUtility(self, {kind}, 29, {ahead:1, crowd:rivals, rivals, quiet});
  assert.ok(score(bot(), 'shield', 1, true) > score(bot(), 'shield', 1, false));
  assert.equal(score(bot(), 'shield', 2, true), score(bot(), 'shield', 2, false));
  const hurt = bot({hp:33});
  assert.equal(score(hurt, 'health', 1, true), score(hurt, 'health', 1, false));
});
