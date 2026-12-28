import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { eyeHeight, playerShot } from '../src/shot-origin.js';
import { hasLOS, rayHitsBox, rayHitsSphere, rayHitsRamp } from '../src/engine.js';
const v = (...args) => new Vector3(...args);
const world = { ramps:[], colliders:[] };
const ramp = { minX:-4, maxX:4, minZ:-1, maxZ:1, axis:'x', h0:0, h1:4 };

test('beam intersections keep the nearest face and reflect correctly from inside and outside', () => {
  const box = { min:v(-1,-1,-1), max:v(1,1,1) };
  const sphere = { center:v(), radius:1 };
  for (const [trace, shape] of [[rayHitsBox, box], [rayHitsSphere, sphere]]) {
    for (const axis of [0,1,2]) for (const sign of [-1,1]) {
      const direction = v().setComponent(axis, sign);
      const start = direction.clone().multiplyScalar(-5);
      const hit = trace(start, direction, shape, 4);
      assert.equal(hit.t, 4);
      assert.equal(hit.normal.dot(direction), -1);
      const exit = trace(v(), direction, shape);
      assert.equal(exit.t, 1);
      assert.equal(exit.normal.dot(direction), 1);
      assert.equal(trace(start,direction,shape,3.99), null);
      assert.equal(trace(start,direction.clone().negate(),shape), null);
      assert.equal(trace(start.setComponent((axis + 1) % 3, 2),direction,shape), null);
    }
  }
  assert.equal(rayHitsBox(v(),v(),box), null);
  const d = v(1,0,-2).normalize();
  const hit = rayHitsBox(v(-1,0,4), d, box);
  assert.deepEqual(hit.normal.toArray(), [0,0,1]);
  assert.ok(d.reflect(hit.normal).z > 0);
});

test('left and right shots follow the same crosshair while darts emerge on the firing side', () => {
  const shots = [-1,1].map(side => playerShot(world,v(7,0,4),v(0,1,0),v(0,0,-1),side,1));
  assert.deepEqual(shots[0].origin, shots[1].origin);
  assert.deepEqual(shots[0].origin.toArray(),[7,1.6,4]);
  assert.equal(shots[0].offset.x,-shots[1].offset.x);
  assert.ok(shots[0].offset.x<0 && shots[1].offset.z<0);
});

test('mounted, scaled and wall-running shots share eye height and up vector', () => {
  const ride = { ...world, mounted:true };
  assert.ok(eyeHeight(ride)>2.6);
  const shot=playerShot(ride,v(),v(1,0,0),v(0,0,-1),1,.5);
  assert.deepEqual(shot.origin.toArray(),[eyeHeight(ride)*.5,0,0]);
  assert.equal(shot.offset.y,-.09);
  const vr=playerShot(world,v(),v(0,1,0),v(0,0,-1),1,1,v(.5,-.32,-.6));
  assert.deepEqual(vr.origin.toArray(),[.5,1.28,-.6]);
  assert.equal(vr.offset,undefined);
});

test('a beam cannot start on the far side of close cover', () => {
  const wall = {type:'box',min:v(-2,-2,-.5),max:v(2,2,-.42)};
  const beam = g => playerShot(g,v(),v(0,1,0),v(0,0,-1),1,1,null,true);
  assert.equal(beam(world).origin.z,-1.1);
  assert.equal(beam({...world,colliders:[wall]}).origin.z,0);
});

test('ramps block sight through the slab and leave air underneath clear', () => {
  const level = { ...world, ramps:[ramp] };
  assert.equal(hasLOS(v(0,6,-.4),v(0,0,-.4),level,15),false);
  assert.equal(hasLOS(v(0,.7,-3),v(0,.7,3),level),true);
  assert.equal(hasLOS(v(0,1.8,-3),v(0,1.8,3),level),false);
  assert.equal(hasLOS(v(-4,1.6,0),v(4,5.6,0),level),true);
  const solid = {...ramp,solidToGround:true};
  assert.equal(hasLOS(v(0,.7,-3),v(0,.7,3),{ ...world, ramps:[solid] }),false);
});

test('beam reflection uses the slope on oriented decks and the side face on edge hits', () => {
  const rotated = {oriented:true, length:8,width:2,centerX:2,centerZ:3,h0:0,h1:4,yaw:Math.PI/2};
  for (const r of [rotated,{ minX:1,maxX:3,minZ:-1,maxZ:7,axis:'z',h0:0,h1:4 }]) {
    const hit=rayHitsRamp(v(2,6,3),v(0,-1,0),r);
    assert.ok(Math.abs(hit.t-3.98)<1e-6);
    assert.ok(hit.normal.distanceTo(v(0,1,-.5).normalize())<1e-6);
    assert.equal(rayHitsRamp(v(2,6,3),v(0,-1,0),r,2),null);
    const edge=rayHitsRamp(v(0,1.9,3),v(1,0,0),r);
    assert.ok(edge.normal.distanceTo(v(-1,0,0))<1e-6);
    const bottom=rayHitsRamp(v(2,-1,3),v(0,1,0),r);
    assert.ok(bottom.normal.distanceTo(v(0,-1,.5).normalize())<1e-6);
  }
});
