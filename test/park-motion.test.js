import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { carriage, switchPassage } from '../src/arena-kit.js';
import { resetWaypointRoutes, findPath } from '../src/engine.js';
import { runsX, runsZ, snowHeight, carve, cablePose, slidePhase } from '../src/powder-slope.js';

function near(a,b,eps=1e-6) {
  assert.ok(Math.abs(a-b)<eps,`${a} should be within ${eps} of ${b}`);
}

test('snow supports both halves of each rendered face and the level station floors',()=>{
  for(let j=1;j<runsZ.length;j++)for(let i=1;i<runsX.length;i++){
    const [x,u]=[runsX[i-1],runsX[i]], [z,v]=[runsZ[j-1],runsZ[j]];
    const shared=snowHeight(x,z)+snowHeight(u,v);
    for(const [a,b] of [[x,v],[u,z]])
      near(snowHeight((x+u+a)/3,(z+v+b)/3),(shared+snowHeight(a,b))/3);
  }
  for(const x of runsX) {
    near(snowHeight(x,-63),26);
    near(snowHeight(x,63),0);
  }
  for(const side of [-1,1]) {
    for(const z of [-17,0,17])near(snowHeight(42*side,z),13);
    for(const z of [-32,32]) near(snowHeight(14*side,z)-snowHeight(0,z),5.85);
  }
});

test('powder accelerates downhill at different frame rates and leaves flat and aerial movement alone',()=>{
  for(const rate of [30,60,120]) {
    const c={pos:new Vector3(0,23,-40),vel:new Vector3(0,0,12.7)};
    for(let i=0;i<rate*2;i++){
      carve(c,1/rate);
      c.pos.addScaledVector(c.vel,1/rate);
      c.pos.y=snowHeight(c.pos.x,c.pos.z);
    }
    near(c.vel.z,25.5);
    near(c.pos.z,.55,.42);
  }
  for(const [x,y,z] of [[-42,13,0],[0,29,-40],[0,0,62],[34,23,-11]]) {
    const c={pos:new Vector3(x,y,z),vel:new Vector3(0,0,13)};
    carve(c,1/60);
    assert.deepEqual(c.vel.toArray(),[0,0,13]);
  }
  for(const side of [-1,1]) {
    const c={pos:new Vector3(side*14,snowHeight(14,-27),-27),vel:new Vector3(-side*10,0,0),grounded:true};
    carve(c,1/60);
    assert.equal(c.grounded,true);
    c.vel.x=10*side;
    carve(c,1/60);
    assert.ok(!c.grounded&&c.vel.y>10);
  }
});

test('powder front gives five seconds of warning, leaves a bridge and alternates sides after thaw',()=>{
  for(let i=0;i<5;i++) {
    const state=t=>slidePhase(t+44*i);
    for(const [t,name,fill] of [[0,'clear',0],[10,'warning',0],[15,'fall',0],[19,'fall',.5],[20,'bank',1],[40,'melt',.5]]) {
      const s=state(t);
      assert.equal(s.side,i%2?1:-1);
      assert.equal(s.phase,name);
      near(s.fill,fill);
    }
    assert.ok(state(15).front< -50&&state(19).front>0);
    assert.equal(state(44).fill,0);
  }
});

test('both cables keep the boarding pause at each end and turn continuously',()=>{
  for(const s of [-1,1])for(let car=0;car<4;car++) {
    const start=36-car*9-(s>0?5:0);
    const at=t=>cablePose(start+t,s,car);
    for(const k of [0,18]){
      assert.deepEqual(at(k+1.4),at(k+3.7));
      near(at(k+2).z,k?-63:63);
      near(at(k+2).y,k?26.09:.09);
    }
    let prev=at(0);
    for(let j=1;j<=2160;j++){
      const p=at(j/60);
      assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<.22);
      assert.ok(p.y>snowHeight(p.x,p.z));
      prev=p;
    }
    assert.deepEqual(at(36),at(0));
  }
});

test('lift moves occupants and collision together without dragging jumps or remote peers',()=>{
  const floor={min:new Vector3(),max:new Vector3()};
  const model={position:new Vector3()};
  const move=carriage({body:()=>floor},model,4,3,.4);
  const rider=props=>({alive:true,pos:new Vector3(1,.01,.5),vel:new Vector3(),...props});
  const skater=rider();
  const others=[rider({vel:new Vector3(0,5,0)}),rider({vel:null}),rider({remoteHuman:true}),
    rider({grind:{}}),rider({grappleAttached:true}),rider({alive:false}),rider({pos:new Vector3(1,2,.5)})];
  const starts=others.map(o=>o.pos.clone());
  move([skater,...others],.25,.125,.5);
  assert.deepEqual(skater.pos.toArray(),[1.25,.125,1]);
  assert.deepEqual(others.map(o=>o.pos),starts);
  assert.deepEqual(floor.max.toArray(),[2.25,.125,2]);
  assert.deepEqual(floor.min.toArray(),[-1.75,-.275,-1]);
  move([skater],10,14,20);
  assert.deepEqual(skater.pos.toArray(),[1.25,.125,1]);
  assert.deepEqual(floor.max.toArray(),[12,14,21.5]);
});

test('shutters invalidate closed routes and restore the original path order',()=>{
  const coords=[[-3,0,0],[3,0,0],[-3,0,5],[3,0,5]];
  const links=[[1,2],[0,3],[0],[1]];
  const waypoints=coords.map((a,i)=>({pos:new Vector3(...a),links:links[i]}));
  const world={waypoints};
  const switchRoute=switchPassage({world,node(){}},[-1,-1,-1],[1,3,1],coords[2],coords[3]);
  resetWaypointRoutes(world);
  const blocked={path:findPath(world,0,1),pathIdx:1};
  const clear={path:findPath(world,1,3),pathIdx:1};
  assert.deepEqual(blocked.path,[0,1]);
  assert.deepEqual(findPath(world,2,3),[2,0,1,3]);
  for(let i=0;i<3;i++){
    switchRoute(true,true,[blocked,clear]);
    assert.equal(blocked.path,null);
    assert.deepEqual(clear.path,[1,3]);
    assert.deepEqual(findPath(world,0,1),[0,2,3,1]);
    switchRoute(false,false,[]);
    assert.deepEqual(findPath(world,1,0),[1,0]);
    assert.deepEqual(waypoints.map(n=>n.links),links);
  }
});
