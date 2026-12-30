import * as THREE from 'three';

const { clamp, damp, smoothstep } = THREE.MathUtils;
const normal = new THREE.Vector3(), up = new THREE.Vector3(0,1,0), local = new THREE.Vector3(), delta = new THREE.Vector3();
const inverse = new THREE.Quaternion(), floor = new THREE.Quaternion();
const toe = new THREE.Euler(0,0,0,'YZX');
const thigh = Math.hypot(.37,.013), shin = Math.hypot(.305,.013);
const thighRest = Math.atan(.013/.37), shinRest = Math.atan(.013/.305);
export const WHEEL_RADIUS = .056;
export const WHEEL_CENTERS = [-.078,.045,.168];

// Bone order matches the rigid pads in kitGeometry.
export function createSkaterRig(mounted=false, skis=false) {
  const bones = [];
  function bone(parent, x,y,z) {
    const b = new THREE.Bone();
    b.position.set(x,y,z);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const hips = bone(null,0,.82,0);
  const chest = bone(hips,0,.21,0);
  const head = bone(chest,0,.377,0);
  const legs = [-1,1].map(s => {
    const upper = bone(hips,s*.146,0,0);
    return { upper, lower:bone(upper,0,-.37,.013), ankle:new THREE.Vector3() };
  });
  const arms = [-1,1].map(s => bone(chest,s*.303,.236,.013));
  for (const leg of legs) leg.foot = bone(leg.lower,0,-.305,-.013);
  const elbows = arms.map((arm,i) => bone(arm,(2*i-1)*.087,-.286,-.003));
  for (const leg of legs) {
    leg.wheels = mounted || skis ? [] : WHEEL_CENTERS.map(z => bone(leg.foot,0,WHEEL_RADIUS-.145,z));
    leg.spin = 0;
    leg.roll = 0;
  }
  hips.updateMatrixWorld(true);
  return { elbows, bones, hips, chest, head, arms, legs, mounted, skis, phase:0, pace:0, air:0,
    steer:0, direction:1, reverse:false, bank:0, landing:0, slide:0, stance:1,
    slope:up.clone(), travel:new THREE.Vector3() };
}

// The knee tracks the toe. Solve both links before leveling the wheel frame.
function bendLeg(hips, {upper,lower,foot,ankle,yaw}) {
  delta.copy(upper.position).applyQuaternion(hips.quaternion).add(hips.position);
  delta.subVectors(ankle,delta).applyAxisAngle(up,-yaw);
  const d = clamp(delta.length(),thigh-shin+.001,thigh+shin-.0001);
  const hipBend = Math.acos((d*d+thigh*thigh-shin*shin)/(2*thigh*d));
  const kneeBend = Math.acos((d*d-thigh*thigh-shin*shin)/(2*thigh*shin));
  const pitch = Math.atan2(delta.z,Math.hypot(delta.x,delta.y));
  upper.rotation.set(thighRest-pitch-hipBend,yaw-hips.rotation.y,Math.atan2(delta.x,-delta.y),'YZX');
  lower.rotation.x = kneeBend-thighRest-shinRest;
  inverse.copy(hips.quaternion).multiply(upper.quaternion).multiply(lower.quaternion).invert();
  foot.quaternion.premultiply(inverse);
}

export function skateRate(speed) {
  return Math.min(1.36,.62+.05*speed) * Math.min(1,speed/3.5);
}

function plantLegs(hips,legs) {
  // Drop the pelvis before the downhill leg loses contact.
  for(const leg of legs) {
    delta.copy(leg.upper.position).applyQuaternion(hips.quaternion).add(hips.position).sub(leg.ankle);
    const reach = Math.sqrt(Math.max(.01,(thigh+shin-.001)**2-delta.x**2-delta.z**2));
    hips.position.y = Math.min(hips.position.y,leg.ankle.y+reach);
  }
  for (const leg of legs) bendLeg(hips,leg);
}

function ski(rig, speed, drive) {
  const { hips, legs, steer, air, slide, bank, direction } = rig;
  const tuck = smoothstep(speed,7,25)*drive;
  const edge = -bank*direction;
  hips.position.set(-edge*.42,.766-.092*drive-.083*tuck-.13*slide-.074*rig.landing,0)
    .applyAxisAngle(up,steer);
  // Keep the waist behind the first-person view without stretching the outside leg.
  if (rig.legsOnly) hips.position.z -= .22+.13*Math.cos(steer);
  hips.rotation.y = rig.legsOnly ? steer*.55 : steer;
  for (let i=0; i<2; i++) {
    const leg = legs[i], s = 2*i-1;
    const width = .176+.024*drive+.074*slide-.024*air;
    const ahead = s*(.072*drive+.16*edge+.105*air);
    leg.ankle.set(s*width,.145+Math.abs(edge)*.08+air*(.172+s*.023),ahead)
      .applyAxisAngle(up,steer).applyQuaternion(floor);
    leg.yaw = steer;
    toe.set(-air*(.14-s*.036),steer,edge);
    leg.foot.quaternion.setFromEuler(toe).premultiply(floor);
  }
  plantLegs(hips,legs);
}

function skate(rig, dt, facing, grounded, speed, grinding) {
  const { hips, legs, pace, air, slide } = rig;
  if (grounded && !grinding && !rig.skis) rig.phase = (rig.phase + dt*skateRate(speed)) % 1;
  const drive = pace * (1-air)*(1-slide);
  const side = local.x/Math.max(1,speed), forward = local.z/Math.max(1,speed);
  // Hysteresis keeps the hips from flipping when the player aims across a strafe.
  if (forward < -.47) rig.reverse = true;
  if (forward > .47 || speed < .4) rig.reverse = false;
  const sign = rig.reverse ? -1 : 1;
  const limit = rig.skis ? Math.PI/2 : 1.16;
  let heading = speed > .4 ? clamp(Math.atan2(side*sign,forward*sign),-limit,limit) : 0;
  if (grinding) {
    // Stand across the rail, with the upper body free to aim down either side.
    if (side*rig.stance<-.38) rig.stance *= -1;
    heading = clamp(Math.atan2(-forward*rig.stance,side*rig.stance),-1.5,1.5);
  }
  rig.steer += clamp(damp(rig.steer,heading,12,dt)-rig.steer,-6*dt,6*dt);
  rig.direction = damp(rig.direction,sign,10,dt);
  if (dt > 0) {
    local.set(side,0,forward).applyQuaternion(facing);
    const turn = delta.crossVectors(rig.travel,local).dot(normal.copy(up).applyQuaternion(facing));
    rig.bank = damp(rig.bank,clamp(turn*.085/dt,-.32,.32)*drive,8,dt);
    rig.travel.copy(local);
  }
  local.copy(rig.slope).applyQuaternion(inverse);
  floor.setFromUnitVectors(up,local);
  if (rig.skis) {
    ski(rig,speed,drive);
    return 0;
  }
  const reachScale = Math.max(.23,1-Math.hypot(local.x,local.z)*1.07);
  const wave = (rig.phase-.14)*Math.PI*2;
  const weight = -Math.cos(wave)*drive*reachScale;
  const shift = weight*.135 + rig.bank*.21*rig.direction;
  const idle = (1-drive)*(1-air)*(1-slide);
  hips.position.set(shift,.795-(rig.crouch || 0)*idle-.136*drive+.014*Math.cos(2*wave)*drive-.052*rig.landing-.187*slide,0)
    .applyAxisAngle(up,rig.steer);
  hips.rotation.y = rig.steer-weight*.145;
  const back = (1-rig.direction)*.5;
  const stride = drive*reachScale;
  for (let i=0; i<2; i++) {
    const leg = legs[i], s = 2*i-1, t = (rig.phase+.5*i)%1;
    // Glide under the loaded hip, push out on the inside edge, then recover low.
    const push = smoothstep(t,.255,.595);
    const out = push-smoothstep(t,.615,.978);
    // Backwards C-cuts sweep the heel out and keep the wheels down.
    const lift = Math.sin(Math.PI*smoothstep(t,.56,1))*stride*(1-back);
    const x = s*(.155 + (rig.spread || 0)*idle + stride*(.314*out*(1-.27*back)-.035) + air*.046 + slide*.106);
    const along = .121-.365*(push-smoothstep(t,.69,1));
    const z = s*(rig.spread || 0)*idle*.71 + stride*(along*(1-back)+back*(.239*out-.103))+air*s*.197;
    const edge = s*.33*out*stride-rig.bank*.54*rig.direction+slide*.18;
    const y = .145 + Math.abs(edge)*.026 + .138*lift + air*(.184+s*.034);
    leg.ankle.set(x,y,z).applyAxisAngle(up,rig.steer).applyQuaternion(floor);
    leg.yaw = rig.steer + s*(.09-.066*drive+.29*out*stride*rig.direction);
    toe.set(.47*lift+air*(.3-s*.23),leg.yaw,edge);
    leg.foot.quaternion.setFromEuler(toe).premultiply(floor);
    leg.spin = grounded && lift < .01 && !grinding ? speed*rig.direction/WHEEL_RADIUS : leg.spin*Math.exp(-1.35*dt);
    leg.roll = (leg.roll+leg.spin*dt)%(2*Math.PI);
    for (const wheel of leg.wheels) wheel.rotation.x = leg.roll;
  }
  plantLegs(hips,legs);
  return weight;
}

export function poseSkater(rig, dt, facing, velocity, grounded, pitch, main, offHand, kick, grinding=false) {
  const { hips, chest, head, arms, mounted } = rig;
  inverse.copy(facing).invert();
  if (velocity) local.copy(velocity).applyQuaternion(inverse);
  else local.set(0,0,0);
  const speed = Math.hypot(local.x,local.z);
  const side = local.x/Math.max(1,speed);
  grounded ??= Math.abs(local.y)<2.5;
  rig.pace = damp(rig.pace,Math.min(1,speed/7),10,dt);
  rig.landing = damp(rig.landing,grounded ? rig.air : 0,grounded ? 17 : 9,dt);
  rig.air = damp(rig.air,grounded ? 0 : 1,15,dt);
  rig.slide = damp(rig.slide,grinding ? 1 : 0,23,dt);
  let weight = 0;
  if (mounted) {
    // Keep the legs astride the saddle while the chest follows aim.
    hips.position.y = .567+(rig.horse?.position.y || 0);
    hips.rotation.y = rig.horse?.rotation.y || 0;
    for (const [i,leg] of rig.legs.entries()) {
      const s = i*2-1;
      leg.upper.rotation.set(-.38,0,s*1.2,'YZX');
      inverse.copy(leg.upper.quaternion).invert();
      leg.lower.rotation.set(.26,0,s*.39,'YZX');
      leg.lower.quaternion.premultiply(inverse);
      inverse.copy(leg.upper.quaternion).multiply(leg.lower.quaternion).invert();
      leg.foot.rotation.set(-.055,s*.12,0);
      leg.foot.quaternion.premultiply(inverse);
    }
  } else {
    weight = skate(rig,dt,facing,grounded,speed,grinding);
  }
  const drive = rig.pace*(1-rig.air);
  const rest = mounted ? 0 : (1-rig.pace)*(1-rig.air)*(1-rig.slide);
  const lean = mounted ? .14*drive : (rig.crouch || 0)*rest*3.4+.31*drive+.16*rig.air+.1*rig.landing
    + (rig.skis ? .16*smoothstep(speed,7,25)*drive : 0);
  const roll = (rig.tilt || 0)*rest-weight*.11-side*drive*.135-rig.bank;
  chest.rotation.set(lean-pitch*.25,-hips.rotation.y+weight*.083,roll,'YXZ');
  head.rotation.set(-pitch*.59-chest.rotation.x*.79,-weight*.088,-roll*.83);
  inverse.copy(hips.quaternion).multiply(chest.quaternion).invert();
  for (let i=0;i<2;i++) {
    const s = i*2-1;
    const holding = i === main || offHand;
    const relaxed = rig.spread && !holding ? rest : 0;
    rig.elbows[i].rotation.x = relaxed * (rig.drop ?? 1.35);
    if (holding) {
      const recoil = i === main || main === 0 ? .135*kick*kick : 0;
      arms[i].rotation.set(-pitch-recoil,0,s*.038,'XYZ');
      arms[i].quaternion.premultiply(inverse);
    } else {
      const drop = -relaxed*(rig.drop === 0 ? -.78 : .39);
      arms[i].rotation.set(.49+drop+weight*s*.73,-s*.21+weight*.37,s*(.1+.085*relaxed+.23*drive+.48*rig.air+.82*rig.slide),'ZXY');
    }
  }
  hips.updateMatrixWorld(true);
}
