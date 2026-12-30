import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_NAMES, shuffledRoster } from '../src/map-rules.js';
import { buildRunner, setRunnerDesign } from '../src/skater-model.js';
import { buildRobot } from '../src/mascots.js';
import { Parts } from '../src/toy-parts.js';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../src/net-codec.js';

test('the last slot belongs to the player and the remaining pool has no repeats', () => {
  const original = BOT_NAMES.slice();
  for (const name of original) {
    const roster = shuffledRoster(name);
    assert.equal(roster.length,16);
    assert.deepEqual(new Set(roster),new Set(original));
    assert.equal(roster.pop(),name);
    assert.ok(!roster.includes(name));
  }
  assert.notDeepEqual(shuffledRoster(null,()=>0),shuffledRoster(null,()=>.99));
  assert.deepEqual(BOT_NAMES,original);
});

test('every robot has distinct head geometry and a full skating rig', () => {
  const heads = new Set();
  for (const name of BOT_NAMES) {
    const p = new Parts(), team = new Parts(), bones = new Set();
    buildRobot(name,p,team,index => {
      bones.add(index);
      for (const parts of [p,team]) {
        if (!parts.shapes.length) continue;
        const pos = parts.geometry().attributes.position.array;
        assert.ok(pos.every(Number.isFinite));
        if (index===2) heads.add(pos.join(','));
      }
    });
    assert.equal(bones.size,19);
  }
  assert.equal(heads.size,16);
});

test('full and delta snapshots keep skaters separate from display names', () => {
  const enc = new SnapshotDeltaEncoder(), dec = new SnapshotDeltaDecoder();
  for(const [i,design] of ['Nova','Ember'].entries()) {
    const players = [{id:'slot-1', name:'Nate', design}];
    const snap = {mapId:'arena',authorityEpoch:1,seq:i+1,players};
    const [remote] = dec.decode(JSON.parse(JSON.stringify(enc.encode(snap)))).players;
    assert.equal(remote.design, design);
    assert.equal(remote.name, 'Nate');
  }
});

test('every cast member keeps the arena outfit through design changes', () => {
  const rider = buildRunner(0xffffff,true);
  const skier = buildRunner(0xffffff,false,undefined,{skis:true});
  const legs = buildRunner(0xffffff,false,undefined,{skis:true,legsOnly:true});
  const standard = buildRunner(0xffffff,false);
  for(const name of BOT_NAMES) {
    const outfits = new Set();
    for(const actor of [rider,skier,legs,standard]) {
      setRunnerDesign(actor,name);
      const {body,skis,mounted,legsOnly} = actor.runner;
      const {attributes,groups} = body.geometry;
      outfits.add(body.geometry);
      assert.equal(body.name,name);
      assert.equal(groups.length,2);
      const joints = new Set();
      const front=[-Infinity,-Infinity],back=[Infinity,Infinity];
      let hat=0;
      for(let i=0;i<attributes.position.count;i++) {
        const j=attributes.skinIndex.getX(i);
        joints.add(j);
        if(j===2)hat=Math.max(hat,Math.abs(attributes.position.getX(i)));
        if(j!==9&&j!==10)continue;
        const z=attributes.position.getZ(i);
        front[j-9]=Math.max(front[j-9],z);
        back[j-9]=Math.min(back[j-9],z);
      }
      assert.ok(attributes.position.array.every(Number.isFinite));
      assert.ok([...joints].every(i=>body.skeleton.bones[i]));
      if(legsOnly)assert.deepEqual([...joints].sort((a,b)=>a-b),[0,3,4,5,6,9,10]);
      if(mounted)assert.ok(hat>.43 && back.every(z=>z<-.31),name+' brim and spurs');
      if(skis)assert.ok(front.every(z=>z>1.1) && back.every(z=>z<-.9),name+' tips and tails');
      assert.equal(actor.runner.legs[0].wheels.length,skis||mounted ? 0 : 3);
    }
    assert.equal(outfits.size,4);
  }
});

test('each finished skater binds both material groups to its skeleton', () => {
  for (const name of BOT_NAMES) {
    const { body } = buildRunner(0xffffff, false, name).runner;
    const { groups, attributes } = body.geometry;
    assert.deepEqual(groups.map(g => g.materialIndex), [0, 1]);
    const joints = new Set();
    for (let i = 0; i < attributes.position.count; i++) {
      const joint = attributes.skinIndex.getX(i);
      assert.ok(body.skeleton.bones[joint]);
      assert.equal(attributes.skinWeight.getX(i), 1);
      joints.add(joint);
    }
    assert.equal(joints.size, body.skeleton.bones.length, name);
  }
});
