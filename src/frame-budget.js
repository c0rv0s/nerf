// Measure a window of presentation intervals. A single short callback is not a new display rate.
export class FrameBudget {
  constructor() { this.reset(); }

  reset() {
    this.cadence = 1000 / 60;
    this.stableMs = 0;
    this.graceMs = 650;
    this.windowMs = 0;
    this.late = this.missed = 0;
    this.intervals = [];
    this.work = [];
  }

  sample(frameMs, workMs, calibrating, pending = 0) {
    if (!(frameMs > 1 && frameMs < 200)) return 0;
    if (this.graceMs > 0) {
      this.graceMs -= frameMs;
      return 0;
    }
    this.intervals.push(frameMs);
    this.work.push(workMs);
    if (pending) this.late++;
    if (pending >= 2) this.missed++;
    this.windowMs += frameMs;
    const frames = this.intervals, n = frames.length;
    const backlog = this.windowMs >= 400 && ((this.missed >= 3 && this.missed > n * .08) || this.late > n * .65);
    if (!backlog && this.windowMs < (calibrating ? 1250 : 2200)) return 0;
    frames.sort((a,b) => a-b);
    this.cadence = Math.min(1000/60, frames[Math.floor(n * .18)]);
    const limit = Math.max(1000/80, this.cadence);
    const slow = frames[Math.floor(n * .8)] > limit * 1.35;
    const mean = this.windowMs / n;
    const busy = this.work.filter(t => t > limit * .72).length / n;
    let step = 0;
    if (backlog || this.late > n * .28) {
      step = this.missed > n * .18 ? -.16 : -.08;
      this.stableMs = 0;
    } else if (slow && mean > limit * 1.09) {
      step = mean > limit * 1.6 || busy > .5 ? -.16 : -.08;
      this.stableMs = 0;
    } else if (mean < limit * 1.04 && !slow && busy < .04 && this.late < n * .05) {
      this.stableMs += this.windowMs;
      if (this.stableMs > (calibrating ? 5400 : 18000)) {
        this.stableMs = 0;
        step = .04;
      }
    } else this.stableMs = 0;
    this.late = this.missed = this.windowMs = frames.length = this.work.length = 0;
    if (step) this.graceMs = 600;
    return step;
  }
}

// Never wait for the GPU. At capacity, advance the game and drop the stale view.
export class RenderQueue {
  constructor(gl) {
    this.gl = gl;
    this.fences = [];
    this.reset();
  }

  reset() {
    for (const fence of this.fences) this.gl.deleteSync(fence);
    this.fences.length = this.skipped = this.submitted = 0;
  }

  poll() {
    const gl = this.gl;
    while (this.fences.length) {
      if (gl.clientWaitSync(this.fences[0], 0, 0) === gl.TIMEOUT_EXPIRED) break;
      gl.deleteSync(this.fences.shift());
    }
    if (this.fences.length >= 2) this.skipped++;
    return this.fences.length;
  }

  submit() {
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) this.fences.push(fence);
    this.submitted++;
  }
}

export function pixelRatio(dpr, cap, scale, width, height) {
  // Bound fill rate on Retina/4K without losing adaptive scaling on a 1x screen.
  return Math.min(dpr, cap, Math.sqrt(3500000 / Math.max(1, width * height))) * scale;
}
