import { MathUtils, Vector3 } from 'three';

const { clamp, damp } = MathUtils;
const cell = n => Math.floor(n/8);
const key = (x,z) => x*65536+z;
const tangent = new Vector3(), forward = new Vector3();
const trainClearance = 8.65;

// Index only authored lines. Crossing a rail from below never catches a skate.
export function addGrindRail(world, points, { width=.7, loop=false, train=false }={}) {
  const rail = { segments:[], length:0, width, loop, train };
  const index = world.grindIndex ||= new Map();
  for (let i=1;i<points.length;i++) {
    const a = new Vector3().fromArray(points[i-1]), b = new Vector3().fromArray(points[i]);
    const dir = b.clone().sub(a), length = dir.length();
    const flatSq = dir.x*dir.x+dir.z*dir.z;
    if (flatSq < 1e-8) continue;
    const segment = { a,b,rail,start:rail.length,length,flatSq,dir:dir.normalize() };
    rail.length += length;
    rail.segments.push(segment);
    for (let x=cell(Math.min(a.x,b.x)-width);x<=cell(Math.max(a.x,b.x)+width);x++) {
      for (let z=cell(Math.min(a.z,b.z)-width);z<=cell(Math.max(a.z,b.z)+width);z++) {
        const k = key(x,z);
        if (!index.has(k)) index.set(k,[]);
        index.get(k).push(segment);
      }
    }
  }
  if (rail.length) (world.grindRails ||= []).push(rail);
  return rail;
}

export function sampleGrind(rail, distance, pos, dir) {
  const { segments,length } = rail;
  const d = rail.loop ? MathUtils.euclideanModulo(distance,length) : clamp(distance,0,length);
  let lo=0, hi=segments.length;
  while (lo+1<hi) {
    const mid = (lo+hi)>>1;
    if (segments[mid].start<=d) lo=mid;
    else hi=mid;
  }
  const segment = segments[lo];
  pos.copy(segment.a).addScaledVector(segment.dir,d-segment.start);
  dir.copy(segment.dir);
  return d;
}

// Bind both boarding points to the path graph, keeping the rail's feet above the landing.
export function connectRail(world, points, start, end) {
  const rail=addGrindRail(world,points,{width:.85});
  const nodes=[start,end].map(coords=>{
    const pos=new Vector3().fromArray(coords);
    const existing=world.waypoints.findIndex(n=>n.pos.equals(pos));
    if(existing!==-1)return existing;
    return world.waypoints.push({pos,links:[]})-1;
  });
  (world.skateLinks ||= []).push({rail,nodes});
  world.manualLinks.push([...start,...end]);
  return rail;
}

function release(ch, delay) {
  ch.grind = null;
  ch.grindLock = delay;
  ch.grounded = false;
}

export function jumpFromRail(ch, x, z) {
  const { speed,rail,distance,sign } = ch.grind;
  sampleGrind(rail,distance,ch.pos,tangent);
  tangent.multiplyScalar(sign);
  // Keep the launch speed and let movement keys steer toward a landing.
  let side = clamp((x*tangent.z-z*tangent.x)/Math.hypot(tangent.x,tangent.z),-1,1);
  if (ch.grind.warning && Math.abs(side)<.35) side = side<0 ? -1 : 1;
  const angle = Math.atan2(tangent.x,tangent.z)+side*.87;
  ch.vel.set(Math.sin(angle)*speed,ch.world.jumpVel+Math.max(0,tangent.y*5),Math.cos(angle)*speed);
  release(ch,.38);
}

function trainImpact(ch, world) {
  const { rail,distance } = ch.grind, train = world.transit;
  if (!rail.train || !train?.pose) return false;
  const { pose,schedule } = train;
  const ahead = MathUtils.euclideanModulo(distance-pose.distance+rail.length/2,rail.length)-rail.length/2;
  const end = Math.sign(ahead) || 1;
  const clearance = Math.abs(ahead)-trainClearance;
  if (clearance>0) {
    const closing = end*((pose.station<0 ? schedule.speed : 0)-ch.grind.sign*ch.grind.speed);
    ch.grind.warning = clearance < (ch.grind.warning ? 1.6 : 1.1)*closing;
    return false;
  }
  forward.fromArray(pose.tangent);
  // Throw to the outside of a bend so the cab can't sweep the skater back in.
  const next = schedule.atDistance(pose.distance+end*15).position;
  const bend = (next[0]-pose.position[0])*forward.z-(next[2]-pose.position[2])*forward.x;
  const yaw = ch.isPlayer ? ch.yaw+Math.PI : ch.aimYaw || 0;
  const look = Math.sin(yaw)*forward.z-Math.cos(yaw)*forward.x;
  const side = Math.abs(bend)>.12 ? -Math.sign(bend) : look<0 ? -1 : 1;
  const speed = pose.station<0 && end>0 ? schedule.speed : 0;
  const across = 13*side/Math.hypot(forward.x,forward.z);
  ch.pos.fromArray(pose.position).addScaledVector(forward,end*8.8);
  ch.vel.copy(forward).multiplyScalar(speed+end*4);
  ch.vel.x += forward.z*across;
  ch.vel.z -= forward.x*across;
  ch.vel.y = 8.5+Math.max(0,forward.y*speed);
  release(ch,.72);
  ch.trainBump = .4;
  ch.coyote = 0;
  return true;
}

export function catchGrind(ch, world, previousY) {
  const { x,y,z } = ch.pos;
  const nearby = world.grindIndex.get(key(cell(x),cell(z)));
  if (!nearby) return false;
  let closest, distance, best = Infinity;
  for (const s of nearby) {
    const { a,b,rail } = s;
    const t = clamp(((x-a.x)*(b.x-a.x)+(z-a.z)*(b.z-a.z))/s.flatSq,0,1);
    const h = a.y+(b.y-a.y)*t;
    if (previousY<h-.13 || y>h+.36 || y<h-.65) continue;
    const d2 = (x-a.x-(b.x-a.x)*t)**2 + (z-a.z-(b.z-a.z)*t)**2;
    if (d2>rail.width**2 || d2+(h-y)**2>=best) continue;
    best = d2+(h-y)**2;
    closest = s;
    distance = s.start+t*s.length;
  }
  if (!closest) return false;
  const { rail,dir } = closest;
  const along = ch.vel.x*dir.x+ch.vel.z*dir.z;
  const yaw = ch.isPlayer ? (ch.yaw || 0)+Math.PI : ch.aimYaw || 0;
  const look = dir.x*Math.sin(yaw)+dir.z*Math.cos(yaw);
  const sign = Math.abs(along)>1.5 ? Math.sign(along) : look<-.001 ? -1 : 1;
  if (!rail.loop && (sign>0 ? rail.length-distance : distance)<.25) return false;
  // Stepping out of an open train must never magnetize the passenger to it.
  if (rail.train && world.transit?.pose) {
    const gap = Math.abs(distance-world.transit.pose.distance);
    if (Math.min(gap,rail.length-gap)<trainClearance) return false;
  }
  const speed = clamp(Math.max(Math.abs(along),world.playerSpeed*1.38),13,26);
  ch.grind = {rail,distance,sign,speed,age:0};
  sampleGrind(rail,distance,ch.pos,ch.vel);
  ch.vel.multiplyScalar(sign*speed);
  ch.jumpBuffer = 0;
  return true;
}

// Return null to continue the ordinary capsule simulation.
export function moveGrind(ch, world, dt) {
  ch.grindLock = Math.max(0,(ch.grindLock || 0)-dt);
  ch.trainBump = Math.max(0,(ch.trainBump || 0)-dt);
  if (world.induction && ch.grounded && !ch.grind && !ch.grindLock && !ch.dash?.active &&
      !ch.grappleAttached && !ch.jetpack?.active && !(ch.paralyzeT>0)) {
    const rail=world.induction;
    const start=rail.segments[0].a, end=rail.segments.at(-1).b;
    const sign=ch.pos.distanceToSquared(start)<1.25 ? 1 : ch.pos.distanceToSquared(end)<1.25 ? -1 : 0;
    if(!sign) ch.inductionArrival=false;
    if(sign && !ch.inductionArrival){
      ch.grind={rail,distance:sign===1?0:rail.length,sign,speed:18,age:0};
      ch.jumpBuffer=0;
    }
  }
  const ride = ch.grind;
  if (!ride) return null;
  if (ch.grappleAttached || ch.jetpack?.active || ch.dash?.active || ch.paralyzeT>0) {
    release(ch,.26);
    return null;
  }
  if (trainImpact(ch,world)) return false;
  const { rail,sign } = ride;
  ride.age += dt;
  sampleGrind(rail,ride.distance,ch.pos,tangent);
  const grade = tangent.y*sign;
  const flat = Math.max(17.5,world.playerSpeed*1.55) * (ch.speedMult>1 ? 1.35 : 1);
  const motor = rail===world.induction;
  const target = motor ? 25 : clamp(flat-grade*(grade>0 ? 9 : 17),13,32);
  const speed = damp(ride.speed,target,3.8,dt);
  const next = ride.distance+sign*dt*(ride.speed+speed)*.5;
  ride.speed = speed;
  ride.distance = sampleGrind(rail,next,ch.pos,ch.vel);
  ch.vel.multiplyScalar(sign*speed);
  if (trainImpact(ch,world)) return false;
  if (!rail.loop && (next<=0 || next>=rail.length)) {
    release(ch,motor ? 1.4 : .28);
    if (motor) { ch.inductionArrival=true; ch.vel.setLength(6).setY(0); }
    else ch.vel.y = Math.max(2,ch.vel.y);
    return false;
  }
  return true;
}
