import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameBudget, RenderQueue, pixelRatio } from '../src/frame-budget.js';

function changes(n, interval, work = 4) {
  const budget = new FrameBudget(), steps = [];
  for (let i = 0; i < n; i++) {
    const step = budget.sample(interval(i), work, false);
    if (step) steps.push(step);
  }
  return steps;
}

test('steady 60, 90 and 120 Hz displays hold quality through isolated stalls', () => {
  for (const rate of [60, 90, 120]) {
    assert.deepEqual(changes(600, i => i%241===0 ? 90 : i%119===0 ? 3 : 1000/rate), []);
  }
});

test('sustained missed frames scale down, a long clean run restores detail gradually', () => {
  assert.ok(changes(220, () => 33).every(step => step === -.16));
  assert.equal(changes(100, () => 33)[0], -.16);
  assert.equal(changes(180, i => i%4===0 ? 33 : 16.67)[0], -.08);
  assert.deepEqual(changes(1300, () => 16.67), [.04]);
  assert.deepEqual(changes(180, () => 400), []);
});

test('Auto reduces true pixel count on 1x screens and budgets high-DPI canvases', () => {
  assert.equal(pixelRatio(1,1.35,.84,1440,900), .84);
  assert.equal(pixelRatio(2,1.35,1,1440,900), 1.35);
  assert.ok(3840*2160*pixelRatio(2,1.35,1,3840,2160)**2 <= 3500001);
});

test('Auto responds to GPU pressure before the normal calibration window', () => {
  const budget = new FrameBudget();
  for (let i = 0; i < 39; i++) assert.equal(budget.sample(16.667, 2, true, 0), 0);
  for (let i = 0; i < 23; i++) assert.equal(budget.sample(16.667, 2, true, i % 3 ? 1 : 2), 0);
  assert.equal(budget.sample(16.667, 2, true, 1), -.16);
  for (let i = 0; i < 240; i++) assert.equal(budget.sample(16.667, 2, true, i % 50 ? 0 : 2), 0);
});

test('render queue never blocks and immediately releases completed or invalid fences', () => {
  let pending = true;
  const freed = [];
  let id = 0;
  const gpu = {
    TIMEOUT_EXPIRED: 2, SYNC_GPU_COMMANDS_COMPLETE: 1,
    fenceSync: () => ++id,
    clientWaitSync: (_, flags, timeout) => {
      assert.equal(timeout, 0);
      return pending ? 2 : 3;
    },
    deleteSync: fence => freed.push(fence),
  };
  const queue = new RenderQueue(gpu);
  for (let i = 0; i < 10; i++) if (queue.poll() < 2) queue.submit();
  assert.equal(queue.submitted, 2);
  assert.equal(queue.skipped, 8);
  pending = false;
  assert.equal(queue.poll(), 0);
  assert.deepEqual(freed, [1,2]);
  queue.submit();
  queue.reset();
  assert.deepEqual(freed, [1,2,3]);
  assert.equal(queue.skipped, 0);
});
