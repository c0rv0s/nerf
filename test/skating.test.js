import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createSkaterRig, poseSkater, WHEEL_RADIUS } from '../src/skating.js';

const forward = new Vector3(0,0,8.2), facing = new Quaternion(), up = new Vector3(0,1,0);
const point = bone => new Vector3().setFromMatrixPosition(bone.matrixWorld);
const step = (rig, velocity = forward, grounded = true, dt = 1/120) =>
  poseSkater(rig,dt,facing,velocity,grounded,0,0,false,0);

function clearance(leg, slope) {
  const axle = new Vector3(1,0,0).transformDirection(leg.foot.matrixWorld);
  const tilt = Math.abs(axle.dot(slope));
  const bottom = WHEEL_RADIUS*Math.sqrt(1-tilt**2) + .036*tilt;
  return Math.min(...leg.wheels.map(w => point(w).dot(slope)-bottom));
}

test('a stride transfers weight over one rolling skate and recovers the other', () => {
  const rig = createSkaterRig(false);
  for (let n=0;n<120;n++) step(rig);
  const loaded = [0,0], pushed = [0,0];
  for (let n=0;n<120;n++) {
    step(rig);
    const offsets = rig.legs.map(l => clearance(l,up));
    assert.ok(Math.abs(Math.min(...offsets)) < .004);
    for (const [i,leg] of rig.legs.entries()) {
      const s = 2*i-1;
      if (s*rig.hips.position.x > .08 && offsets[i] < .005 && offsets[1-i] > .03) loaded[i]++;
      if (s*point(leg.foot).x > .395 && point(leg.foot).z < -.16) pushed[i]++;
      assert.ok(leg.spin > 0);
    }
  }
  assert.ok(loaded.every(n => n>10) && pushed.every(n => n>10));
});

test('downhill wheels stay planted without collapsing the knees', () => {
  for (const slope of [new Vector3(.6,1,0),new Vector3(0,1,-.6),new Vector3(1,1,.2)]) {
    const rig = createSkaterRig(false);
    rig.slope.copy(slope).normalize();
    for (let n=0;n<150;n++) {
      step(rig);
      const low = Math.min(...rig.legs.map(l => clearance(l,rig.slope)));
      assert.ok(Math.abs(low) < .005);
      assert.ok(rig.hips.position.y > .54);
      for (const leg of rig.legs) assert.ok(point(leg.foot).distanceTo(leg.ankle) < .0001);
    }
  }
});

test('a backward cut rolls both skates in reverse and settles at rest', () => {
  const rig = createSkaterRig(false), reverse = forward.clone().negate();
  for (let n=0;n<240;n++) {
    step(rig,reverse);
    if (n<90) continue;
    for (const leg of rig.legs) {
      assert.ok(leg.spin < 0);
      assert.ok(Math.abs(clearance(leg,up)) < .006);
    }
  }
  const phase = rig.phase;
  for (let n=0;n<120;n++) step(rig,new Vector3());
  assert.equal(phase,rig.phase);
  assert.ok(Math.abs(rig.hips.position.x) < .001);
  assert.ok(rig.legs.every(leg => leg.spin === 0));
});

test('banking and strafing leave both blasters on target', () => {
  const rig = createSkaterRig(false), pitch = .37;
  const aim = new Vector3(0,Math.sin(pitch),Math.cos(pitch));
  for (let n=0;n<90;n++) {
    const velocity = forward.clone().applyAxisAngle(up,n/60);
    poseSkater(rig,1/120,facing,velocity,true,pitch,1,true,0);
    for (const arm of rig.arms) {
      assert.ok(new Vector3(0,0,1).transformDirection(arm.matrixWorld).distanceTo(aim)<.0001);
    }
  }
  assert.ok(rig.bank > .13 && rig.steer > .95);
});

test('airborne skaters tuck at the apex, then resume gliding on landing', () => {
  const rig = createSkaterRig(false);
  for (let n=0;n<80;n++) step(rig);
  const phase = rig.phase;
  for (let n=0;n<45;n++) step(rig,forward,false);
  assert.equal(rig.phase,phase);
  assert.ok(rig.legs.every(l => clearance(l,up) > .065));
  for (let n=0;n<80;n++) step(rig);
  assert.notEqual(rig.phase,phase);
  assert.ok(Math.min(...rig.legs.map(l => clearance(l,up))) < .005);
});

test('mounted riders keep their boots in the stirrups', () => {
  const rig = createSkaterRig(true);
  for (let n=0;n<90;n++) step(rig);
  assert.equal(rig.phase,0);
  for (const leg of rig.legs) {
    assert.equal(leg.spin,0);
    assert.equal(leg.lower.rotation.x,1.33);
  }
});
