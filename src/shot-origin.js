import * as THREE from 'three';
import { pointHitsWorld } from './engine.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';

export const eyeHeight = world => world.mounted ? 2.48 + HORSE_HEIGHT_DELTA : 1.6;

// The host and firing client share one sightline. Only the visible dart starts
// off to the side. VR instead uses the controller pose for both.
export function playerShot(world, base, up, dir, side, scale, muzzle, beam) {
  const origin = base.clone().addScaledVector(up,eyeHeight(world)*scale);
  if (muzzle) {
    origin.x += muzzle.x;
    origin.y += muzzle.y;
    origin.z += muzzle.z;
    return { origin };
  }
  const offset = new THREE.Vector3().crossVectors(dir,up).normalize()
    .multiplyScalar(side*.18*scale).addScaledVector(up,-.22*scale).addScaledVector(dir,1.1*scale);
  if (!beam) return { origin, offset };
  const probe = new THREE.Vector3();
  for (let i=1; i<=12; i++) {
    if (pointHitsWorld(probe.copy(origin).addScaledVector(offset,i/12),.072*scale,world)) break;
    if (i===12) origin.copy(probe);
  }
  return { origin };
}
