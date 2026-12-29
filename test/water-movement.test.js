import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearDrowningState, DROWNING_GRACE_SECONDS, waterSpeedMultiplier, waterVerticalInput, liftCurrent, needsAir,
} from '../src/water-movement.js';

const characterAt = (y) => ({
  pos: { y },
  height: 1.8,
  eyeHeight: 1.6,
});
const water = { surfaceY: 1 };

test('drowning begins after a 30-second underwater grace period', () => {
  assert.equal(DROWNING_GRACE_SECONDS, 30);
});

test('water below knee height only slows movement by 10%', () => {
  assert.equal(waterSpeedMultiplier(characterAt(0.11), water), 0.9);
});

test('knee-deep and deeper wading slows movement by 32%', () => {
  assert.equal(waterSpeedMultiplier(characterAt(0.1), water), 0.68);
  assert.equal(waterSpeedMultiplier(characterAt(-0.5), water), 0.68);
});

test('fully underwater swimming only slows movement by 18%', () => {
  assert.equal(waterSpeedMultiplier(characterAt(-0.71), water), 0.82);
});

test('movement outside water is unchanged', () => {
  assert.equal(waterSpeedMultiplier(characterAt(0), null), 1);
});

test('Space swims up and Shift dives in ordinary underwater movement', () => {
  assert.equal(waterVerticalInput({ Space: true }, {}, false), 'up');
  assert.equal(waterVerticalInput({ ShiftLeft: true }, {}, false), 'down');
  assert.equal(waterVerticalInput({ ShiftRight: true }, {}, false), 'down');
  assert.equal(waterVerticalInput({}, {}, false), 'neutral');
});

test('Space wins when swim-up and dive are pressed together', () => {
  assert.equal(waterVerticalInput({ Space: true, ShiftLeft: true }, {}, false), 'up');
});

test('Red Rock gallop reserves Shift instead of diving', () => {
  assert.equal(waterVerticalInput({ ShiftLeft: true }, { mounted: true }, false), 'neutral');
});

test('an equipped Canopy grapple reserves Shift, but an unequipped one does not', () => {
  const canopy = { grappleEnabled: true };
  assert.equal(waterVerticalInput({ ShiftLeft: true }, canopy, true), 'neutral');
  assert.equal(waterVerticalInput({ ShiftLeft: true }, canopy, false), 'down');
});

test('clearing drowning state resets breath, damage, and active flags', () => {
  const character = {
    _drownT: 47,
    _drownDamageT: 0.8,
    _drowning: true,
  };
  const submergedSeconds = clearDrowningState(character);
  assert.equal(submergedSeconds, 47);
  assert.deepEqual(character, {
    _drownT: 0,
    _drownDamageT: 0,
    _drowning: false,
  });
});

test('a reef vent only assists an ascent below the surface', () => {
  const zone = { surfaceY:18, vents:[{x:3,z:4,y:-38,radius:3.65}] };
  const pos = {x:3,y:-33,z:4};
  assert.equal(liftCurrent(zone, pos, 9), 21);
  assert.equal(liftCurrent(zone, pos, -7), -7);
  assert.equal(liftCurrent(zone, pos, .15), .15);
  assert.equal(liftCurrent(zone, {...pos,x:7}, 9), 9);
  assert.equal(liftCurrent(zone, {...pos,y:15}, 9), 9);
  assert.equal(liftCurrent(water, pos, 9), 9);
});

test('a deep swim requires an earlier ascent', () => {
  assert.equal(needsAir(23, 56, 9.84), true);
  assert.equal(needsAir(23, 10, 9.84), false);
  assert.equal(needsAir(28, 10, 9.84), true);
});
