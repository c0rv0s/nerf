import * as THREE from 'three';

export const DASH_COOLDOWN = 3;
const duration = .18;

// Extra travel goes through the normal collision substeps. A bumper's impulse survives the dash.
export class Dash {
  direction = new THREE.Vector3();
  velocity = new THREE.Vector3();
  normal = new THREE.Vector3();

  constructor() { this.reset(); }

  reset() {
    this.pending = this.active = false;
    this.cooldown = this.remaining = 0;
    this.velocity.setScalar(0);
  }

  step(dt, up, x, y, z, scale, blocked) {
    let started = false;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.pending && !this.cooldown && !blocked) {
      this.direction.set(x,y,z);
      this.direction.addScaledVector(up,-this.direction.dot(up));
      if (this.direction.lengthSq() > .0001) {
        this.direction.normalize().multiplyScalar(3.6 * scale);
        this.normal.copy(up);
        this.remaining = duration;
        this.cooldown = DASH_COOLDOWN;
        started = true;
      }
    }
    this.pending = false;
    if (blocked || this.normal.dot(up)<.98) this.remaining = 0;
    this.active = this.remaining > 0 && dt > 0;
    if (this.active) {
      // Integrate the ease-out over the frame, including a partial last frame.
      const a = this.remaining/duration;
      this.remaining = Math.max(0,this.remaining-dt);
      const b = this.remaining/duration;
      this.velocity.copy(this.direction).multiplyScalar((a-b)*(.64+.36*(a+b))/dt);
    } else this.velocity.setScalar(0);
    return started;
  }
}

export function motionVelocity(ch) {
  const v = ch.vel, extra = ch.dash?.active && ch.dash.velocity;
  return { x:(v?.x||0)+(extra?.x||0), y:(v?.y||0)+(extra?.y||0), z:(v?.z||0)+(extra?.z||0) };
}
