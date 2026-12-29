import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildCollisionIndex, inRampFootprint, nearbySolids, pointHitsWorld, rampSurfaceY } from '../src/engine.js';

const v = (x,y,z) => new Vector3(x,y,z);

test('wide floors share sparse cells without changing contact order or edge hits', () => {
  const floor = {type:'box', min:v(-800,-1,-800), max:v(800,0,800)};
  const post = {type:'box', min:v(-1,0,-1), max:v(1,4,1)};
  const beam = {type:'box', min:v(0,3,0), max:v(30,4,1)};
  const lift = {type:'box', min:v(8,4,8), max:v(9,5,9), dynamic:true};
  const world = {colliders:[post,floor,lift,beam],ramps:[]};
  buildCollisionIndex(world);
  assert.ok(world.collisionIndex.probes.cells.size < 32);
  assert.deepEqual(nearbySolids(world,0,0), [post,floor,beam,lift]);
  assert.deepEqual(nearbySolids(world,25,0), [floor,beam,lift]);
  assert.deepEqual(nearbySolids(world,-500,400), [floor,lift]);
  for (const x of [-800.7,-800.2,-794,799,800.2,800.7]) for (const r of [.05,.35,.75,1]) {
    const p = v(x,.02,550);
    assert.equal(pointHitsWorld(p,r,world), allHits(p,r,world,false));
  }
});

function allHits(p, r, world, skipRamps) {
  for (const c of world.colliders) {
    if (c.type === 'sphere') {
      if (p.distanceToSquared(c.center) < (r+c.radius)**2) return true;
    } else if (['x','y','z'].every(k=>p[k]>c.min[k]-r && p[k]<c.max[k]+r)) return true;
  }
  for (const s of world.ramps) {
    const y = rampSurfaceY(s,p.x,p.z);
    if (s.solidToGround && inRampFootprint(s,p.x,p.z,r) && p.y<y+r && p.y>s.solidBottom-r) return true;
    if (!skipRamps && inRampFootprint(s,p.x,p.z) && p.y<y+.02 && p.y>y-.5) return true;
  }
  return false;
}

test('probe cells match direct tests across seams, moving doors and rotating ramps', () => {
  const door = {type:'box',dynamic:true,min:v(0,0,0),max:v(0,0,0)};
  const bridge = {oriented:true,dynamic:true,h0:0,h1:2,centerX:0,centerZ:4,width:3,length:12,yaw:0};
  const world = {
    colliders:[
      {type:'box',min:v(-8,-2,4.02),max:v(-4.1,4,5)},
      {type:'sphere',center:v(1,-.2,-5),radius:2.4},door,
    ],
    ramps:[
      {axis:'x',minX:-3,maxX:4,minZ:-3.4,maxZ:1.7,h0:.5,h1:3},
      {oriented:true,centerX:8,centerZ:-8,width:5,length:11,yaw:Math.PI/4,
        h0:-2,h1:4,solidToGround:true,solidBottom:-3},bridge,
    ],
  };
  buildCollisionIndex(world);
  const p = new Vector3();
  for (let i=0;i<12000;i++) {
    const r = [0,.05,.42,.75,.8,2.25][i%6];
    const skip = !!(i%5);
    door.min.set(9*Math.sin(i*.02),0,0);
    door.max.copy(door.min).add(v(.5,2,4));
    bridge.centerZ = 7*Math.cos(.012*i);
    bridge.yaw += .005;
    p.set((i%25)-12+.7*Math.sin(i),2*Math.sin(i*.327),9*Math.cos(i*.247));
    assert.equal(pointHitsWorld(p,r,world,skip),allHits(p,r,world,skip),'sample '+i);
  }
  p.set(-40,2,40);
  assert.equal(pointHitsWorld(p,.01,world),false);
  world.colliders.push({type:'sphere',center:p.clone(),radius:1});
  assert.equal(pointHitsWorld(p,.01,world),true);
  world.colliders.pop();
  assert.equal(pointHitsWorld(p,.01,world),false);
});
