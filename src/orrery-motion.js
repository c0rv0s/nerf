// Shared, deterministic clock for the moving observatory. Network clients
// sample world time rather than accumulating their own rotation.
export const ORRERY_DWELL = 6;
export const ORRERY_TRAVEL = 12;
export const ORRERY_QUARTER = ORRERY_DWELL + ORRERY_TRAVEL;
export const ORRERY_PERIOD = ORRERY_QUARTER * 4;
export function orreryPose(time) {
  const t = ((time % ORRERY_PERIOD) + ORRERY_PERIOD) % ORRERY_PERIOD;
  const quarter = Math.floor(t / ORRERY_QUARTER);
  const local = t - quarter * ORRERY_QUARTER;
  const u = Math.max(0, (local - ORRERY_DWELL) / ORRERY_TRAVEL);
  const blend = u * u * u * (10 + u * (-15 + u * 6));
  return {
    angle: ((quarter + blend) * Math.PI) / 2,
    moving: local > ORRERY_DWELL,
    eastWest: quarter % 2 === 0,
    seconds:
      local <= ORRERY_DWELL ? ORRERY_DWELL - local : ORRERY_QUARTER - local,
    angularSpeed:
      local <= ORRERY_DWELL
        ? 0
        : (30 * u * u * (u - 1) ** 2 * Math.PI) / (2 * ORRERY_TRAVEL),
  };
}
export function orreryRideDelta(previousAngle, nextAngle) {
  const d = nextAngle - previousAngle;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

// Keep the permanent graph usable while the bridge is away. Commit only if
// the slower, unboosted run can reach solid ground before departure.
export function orreryCrossing(pos, pose, speed) {
  if (pose.moving || Math.abs(pos.y - 10) > .18) return null;
  const along = pose.eastWest ? pos.x : pos.z;
  const side = pose.eastWest ? pos.z : pos.x;
  const r = Math.abs(along);
  if (Math.abs(side) > 1.55 || !((r >= 12.5 && r <= 19) || (r >= 43 && r <= 51))) return null;
  const end = Math.sign(along) * (r < 20 ? 45.5 : 16);
  if (pose.seconds < .85 + Math.hypot(end-along, side) / speed) return null;
  return pose.eastWest ? [end,10,0] : [0,10,end];
}

export function onOrreryDeck(position, angle, grounded, verticalVelocity = 0) {
  if (!grounded || verticalVelocity > 0.1 || Math.abs(position.y - 10) > 0.18)
    return false;
  const radius = Math.hypot(position.x, position.z);
  if (radius >= 24.1 && radius <= 30.9) return true;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const x = position.x * c + position.z * s;
  const z = -position.x * s + position.z * c;
  return (
    Math.abs(z) < 2.9 &&
    ((Math.abs(x) > 20.1 && Math.abs(x) < 24.2) ||
      (Math.abs(x) > 30.8 && Math.abs(x) < 42.9))
  );
}

// The lower drive coasts at one revolution per docking interval.
// The indexing clutch adds a half turn each time the bridge changes axes.
export function pinionAngle(time, pose) {
  return time * (2*Math.PI/ORRERY_QUARTER) + 2*pose.angle;
}

export function carryPinionRider(ch, wheels, delta) {
  if (!ch.grounded || ch.vel?.y > .1 || ch.grind || Math.abs(ch.pos.y) > .09) return;
  for(const wheel of wheels) {
    const dx=ch.pos.x-wheel.x, dz=ch.pos.z-wheel.z;
    if(dx*dx+dz*dz>5.98*5.98)continue;
    // The fixed thresholds between teeth are flush, safe stepping stones.
    if(Math.abs(dx*wheel.cos+dz*wheel.sin)>4.85 && Math.abs(dz*wheel.cos-dx*wheel.sin)<2.6)return;
    const c=Math.cos(delta), s=wheel.direction*Math.sin(delta);
    ch.pos.x=wheel.x+dx*c-dz*s;
    ch.pos.z=wheel.z+dx*s+dz*c;
    return;
  }
}
