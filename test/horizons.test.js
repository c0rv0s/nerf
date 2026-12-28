import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Scene, MeshStandardMaterial } from 'three';
import { moveCharacter } from '../src/engine.js';
import { Dash } from '../src/dash.js';
import { woodline } from '../src/woodline.js';

function skirt(night) {
  const world = { anim:[], colliders:[] };
  woodline(new Scene(),world,night,{
    mat: color => new MeshStandardMaterial({ color }),
    triangleMeshColliderFromMesh: mesh => mesh.geometry,
  });
  return world.colliders;
}

function crest(geometry,axis,u) {
  const { position } = geometry.attributes;
  let y = -Infinity;
  for (let i=0;i<position.count;i++) {
    if (Math.abs(position.getComponent(i,axis)-u)<1) y=Math.max(y,position.getY(i));
  }
  return y;
}

test('cliffs support both waterfalls, the original vine exits, billboards and shelf climbs',()=>{
  const trees = skirt(false), mushrooms = skirt(true);
  const check = (edges,side,heights)=>{
    for(const [u,h] of heights) {
      const y = crest(edges[side], side < 2 ? 0 : 2, u);
      assert.ok(y>=h, 'cliff '+side+' at '+u+' ends at '+y+' below '+h);
    }
  };
  check(trees,0,[[-54,28],[-28,6.8],[-20,13],[18,28.6],[58,23.2]]);
  check(trees,1,[[54,28],[-38,14.5],[12,31.4],[20,14],[64,4.6]]);
  check(trees,2,[[-58,26.2],[8,19.8],[20,13]]);
  check(trees,3,[[-22,11.2],[44,33.1]]);
  check(mushrooms,0,[[-48,7],[-23,19],[23,19],[43,6]]);
  check(mushrooms,1,[[-55,7],[47,7]]);
  check(mushrooms,2,[[-24,7],[47,7]]);
  check(mushrooms,3,[[-39,7],[34,7]]);
  for (const edges of [trees,mushrooms]) for(const [i,geo] of edges.entries()) {
    let open = 0;
    for(let u=-72;u<=72;u+=3) if(crest(geo,i<2 ? 0 : 2,u)<3) open++;
    assert.ok(open>=15, 'open vistas along side '+i);
    geo.dispose();
  }
});

test('an edge gust carries a dashing jumper back from either axis and corners',()=>{
  for (const fps of [20,30,60,144]) for (const [x,z] of [[1,0],[0,-1],[-1,-1],[1,1],[-1,1],[1,-1]]) {
    let turns=0;
    const world={colliders:[],ramps:[],gravity:25,updraft:{x:82.2,z:82.2},onPad:()=>turns++};
    const ch={pos:new Vector3(x*81.9,20,z*81.9),vel:new Vector3(14*x,-9,14*z),radius:.45,height:1.8,dash:new Dash()};
    ch.dash.pending = true;
    for(let i=0;i<fps*.5;i++) {
      ch.dash.step(1/fps,new Vector3(0,1,0),x,0,z,1,false);
      moveCharacter(ch,world,1/fps);
      assert.ok(Math.abs(ch.pos.x)<=82.2 && Math.abs(ch.pos.z)<=82.2);
    }
    assert.equal(turns,1);
    assert.ok(Math.max(Math.abs(ch.pos.x),Math.abs(ch.pos.z))<77);
    assert.ok(!ch.dash.active && ch.dash.cooldown > 2);
  }
});
