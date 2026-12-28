import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Parts } from './toy-parts.js';
import { keepGeometry } from './render-resources.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';
import { inRampFootprint, rampSurfaceY } from './engine.js';

const ink = 0x10122b, pad = 0x303450, cream = 0xfffaf1, mango = 0xffb50b;
const citrus = 0xff4c11, aqua = 0x22fcfc, royal = 0x283eb4;
const identities = new THREE.Matrix4();
const local = new THREE.Vector3(), inverse = new THREE.Quaternion();
let geometry;

// Rigid pads on eleven joints. One kit draw, one trim draw, including the skates.
function kitGeometry() {
  const team = new Parts(), detail = new Parts();
  const batches = [[], []];
  function bind(index) {
    for (const [i, parts] of [team, detail].entries()) {
      if (!parts.shapes.length) continue;
      const g = parts.geometry(), count = g.attributes.position.count;
      const ids = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
      for (let j = 0; j < ids.length; j += 4) {
        ids[j] = index;
        weights[j] = 1;
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ids, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
      batches[i].push(g);
    }
  }
  function badge(x, y, z, size, sign) {
    const shape = new THREE.Shape();
    const path = [[.1,.52],[-.43,-.08],[-.05,-.08],[-.22,-.55],[.44,.12],[.06,.12],[.32,.52]];
    for (const [i, [px, py]] of path.entries()) shape[i ? 'lineTo' : 'moveTo'](px * size, py * size);
    const logo = new THREE.ShapeGeometry(shape);
    if (sign < 0) logo.rotateY(Math.PI);
    detail.paint(logo, mango, x, y, z);
  }
  detail.oval(ink, 0,.836,0, .237,.144,.16);
  detail.link(pad, [0,.895,0], [0,.977,0], .221,.211,12);
  detail.box(mango, 0,.935,.21, .105,.07,.028);
  bind(0);
  // Racing jersey, kidney guard, shoulder cups and raised neck.
  team.paint(new THREE.CylinderGeometry(.275,.2,.354,12).scale(1,1,.69), cream, 0,1.145,0);
  team.oval(cream, 0,1.282,0, .276,.109,.19,12);
  detail.link(ink, [0,1.31,0], [0,1.45,0], .15,.12,10);
  detail.link(cream,[0,1.331,0], [0,1.379,0], .16,.152,10);
  for (const sign of [-1,1]) {
    detail.box(ink, 0,1.173,sign*.173, .224,.201,.034,-sign*.125);
    badge(0,1.173,.198*sign,.185,sign);
    for (const side of [-1,1]) {
      detail.box(cream, side*.155,1.201,sign*.136,.044,.294,.047,-sign*.12,-side*.21);
      detail.box(mango, side*.171,1.197,sign*.128,.023,.298,.044,-sign*.12,-side*.21);
    }
  }
  bind(1);
  // Full-face shell with a smoked, curved wraparound lens.
  detail.oval(ink, 0,1.543,.015, .206,.204,.206,14);
  team.oval(cream, 0,1.644,-.006, .232,.205,.232,16);
  detail.oval(cream, 0,1.641,-.004, .063,.213,.239);
  detail.oval(mango, 0,1.644,-.004, .034,.214,.241);
  const lens = (color,y,rx,ry,rz,start,span,extent=1.18) => {
    const shell = new THREE.SphereGeometry(1,16,5,Math.PI/2-extent,extent*2,start,span);
    detail.paint(shell.scale(rx,ry,rz),color,0,y,.025);
  };
  lens(ink,1.571,.245,.218,.236,1.02,1.025);
  lens(mango,1.571,.25,.221,.242,1.087,.885,1.115);
  lens(0x131437,1.571,.255,.227,.245,1.151,.758,1.047);
  lens(0x164689,1.571,.257,.228,.249,1.17,.268,1.01);
  lens(aqua,1.571,.258,.229,.25,1.181,.079,.999);
  for (const side of [-1,1]) {
    detail.box(cream, .109*side,1.605,.248,.028,.061,.014,0,-.37);
    detail.oval(ink,.12*side,1.788,.085,.022,.007,.032,8);
    detail.link(ink,[.172*side,1.534,0],[.233*side,1.534,0],.107,.092,12);
    detail.link(mango,[.23*side,1.534,0],[.247*side,1.534,0],.073,.06,10);
    detail.link(ink,[.24*side,1.534,0],[.256*side,1.534,0],.043,.044,10);
  }
  team.oval(cream,0,1.424,.119,.17,.063,.11);
  for (const x of [-.052,0,.052]) detail.box(ink,x,1.424,.228,.022,.039,.018,-.26);
  bind(2);
  for (const [i, s] of [-1, 1].entries()) {
    const x = s*.146;
    detail.link(ink, [x,.82,0], [x,.45,.013], .125,.091);
    team.link(cream, [x,.814,0], [x,.643,.007], .131,.121);
    detail.link(cream, [x,.679,0], [x,.648,.007], .131,.13);
    detail.link(mango, [x,.647,.007], [x,.622,.008], .123,.121);
    bind(3+i*2);
    detail.link(pad,[x,.473,.01],[x,.18,0],.094,.072);
    detail.oval(ink,x,.45,.056,.119,.138,.106);
    detail.oval(cream,x,.45,.105,.1,.107,.065);
    detail.box(pad,x,.452,.171,.091,.03,.008);
    team.link(cream,[x,.356,.009],[x,.201,.002],.098,.08);
    bind(4+i*2);
    detail.oval(royal,x,.146,.042,.109,.099,.159);
    detail.box(ink,x,.081,.042,.185,.059,.304);
    detail.box(cream,x,.113,.059,.191,.029,.314);
    for (let n=0; n<3; n++) {
      detail.box(mango,x,.211-n*.014,.091+n*.033,.126,.018,.019,-.34);
      detail.link(citrus,[x-.057,.051,-.068+n*.112],[x+.057,.051,-.068+n*.112],.05,.05);
    }
    bind(9+i);
    const a = s*.303;
    detail.link(pad,[s*.265,1.268,0],[s*.391,.975,.01],.098,.083);
    team.oval(cream,a,1.266,.013,.143,.13,.153);
    detail.link(cream,[s*.324,1.188,0],[s*.345,1.148,0],.127,.119);
    detail.link(mango,[s*.34,1.153,0],[s*.35,1.128,0],.118,.115);
    detail.oval(ink,s*.39,.988,.012,.108,.109,.098);
    detail.link(pad,[s*.39,.988,.013],[a,1.103,.318],.088,.068);
    team.link(cream,[s*.37,1.011,.076],[s*.333,1.072,.23],.107,.086);
    detail.link(mango,[s*.341,1.06,.212],[s*.327,1.076,.241],.096,.096);
    detail.oval(ink,a,1.105,.314,.091,.092,.111);
    for (let n=0;n<3;n++) detail.box(pad,a,1.067+n*.032,.413,.09,.023,.022);
    bind(7+i);
  }
  return keepGeometry(mergeGeometries(batches.map(parts=>mergeGeometries(parts)),true));
}

export function setKitColor(group, color) {
  const paint = group.runner.body.material[0];
  paint.color.setHex(color).offsetHSL(0,.1,-.065);
  paint.emissive.copy(paint.color);
}

export function buildRunner(color, mounted) {
  const group = new THREE.Group();
  const bones = [];
  const bone = (parent, x,y,z) => {
    const b = new THREE.Bone();
    b.position.set(x,y,z);
    parent?.add(b);
    bones.push(b);
    return b;
  };
  const hips = bone(null, 0,.82,0);
  const chest = bone(hips,0,.21,0);
  const head = bone(chest,0,.377,0);
  const legs = [-1,1].map(s => {
    const upper = bone(hips,s*.146,0,0);
    return { upper, lower: bone(upper,0,-.37,.013) };
  });
  const arms = [-1,1].map(s => bone(chest,s*.303,.236,.013));
  for (const leg of legs) leg.foot = bone(leg.lower,0,-.305,-.013);
  hips.updateMatrixWorld(true);
  geometry ||= kitGeometry();
  const body = new THREE.SkinnedMesh(geometry, [
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.37, emissiveIntensity:.22 }),
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.49, envMapIntensity:.62 }),
  ]);
  // Detached bones also drive the player's copies in Infinite Bloom.
  body.bindMode = THREE.DetachedBindMode;
  body.bind(new THREE.Skeleton(bones), identities);
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.92,0),1.17);
  body.castShadow = body.receiveShadow = true;
  body.name = 'Arena skater';
  body.position.y = mounted ? .95 + HORSE_HEIGHT_DELTA : 0;
  group.add(body);
  group.runner = { body, hips, chest, head, arms, legs, mounted, phase:0, pace:0, air:0,
    slope: new THREE.Vector3(0,1,0) };
  setKitColor(group, color);
  return group;
}

const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
function grip(gun, arm, lift) {
  if (!gun) return;
  gun.position.set(0,-.048,.407).applyMatrix4(arm.matrixWorld);
  gun.position.y += lift;
  gun.quaternion.setFromRotationMatrix(arm.matrixWorld).multiply(tilt);
}

export function poseRunner(ch, dt, group = ch.mesh, gun = ch._gun, offHand = ch._dualGun) {
  const rig = group?.runner;
  if (!rig || !group.visible || ch.alive === false) return;
  const { body, hips, chest, head, legs, arms, mounted } = rig;
  const vel = ch.snapshotVel || ch.vel;
  inverse.copy(group.quaternion).invert();
  if (vel) local.copy(vel).applyQuaternion(inverse);
  else local.set(0,0,0);
  const speed = Math.hypot(local.x,local.z);
  const moving = Math.min(1,speed/8), blend = 1-Math.exp(-15*dt);
  const airborne = ch.grounded === false || (ch.snapshotVel && Math.abs(local.y)>2.5);
  rig.pace += (moving-rig.pace)*blend;
  rig.air += ((airborne ? 1 : 0)-rig.air)*blend;
  rig.phase += dt * Math.min(speed*1.67,21);
  const stride = Math.sin(rig.phase), pace = rig.pace, air = rig.air;
  const side = local.x / Math.max(1,speed), forward = local.z / Math.max(1,speed);
  const bob = mounted ? .018*pace : .039*stride*stride*pace;
  hips.position.y = (mounted ? .683 : .796) - bob;
  hips.position.x = mounted ? 0 : .039*stride*pace;
  hips.rotation.y = mounted ? 0 : -.185*stride*pace;
  let pitch = ch.pitch || 0;
  if (ch.aim) pitch = Math.asin(THREE.MathUtils.clamp(local.copy(ch.aim).applyQuaternion(inverse).y,-1,1));
  else if (ch.target?.alive) {
    local.subVectors(ch.target.pos,ch.pos).applyQuaternion(inverse);
    pitch = Math.atan2(local.y,Math.hypot(local.x,local.z));
  }
  pitch = THREE.MathUtils.clamp(pitch,-.96,.96);
  chest.rotation.set(.14*pace*forward - pitch*.25, -hips.rotation.y*.79, -.16*side*pace);
  head.rotation.set(-pitch*.59-chest.rotation.x*.63, -.09*stride*pace, -chest.rotation.z*.58);
  const kick = Math.max(0,1-(performance.now()-(ch.lastVisualShot ?? -1000))/135);
  local.copy(rig.slope).applyQuaternion(inverse);
  const rise = -local.z / Math.max(.25,local.y);
  const cross = -local.x / Math.max(.25,local.y);
  for (let i=0;i<2;i++) {
    const { upper, lower, foot } = legs[i];
    const s = i*2-1;
    if (mounted) {
      upper.rotation.set(-.91,0,s*1.02);
      lower.rotation.set(1.33,0,-s*.94);
      foot.rotation.x = -.38;
    } else {
      // Solve the two leg segments to plant one skate and lift the returning foot.
      const lift = Math.max(0,s*Math.cos(rig.phase))*pace*.137;
      const travel = s*stride*pace*(1-air);
      const z = travel*forward*.265 + air*s*.205;
      const x = travel*side*.19 + s*pace*.062;
      const y = .635-bob-lift-air*(.117+s*.052)-rise*z-cross*(x+s*.146);
      const bend = Math.acos(Math.min(1,Math.hypot(y,z,x)/.675));
      upper.rotation.set(-Math.atan2(z,y)-bend,0,Math.atan2(x,y));
      lower.rotation.x = bend*2;
      foot.rotation.x = -upper.rotation.x-lower.rotation.x+lift*2.2+air*.27-Math.atan(rise);
      foot.rotation.z = -upper.rotation.z+Math.atan(cross);
    }
    const holding = i===1 || offHand;
    arms[i].rotation.set(holding ? -pitch*.74-.135*kick*kick-chest.rotation.x*.62 : .49+stride*.52*pace,
      holding ? 0 : .21, holding ? s*.038 : -.1);
  }
  hips.updateMatrixWorld(true);
  grip(gun, arms[1], body.position.y);
  grip(offHand, arms[0], body.position.y);
}

// A single soft contact pass stays readable on unlit floors and low quality.
export function createSkaterPass(scene, world) {
  const plane = new THREE.PlaneGeometry(1.3,1.3,12,12).rotateX(-Math.PI/2);
  const p = plane.attributes.position;
  const colors = new Float32Array(p.count*4);
  for (let i=0;i<p.count;i++) {
    colors.set([1,1,1,Math.max(0,1-(p.getX(i)**2+p.getZ(i)**2)/.42)**2],i*4);
  }
  plane.setAttribute('color',new THREE.BufferAttribute(colors,4));
  const shadow = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({
    vertexColors:true, color:0x0d0b24, opacity:.51, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
  }), 32);
  shadow.name = 'Skate shadows';
  shadow.frustumCulled = false;
  shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadow.count = 0;
  scene.add(shadow);
  const matrix = new THREE.Matrix4(), orient = new THREE.Quaternion();
  const up = new THREE.Vector3(0,1,0), scale = new THREE.Vector3(), position = new THREE.Vector3();
  return (characters,dt) => {
    let n=0;
    for (const ch of characters) {
      const root = ch.mesh, rig = root?.runner;
      if (!rig || !root.visible || !ch.alive) continue;
      const normal = rig.slope.copy(up).applyQuaternion(root.quaternion);
      const {x,y,z} = root.position;
      const grounded = ch.grounded ?? Math.abs(ch.snapshotVel?.y || 0)<.6;
      if (grounded && !world.escher) {
        for (const r of world.ramps) {
          if (!inRampFootprint(r,x,z) || Math.abs(rampSurfaceY(r,x,z)-y)>.11) continue;
          const incline = (r.h1-r.h0)/(r.oriented ? r.length :
            r.axis==='x' ? r.maxX-r.minX : r.maxZ-r.minZ);
          const angle = r.oriented ? r.yaw||0 : r.axis==='x' ? 0 : Math.PI/2;
          normal.set(-Math.cos(angle)*incline,1,-Math.sin(angle)*incline).normalize();
          break;
        }
      }
      poseRunner(ch,dt);
      if (!grounded || n>=shadow.instanceMatrix.count) continue;
      orient.setFromUnitVectors(up,normal);
      position.copy(root.position).addScaledVector(normal,.018);
      scale.setScalar(rig.mounted ? 1.64 : 1);
      shadow.setMatrixAt(n++,matrix.compose(position,orient,scale));
    }
    shadow.count = n;
    shadow.instanceMatrix.needsUpdate = true;
  };
}
