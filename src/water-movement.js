export const DROWNING_GRACE_SECONDS = 30;

// Currents only boost ascent. Swimmers can cross or dive through them.
export function inCurrent(zone, pos) {
  if (!zone?.vents || pos.y > zone.surfaceY - 5) return false;
  for (const vent of zone.vents) {
    if (pos.y >= vent.y && (pos.x-vent.x)**2 + (pos.z-vent.z)**2 < vent.radius**2) {
      return true;
    }
  }
  return false;
}

export function liftCurrent(zone, pos, speed) {
  return speed >= 2 && inCurrent(zone, pos) ? speed + 12 : speed;
}

export function needsAir(submerged, depth, riseSpeed) {
  return submerged + depth / riseSpeed + 1.5 >= DROWNING_GRACE_SECONDS;
}

export function waterSpeedMultiplier(character, water, eyeHeight = character.eyeHeight ?? 1.55) {
  if (!water) return 1;

  const waterDepth = water.surfaceY - character.pos.y;
  const fullyUnderwater = character.pos.y + eyeHeight < water.surfaceY - 0.1;
  if (fullyUnderwater) return 0.82;
  if (waterDepth < character.height * 0.5) return 0.9;
  return 0.68;
}

export function waterVerticalInput(keys, world, hasGrapple = false) {
  if (keys?.Space) return 'up';
  const shiftHeld = !!(keys?.ShiftLeft || keys?.ShiftRight);
  if (!shiftHeld) return 'neutral';

  // Shift belongs to these map-specific abilities before it belongs to
  // swimming: mounted Red Rock gallop, and an equipped Canopy grapple.
  if (world?.mounted) return 'neutral';
  if (world?.grappleEnabled && hasGrapple) return 'neutral';
  return 'down';
}

export function clearDrowningState(character) {
  if (!character) return 0;
  const submergedSeconds = Number.isFinite(character._drownT) ? character._drownT : 0;
  character._drownT = 0;
  character._drownDamageT = 0;
  character._drowning = false;
  return submergedSeconds;
}
