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

test('mounted boots follow both stirrups when the rider aims across a galloping horse', () => {
  const rig = createSkaterRig(true);
  const horse = rig.horse = { rotation:{y:0}, position:new Vector3() };
  const aim = new Vector3(0,Math.sin(.23),Math.cos(.23));
  for (let i=0;i<120;i++) {
    horse.rotation.y = i*Math.PI/60;
    horse.position.y = Math.abs(Math.sin(i*.16))*.035;
    poseSkater(rig,1/60,facing,forward,true,.23,0,true,0);
    assert.equal(rig.phase,0);
    for (const [j,leg] of rig.legs.entries()) {
      const boot = point(leg.foot).sub(horse.position).applyAxisAngle(up,-horse.rotation.y);
      assert.ok(boot.distanceTo(new Vector3((2*j-1)*.573,.175,.058))<.003);
      assert.equal(leg.wheels.length,0);
      assert.equal(leg.spin,0);
    }
    for (const arm of rig.arms) {
      assert.ok(new Vector3(0,0,1).transformDirection(arm.matrixWorld).distanceTo(aim)<.0001);
    }
  }
});

test('both skis stay parallel on the fall line, halfpipe walls and backward runs', () => {
  for(const normal of [new Vector3(0,1,.25),new Vector3(-1.2,1,.25),new Vector3(.7,1,0)]) {
    const rig = createSkaterRig(false,true);
    rig.slope.copy(normal).normalize();
    for(const v of [forward,forward.clone().negate(),new Vector3(20,0,0)]) {
      for(let j=0;j<150;j++)step(rig,v);
      const dirs = [];
      for(const leg of rig.legs) {
        assert.equal(leg.wheels.length,0);
        assert.ok(leg.ankle.distanceTo(point(leg.foot))<.0001);
        const base = new Vector3(0,-.145,0).applyMatrix4(leg.foot.matrixWorld);
        assert.ok(Math.abs(base.dot(rig.slope))<.001);
        const tip = new Vector3(0,0,1).transformDirection(leg.foot.matrixWorld);
        assert.ok(Math.abs(tip.dot(rig.slope))<.001);
        dirs.push(tip);
      }
      assert.ok(dirs[0].dot(dirs[1])>.999);
      assert.equal(rig.phase,0);
    }
  }
});

test('first-person bindings follow the same skis through banked turns and rail slides', () => {
  const skier = createSkaterRig(false,true), player = createSkaterRig(false,true);
  player.legsOnly = true;
  for(const rig of [skier,player]) rig.slope.set(1.2,1,.25).normalize();
  for(let i=0;i<240;i++) {
    const v = new Vector3(0,0,22).applyAxisAngle(up,i*.07);
    for(const rig of [skier,player]) poseSkater(rig,1/60,facing,v,true,0,-1,false,0,i>=150);
    for(const [j,leg] of player.legs.entries()) {
      assert.ok(point(leg.foot).distanceTo(point(skier.legs[j].foot))<.0001);
    }
  }
});

test('skiers tuck at speed, raise the tips in the air and slide across the rail', () => {
  const rig = createSkaterRig(false,true), fast = new Vector3(0,0,25);
  for(let n=0;n<90;n++)step(rig);
  const slowHeight=rig.hips.position.y;
  for(let n=0;n<90;n++)step(rig,fast);
  assert.ok(rig.hips.position.y<slowHeight-.07);
  for(let n=0;n<90;n++)step(rig,fast,false);
  for(const leg of rig.legs) {
    assert.ok(new Vector3(0,0,1).transformDirection(leg.foot.matrixWorld).y>.08);
    assert.ok(point(leg.foot).y>.26);
  }
  for(let n=0;n<90;n++)poseSkater(rig,1/60,facing,fast,true,0,0,false,0,true);
  for(const leg of rig.legs) {
    assert.ok(Math.abs(new Vector3(0,0,1).transformDirection(leg.foot.matrixWorld).x)>.99);
  }
});
