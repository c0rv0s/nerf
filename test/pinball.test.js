import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newJackpot, packJackpot, restoreJackpot, advanceJackpot, insideJackpot,
  JACKPOT_SECONDS, JACKPOT_ZONES,
} from '../src/pinball.js';

const runner = (id, team = id) => ({ id, team, alive: true, pos: { x: 0, y: .1, z: 0 } });

test('jackpot pauses on a contest, pays once and reopens at the next bank', () => {
  const state = newJackpot(), a = runner('a'), b = runner('b');
  assert.equal(advanceJackpot(state, 1, 1, [a]), null);
  const before = state.progress;
  assert.equal(advanceJackpot(state, 3, 2, [b, a]), null);
  assert.equal(state.progress, before);
  assert.equal(state.contested, true);
  b.alive = false;
  assert.equal(advanceJackpot(state, 5, 2, [b, a]), a);
  assert.equal(advanceJackpot(state, 10, 5, [a]), null);
  advanceJackpot(state, JACKPOT_SECONDS, .05, [a]);
  assert.equal(state.zone, JACKPOT_ZONES[1]);
  assert.equal(state.progress, 0);
  assert.equal(insideJackpot(state.zone, { ...state.zone, y: 0 }), false);
});

test('teammates can cover the first runner, challengers start from zero', () => {
  const state = newJackpot(), a = runner('a', 'red'), b = runner('b', 'red'), c = runner('c');
  advanceJackpot(state, 1, 1, [a]);
  advanceJackpot(state, 2, 1, [b, a]);
  assert.equal(state.holder, 'a');
  assert.equal(state.contested, false);
  advanceJackpot(state, 3, .1, [c]);
  assert.ok(state.progress < .05);
  assert.equal(state.holder, 'c');
  advanceJackpot(state, 4, .1, []);
  assert.equal(state.progress, 0);
});

test('host migration preserves a live or paid ring and rejects invalid updates', () => {
  const state = newJackpot(2), a = runner('a');
  a.pos = { ...state.zone };
  advanceJackpot(state, 37, 2.249, [a]);
  const incoming = newJackpot();
  restoreJackpot(incoming, packJackpot(state));
  assert.equal(incoming.progress, .99);
  assert.equal(advanceJackpot(incoming, 38, .1, [a]), a);
  restoreJackpot(state, packJackpot(incoming));
  restoreJackpot(state, [4, 'bad', -15, 1]);
  assert.equal(advanceJackpot(state, 39, .5, [a]), null);
  assert.equal(state.progress, 1);
});
