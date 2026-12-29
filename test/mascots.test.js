import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_NAMES, shuffledRoster } from '../src/map-rules.js';
import { buildRunner } from '../src/skater-model.js';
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
