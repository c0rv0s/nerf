import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { Scene, TextureLoader, Vector3 } from 'three';
import { HORSE_HEIGHT_DELTA } from '../src/mount.js';

// Exercise the match system without loading map textures in Node.
const load = mock.method(TextureLoader.prototype, 'load', (_url,_ok,_progress,fail) => fail());
const { ProjectileSystem, WEAPONS } = await import('../src/weapons.js');
await (await import('../src/maps.js')).sharedTexturesReady;
load.mock.restore();

test('distant darts skip capsules while scaled head, rider and horse hits survive', () => {
  const world = {mounted:true, characterVisualScale:c=>c.scale};
  const system = new ProjectileSystem(new Scene(),world,{});
  const ch = {pos:new Vector3(10,0,17),up:new Vector3(),height:3.004,radius:.58};
  const p = {pos:new Vector3(),vel:new Vector3(),weapon:{size:.1,headshotDmg:70}};
  const volumes = mock.method(system,'mountedHorseHitVolumes');
  for (const scale of [1/16,1,16]) {
    ch.scale = scale;
    for (const isPlayer of [true,false]) {
      ch.isPlayer = isPlayer;
      const sign = isPlayer ? -1 : 1;
      ch.up.set(0,1,0);
      p.pos.copy(ch.pos).addScaledVector(ch.up,(1.58+HORSE_HEIGHT_DELTA)*scale);
      p.pos.z += sign * (1.42 + .48) * scale;
      assert.deepEqual(system.projectileHitCharacter(ch,p),{headshot:false});
      ch.up.set(1,0,0);
      p.pos.copy(ch.pos).addScaledVector(ch.up,ch.height*.9*scale);
      assert.deepEqual(system.projectileHitCharacter(ch,p),{headshot:true});
      p.pos.copy(ch.pos);
      assert.deepEqual(system.projectileHitCharacter(ch,p),{headshot:false});
      const calls = volumes.mock.callCount();
      p.pos.z += 10 * scale + 5;
      assert.equal(system.projectileHitCharacter(ch,p),null);
      assert.equal(volumes.mock.callCount(),calls);
    }
  }
  system.clear();
});

test('overlapping beams share only matching shapes until the match ends', () => {
  const scene = new Scene();
  const system = new ProjectileSystem(scene,{colliders:[],ramps:[]},{spawnPuff(){}});
  const p = new Vector3(), dir = new Vector3(1,0,0);
  const weapon = {...WEAPONS.refractor,beamBounces:0};
  system.spawnVisualBeam(p,dir,weapon);
  const first = system.beams[0].segments[0].group;
  let disposed = 0;
  for (const m of first.children) m.geometry.addEventListener('dispose',()=>disposed++);
  system.updateBeams(1,[]);
  system.spawnVisualBeam(p,dir,{...weapon,beamRange:60});
  const second = system.beams[1].segments[0].group;
  assert.notEqual(first,second);
  for (const [i,m] of first.children.entries()) {
    assert.equal(m.geometry,second.children[i].geometry);
    assert.equal(m.scale.y,weapon.beamRange);
    assert.equal(second.children[i].scale.y,60);
  }
  const scaled = system.beamModel(weapon.color,{widthScale:1.4,displayScale:2,coreRadius:.23});
  assert.equal(scaled.children[1].geometry.parameters.radiusTop,.23*1.4*2);
  system.updateBeams(system.beams[0].life-.5,[]);
  assert.equal(first.parent,null);
  assert.equal(second.parent,scene);
  assert.equal(disposed,0);
  system.clear();
  assert.equal(second.parent,null);
  assert.equal(disposed,2);
});
