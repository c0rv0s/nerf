import test from "node:test";
import assert from "node:assert/strict";
import {
  orreryPose,
  orreryRideDelta,
  onOrreryDeck,
  orreryCrossing,
  pinionAngle,
  carryPinionRider,
  ORRERY_PERIOD,
} from "../src/orrery-motion.js";
test("a bridge run needs clearance and enough of the correct docking window", () => {
  const dock = orreryPose(0), roof = {x:-49,y:10,z:0};
  assert.deepEqual(orreryCrossing(roof,dock,9),[-16,10,0]);
  assert.deepEqual(orreryCrossing({x:1,y:10,z:13},orreryPose(18),9),[0,10,45.5]);
  for(const t of [2,6,8,17,18]) assert.equal(orreryCrossing(roof,orreryPose(t),9),null);
  assert.equal(orreryCrossing({...roof,y:0},dock,9),null);
  assert.equal(orreryCrossing({...roof,z:2},dock,9),null);
});
test("Orrery alternates gallery pairs with six-second boarding windows", () => {
  for (let q = 0; q < 4; q++)
    for (const dt of [0, 3, 6]) {
      const p = orreryPose(q * 18 + dt);
      assert.equal(p.moving, false);
      assert.equal(p.eastWest, q % 2 === 0);
      assert.equal(p.angle, (q * Math.PI) / 2);
      assert.equal(p.angularSpeed, 0);
    }
  assert.equal(orreryPose(12).moving, true);
  assert.ok(Math.abs(orreryPose(12).angle - Math.PI / 4) < 1e-12);
});
test("Orrery position and velocity are continuous at departure, arrival, and wrap", () => {
  for (const boundary of [6, 18, 24, 36, 42, 54, 60, 72]) {
    const a = orreryPose(boundary - 1e-5),
      b = orreryPose(boundary + 1e-5);
    assert.ok(Math.abs(orreryRideDelta(a.angle, b.angle)) < 1e-8);
    assert.ok(Math.abs(a.angularSpeed - b.angularSpeed) < 1e-8);
  }
  for (const t of [0, 6, 12, 31.5, 60, 71.99])
    assert.ok(
      Math.abs(
        orreryRideDelta(
          orreryPose(t).angle,
          orreryPose(t + ORRERY_PERIOD * 100).angle,
        ),
      ) < 1e-9,
    );
});
test("Orrery carries grounded ring and bridge riders, without catching airborne players or static docks", () => {
  assert.equal(onOrreryDeck({ x: 27, y: 10, z: 0 }, 0, true), true);
  assert.equal(onOrreryDeck({ x: 40, y: 9.96, z: 0 }, 0, true), true);
  assert.equal(onOrreryDeck({ x: 0, y: 9.96, z: 40 }, Math.PI / 2, true), true);
  for (const [p, grounded, vy] of [
    [{ x: 27, y: 10, z: 0 }, false, 0],
    [{ x: 27, y: 10, z: 0 }, true, 2],
    [{ x: 44, y: 10, z: 0 }, true, 0],
    [{ x: 18, y: 10, z: 0 }, true, 0],
    [{ x: 27, y: 0, z: 0 }, true, 0],
    [{ x: 35, y: 10, z: 8 }, true, 0],
  ])
    assert.equal(onOrreryDeck(p, 0, grounded, vy), false);
});
test("Orrery rider transport gives the same landing at different frame rates", () => {
  for (const hz of [30, 60, 120]) {
    let x = 27,
      z = 0,
      angle = 0;
    for (let i = 1; i <= 18 * hz; i++) {
      const next = orreryPose(i / hz).angle,
        d = orreryRideDelta(angle, next),
        c = Math.cos(d),
        s = Math.sin(d);
      [x, z] = [x * c - z * s, x * s + z * c];
      angle = next;
    }
    assert.ok(Math.abs(x) < 1e-9);
    assert.ok(Math.abs(z - 27) < 1e-9);
  }
});

test("meshed gears carry opposite ways through the indexing cycle at any frame rate", () => {
  const wheel={x:25,z:0,cos:1,sin:0,direction:1};
  for(const hz of [30,60,120]) for(const sign of [1,-1]){
    const rider={pos:{x:28,y:0,z:0},grounded:true};
    wheel.direction=sign;
    const begin=ORRERY_PERIOD-4;
    let last=pinionAngle(begin,orreryPose(begin));
    for(let i=1;i<=18*hz;i++){
      const t=begin+i/hz;
      const next=pinionAngle(t,orreryPose(t));
      const delta=orreryRideDelta(last,next);
      assert.ok(delta>0 && delta<.86/hz);
      carryPinionRider(rider,[wheel],delta);
      if(i===4*hz)assert.ok(sign*rider.pos.z>0);
      last=next;
    }
    const expected=sign*2*(orreryPose(begin+18).angle-orreryPose(begin).angle);
    assert.ok(Math.abs(rider.pos.x-25-3*Math.cos(expected))<1e-9);
    assert.ok(Math.abs(rider.pos.z-3*Math.sin(expected))<1e-9);
  }
});

test("pinions leave jumpers, skaters and the fixed transfer plates alone", () => {
  const wheel={x:25,z:0,cos:1,sin:0,direction:1};
  for(const opts of [
    {grounded:false},{vel:{y:1}},{grind:{}},{pos:{x:26,y:10,z:0}},
    {pos:{x:30,y:.06,z:0}},{pos:{x:32,y:0,z:0}},
  ]){
    const rider={pos:{x:28,y:0,z:0},grounded:true,...opts};
    const before={...rider.pos};
    carryPinionRider(rider,[wheel],.03);
    assert.deepEqual(rider.pos,before);
  }
});
