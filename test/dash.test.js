import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { Dash, motionVelocity } from '../src/dash.js';
import { moveCharacter, moveCharacterUp } from '../src/engine.js';

const v = (...p) => new Vector3(...p);
const box = (min,max) => ({ type:'box', min:v(...min), max:v(...max) });
const flat = () => ({
  colliders: [box([-10,-1,-10],[10,0,10])], gravity:25, ramps:[], jumpPads:[],
});
function skater() {
  return { pos:v(), vel:v(), up:v(0,1,0), grounded:true, dash:new Dash(), radius:.45, height:1.8 };
}
function run(ch, world, dt, count, escher=false) {
  ch.dash.pending = true;
  const normal = v();
  for (let i=0;i<count;i++) {
    ch.dash.step(dt,ch.up,0,0,-1,1,false);
    ch.grounded = escher ? moveCharacterUp(ch,world,dt,normal) : moveCharacter(ch,world,dt);
  }
}

test('dash covers 3.6m at every cadence without carrying speed past the burst', () => {
  for (const fps of [20,30,60,90,144]) {
    const ch = skater();
    run(ch,flat(),1/fps,fps);
    assert.ok(Math.abs(ch.pos.z + 3.6)<1e-7);
    assert.ok(ch.grounded);
    assert.deepEqual(motionVelocity(ch), {x:0,y:0,z:0});
  }
});

test('guard the recharge, projected axis, equipment and spawn reset', () => {
  const ch = skater(), dash = ch.dash;
  const attempt = blocked => {
    dash.pending = true;
    return dash.step(.016,ch.up,1,1,0,1,blocked);
  };
  assert.equal(attempt(true),false);
  assert.equal(attempt(false),true);
  assert.ok(motionVelocity(ch).x>20);
  assert.equal(motionVelocity(ch).y,0);
  assert.equal(attempt(false),false);
  dash.step(.016,v(1,0,0),0,1,0,1,false);
  assert.equal(dash.active,false);
  dash.reset();
  assert.equal(attempt(false),true);
});

test('a 5cm wall stops a dash on the ground and on a Prism wall', () => {
  for (const escher of [false,true]) {
    const world=flat(), ch=skater();
    if (escher) {
      ch.up.set(1,0,0);
      world.colliders = [box([-1,-10,-10],[0,10,10])];
    }
    world.colliders.push(box([-5,-5,-1.05],[5,5,-1]));
    run(ch,world,.05,10,escher);
    assert.ok(Math.abs(ch.pos.z+.55)<1e-6);
  }
});

test('ramp alignment and launcher impulses survive a dash', () => {
  const world=flat();
  world.ramps.push({axis:'z',minX:-3,maxX:3,minZ:-6,maxZ:0,h0:2,h1:0});
  const a=skater();
  run(a,world,.016,18);
  assert.ok(Math.abs(a.pos.y-1.2)<.001);
  const pad=flat(),b=skater();
  let launches=0;
  pad.jumpPads.push({x:0,y:0,z:-1.4,r:.6,vx:8,vy:14,onTrigger:()=>launches++});
  run(b,pad,.016,18);
  assert.equal(launches,1);
  assert.ok(b.pos.y>2 && b.vel.x===8);
});
