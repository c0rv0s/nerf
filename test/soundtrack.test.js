import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { LOBBY_MAPS } from '../src/map-rules.js';
import { ARENA_THEMES, createMusicRotation, SHARED_MUSIC } from '../src/soundtrack.js';

function history(t, initial = null, blocked = false) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => saved.get(key) ?? initial,
    setItem(key, value) {
      if (blocked) throw Error('Storage full');
      saved.set(key, value);
    },
  } });
  return saved;
}

test('soundtrack entries have distinct files, titles and measured mix levels', () => {
  const tracks = [...SHARED_MUSIC, ...Object.values(ARENA_THEMES)];
  assert.equal(new Set(tracks.map(t => t.title)).size, tracks.length);
  assert.equal(new Set(tracks.map(t => t.src)).size, tracks.length);
  for (const { src, lufs } of tracks) {
    assert.ok(statSync(new URL('../' + src, import.meta.url)).size > 0);
    assert.ok(Number.isFinite(lufs) && lufs < 0);
  }
});

test('each theme opens only its own arena and leaves the shared shuffle intact', t => {
  history(t);
  const expected = {
    powderkeg: 'Lift Ticket', oldwest: 'Sundown Stampede', afterhours: 'Escalator Funk',
    orrery: 'Ratchet Riot', olympus: 'Caldera Crown',
  };
  const rotation = createMusicRotation();
  for (const { id } of LOBBY_MAPS) {
    const next = rotation.peek(true);
    const opener = rotation.peek(true, id);
    assert.equal(rotation.take(true, id), opener);
    if (expected[id]) {
      assert.equal(opener.title, expected[id]);
      assert.equal(rotation.take(true, id), opener);
      assert.equal(rotation.take(true), next);
    } else {
      assert.equal(opener, next);
    }
    assert.ok(SHARED_MUSIC.includes(next));
    assert.ok(SHARED_MUSIC.includes(rotation.take(true)));
  }
});

test('any shared track can open an arena and reloads preserve the rotation', t => {
  history(t);
  SHARED_MUSIC.forEach((track, i) => {
    const rotation = createMusicRotation(() => (i + .5) / SHARED_MUSIC.length);
    assert.equal(rotation.peek(true, 'pinball'), track);
  });
  const take = () => createMusicRotation(() => 0).take(true);
  const first = SHARED_MUSIC.map(take);
  assert.deepEqual(new Set(first), new Set(SHARED_MUSIC));
  const second = SHARED_MUSIC.map(take);
  assert.notEqual(second[0], first.at(-1));
  assert.deepEqual(new Set(second), new Set(SHARED_MUSIC));
});

test('preloading and offline fallback leave the next online track queued', t => {
  const saved = history(t);
  const queue = createMusicRotation();
  const next = queue.peek(true);
  assert.equal(queue.take(false).src, './music/track1.mp3');
  assert.equal(queue.peek(false, 'afterhours'), SHARED_MUSIC[0]);
  assert.equal(queue.peek(true), next);
  assert.equal(saved.size, 0);
  assert.equal(queue.take(true), next);
  assert.notEqual(queue.take(true), next);
});

test('broken or unwritable history still allows a full shuffle and a clean restart', t => {
  history(t, 'broken JSON', true);
  const queue = createMusicRotation(() => .999);
  const cycle = SHARED_MUSIC.map(() => queue.take(true));
  assert.equal(new Set(cycle).size, SHARED_MUSIC.length);
  assert.notEqual(queue.take(true), cycle.at(-1));
});
