import test from 'node:test';
import assert from 'node:assert/strict';
import { finishRound, nextArena, recordFor } from '../src/arcade-records.js';

function play(id, score, place, mode = 'ffa', scores = { blue:0, red:0 }) {
  const player = { score, team:'blue' };
  const ranked = Array.from({ length:7 }, () => ({}));
  ranked.splice(place-1, 0, player);
  return finishRound({ mapDef:{ id }, player, mode, scores }, ranked);
}

test('personal best and podium place improve independently', () => {
  assert.deepEqual(play('arena',100,1), { newBest:true, medal:1 });
  assert.deepEqual(play('arena',800,4), { newBest:true, medal:0 });
  assert.deepEqual(play('arena',400,2), { newBest:false, medal:2 });
  assert.deepEqual(recordFor('arena','ffa'), { best:800, medal:1 });
  assert.deepEqual(play('city',0,1), { newBest:false, medal:0 });
});

test('team records use team results and stay separate from solo scores', () => {
  assert.equal(play('canopy',200,1,'tdm').medal, 0);
  assert.equal(play('canopy',1400,1,'tdm',{ blue:4, red:8 }).medal, 0);
  assert.equal(play('canopy',1000,8,'tdm',{ blue:8, red:4 }).medal, 1);
  assert.deepEqual(recordFor('canopy','tdm'), { best:1400, medal:1 });
  assert.deepEqual(recordFor('canopy','ffa'), { best:0, medal:0 });
});

test('next arena skips locked and won arenas and wraps around', () => {
  const maps = [{ id:'fortress' }, { id:'prism', secret:true }, { id:'pinball' }, { id:'orrery' }];
  play('pinball',500,1);
  assert.equal(nextArena(maps,'fortress','ffa').id, 'orrery');
  assert.equal(nextArena(maps,'orrery','ffa').id, 'fortress');
  play('orrery',500,1);
  assert.equal(nextArena(maps,'fortress','ffa').id, 'pinball');
  assert.equal(nextArena(maps.slice(0,2),'fortress','ffa'), undefined);
});

test('a full browser store keeps session results over stale data', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis,'localStorage',{ configurable:true, value:{
    getItem: () => '{"best":12,"medal":2}',
    setItem: () => { throw Error('quota'); },
  } });
  assert.deepEqual(play('reef',200,7), { newBest:true, medal:0 });
  assert.deepEqual(recordFor('reef','ffa'), { best:200, medal:2 });
});
