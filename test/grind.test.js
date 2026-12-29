import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { moveCharacter } from '../src/engine.js';
import { addGrindRail, jumpFromRail, sampleGrind } from '../src/grind.js';
import { createTransitSchedule } from '../src/neon-transit.js';

const v = (x,y,z) => new Vector3(x,y,z);
function rider(points=[[0,2,0],[100,2,0]]) {
  const world = { colliders:[], ramps:[], gravity:25, jumpVel:9.2, playerSpeed:10 };
  const rail = addGrindRail(world,points);
  const ch = { world, pos:v(4,2.6,.16), vel:v(5,-5,0), isPlayer:true, yaw:0,
    radius:.45, height:1.8, grounded:false, alive:true };
  const move = (n=1,dt=1/60) => {
    for (let i=0;i<n;i++) ch.grounded=moveCharacter(ch,world,dt);
  };
  return {ch,world,rail,move};
}

test('land from above, coast without input and keep momentum at the end', () => {
  const {ch,move} = rider([[0,2,0],[20,2,0]]);
  move(6);
  assert.ok(ch.grind && ch.grounded);
  assert.equal(ch.pos.z,0);
  ch.vel.setScalar(0);
  move(30);
  assert.ok(ch.pos.x>11 && ch.vel.x>16);
  move(32);
  assert.ok(!ch.grind && !ch.grounded && ch.pos.x>20 && ch.vel.x>15);
});

test('walk past, jump through from underneath or ride a horse without snapping', () => {
  for (const state of ['below','walking','mounted','grapple','stun']) {
    const {ch,world,move} = rider();
    if (state==='below') { ch.pos.y=1.6; ch.vel.y=8; }
    if (state==='walking') { ch.grounded=true; ch.pos.y=2; }
    if (state==='mounted') world.mounted=true;
    if (state==='grapple') ch.grappleAttached=true;
    if (state==='stun') ch.paralyzeT=.8;
    move(state==='walking' ? 1 : 7);
    assert.ok(!ch.grind,state);
  }
});

test('the upper track wins at a crossing and aim breaks a stationary tie', () => {
  const {ch,world,move} = rider();
  const top = addGrindRail(world,[[4,20,-25],[4,20,25]]);
  ch.pos.y=20.5;ch.vel.set(0,-5,0);
  move(8);
  assert.equal(ch.grind.rail,top);
  assert.equal(ch.grind.sign,-1);
  assert.ok(ch.vel.z<-13);
});

test('steered jump clears the line without a second catch', () => {
  const {ch,move} = rider();
  move(16);
  const speed = ch.grind.speed;
  jumpFromRail(ch,0,1);
  assert.ok(!ch.grind && ch.vel.z>10 && ch.vel.y>=9);
  assert.ok(Math.abs(Math.hypot(ch.vel.x,ch.vel.z)-speed)<.001);
  move(20);
  assert.ok(!ch.grind && ch.pos.z>3 && ch.pos.y>3);
});

test('powered uphill, faster downhill and consistent distance at 30–144 Hz', () => {
  const distances = [];
  for (const hz of [30,60,90,144]) {
    const {ch,move} = rider([[0,2,0],[25,2,0],[44,17,0],[64,2,0],[100,2,0]]);
    move(hz,1/hz);
    const cruising = ch.grind.speed;
    move(hz,1/hz);
    assert.ok(ch.grind.speed>=13 && ch.grind.speed<cruising);
    move(1.5*hz,1/hz);
    assert.ok(ch.grind.speed>cruising && ch.pos.x>44);
    distances.push(ch.grind.distance);
  }
  assert.ok(Math.max(...distances)-Math.min(...distances)<.6);
});

test('a continuous rail wraps in either direction, including an oncoming train at the seam', () => {
  const loop=[[0,2,0],[60,2,0],[60,2,30],[-60,2,30],[-60,2,0],[0,2,0]];
  const {ch,rail,world,move}=rider(loop);
  rail.loop=rail.train=true;
  ch.vel.x=-8;
  move(22);
  assert.ok(ch.pos.x<0 && ch.grind.distance>rail.length-5);
  const schedule=createTransitSchedule(loop,[1]);
  world.transit={schedule,pose:{...schedule.atDistance(3),station:-1}};
  move();
  assert.ok(!ch.grind && ch.trainBump>0 && !ch.grounded);
  assert.ok(ch.vel.y>6 && Math.abs(ch.vel.z)>10);
  move(21);
  assert.ok(!ch.grind && Math.abs(ch.pos.z)>3);
  const pos=v(),dir=v();
  sampleGrind(rail,rail.length+2,pos,dir);
  assert.equal(pos.x,2);
});

test('a closing train warns the rider and a neutral jump clears the cab', () => {
  const route=[[0,2,0],[60,2,0],[60,2,30],[0,2,30],[0,2,0]];
  const {ch,rail,world,move}=rider(route);
  rail.loop=rail.train=true;
  ch.pos.x=17;
  const schedule=createTransitSchedule(route,[1]);
  const pose = distance => ({...schedule.atDistance(distance),station:-1});
  world.transit={schedule,pose:pose(0)};
  move(6);
  world.transit.pose=pose(ch.grind.distance-11);
  move();
  assert.ok(ch.grind.warning);
  jumpFromRail(ch,0,0);
  move(21);
  assert.ok(!ch.grind && !ch.trainBump && Math.abs(ch.pos.z)>3);
});
