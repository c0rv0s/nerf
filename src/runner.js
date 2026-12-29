import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSkaterRig, poseSkater, WHEEL_CENTERS, WHEEL_RADIUS } from './skating.js';
import { createGrindPass } from './grind-visual.js';
import { Parts } from './toy-parts.js';
import { keepResource } from './render-resources.js';
import { WEAPONS, applyBlasterSkin, blasterSkin, buildBlaster, buildGrappleLauncher, updateWeaponWarmupVisual } from './weapons.js';
import { updateGrappleVisual } from './grapple.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';
import { inRampFootprint, rampSurfaceY } from './engine.js';

const ink = 0x10122b, pad = 0x303450, cream = 0xfffaf1, mango = 0xffb50b;
const citrus = 0xff4c11, aqua = 0x22fcfc, royal = 0x283eb4;
const identities = new THREE.Matrix4();
const local = new THREE.Vector3(), inverse = new THREE.Quaternion();
let geometry, bandGeometry;

// One kit draw and one trim draw, including the rolling wheels.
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
    // High-cuff inline boot, exposed frame and three urethane wheels.
    detail.oval(royal,x,.175,.05,.108,.092,.177);
    detail.box(ink,x,.149,-.039,.192,.121,.153);
    detail.box(cream,x,.133,.049,.192,.038,.349);
    detail.box(mango,x,.181,-.114,.15,.03,.012);
    detail.box(ink,x,.104,.045,.064,.033,.313);
    for (let n=0;n<3;n++) detail.box(mango,x,.237-n*.016,.104+n*.033,.138,.019,.022,-.34);
    bind(9+i);
    const r = WHEEL_RADIUS;
    for (const [n,z] of WHEEL_CENTERS.entries()) {
      detail.link(citrus,[x-.036,r,z],[x+.036,r,z],r,r,12);
      detail.link(ink,[x-.04,r,z],[x+.04,r,z],.032,.032,10);
      detail.link(mango,[x-.044,r,z],[x+.044,r,z],.014,.014);
      detail.box(mango,x,r+.041,z,.074,.015,.016);
      bind(11+i*3+n);
    }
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
  return keepResource(mergeGeometries(batches.map(parts=>mergeGeometries(parts)),true));
}

export function setKitColor(group, color) {
  const paint = group.runner.body.material[0];
  paint.color.setHex(color).offsetHSL(0,.1,-.065);
  paint.emissive.copy(paint.color);
}

export function buildRunner(color, mounted) {
  const group = new THREE.Group();
  const rig = createSkaterRig(mounted);
  geometry ||= kitGeometry();
  const body = new THREE.SkinnedMesh(geometry, [
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.37, emissiveIntensity:.22 }),
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.49, envMapIntensity:.62 }),
  ]);
  // Detached bones also drive the player's copies in Infinite Bloom.
  body.bindMode = THREE.DetachedBindMode;
  body.bind(new THREE.Skeleton(rig.bones), identities);
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.92,0),1.17);
  body.castShadow = body.receiveShadow = true;
  body.name = 'Arena skater';
  body.position.y = mounted ? .95 + HORSE_HEIGHT_DELTA : 0;
  group.add(body);
  rig.body = body;
  group.runner = rig;
  setKitColor(group, color);
  return group;
}

// Run after pickups and snapshots so every observer sees the same loadout.
function equipRunner(ch) {
  const id = Object.hasOwn(WEAPONS, ch.weapon) ? ch.weapon : 'blaster';
  if (ch._gunId !== id) {
    ch._gun?.removeFromParent();
    ch._gunId = id;
    ch._gun = buildBlaster(id);
    ch._gun.scale.setScalar(.55);
    ch.mesh.add(ch._gun);
  }
  const dual = id === 'blaster' && !!ch.dualBlaster && !ch.grapple;
  if (dual !== !!ch._dualGun) {
    ch._dualGun?.removeFromParent();
    ch._dualGun = dual ? buildBlaster('blaster') : null;
    if (dual) {
      ch._dualGun.scale.setScalar(.55);
      ch.mesh.add(ch._dualGun);
    }
  }
  if (!!ch.grapple !== !!ch._grappleGun) {
    ch._grappleGun?.removeFromParent();
    ch._grappleGun = ch.grapple ? buildGrappleLauncher() : null;
    ch._grappleMuzzle = ch._grappleGun?.getObjectByName('canopy-grapple-muzzle');
    if (ch.grapple) {
      ch._grappleGun.scale.set(-.44,.44,.44);
      ch.mesh.add(ch._grappleGun);
    }
  }
  const finish = ch.powerup?.kind ?? null;
  applyBlasterSkin(ch._gun, finish);
  if (ch._dualGun) applyBlasterSkin(ch._dualGun, finish);
  if (ch._gun._chargeOrb) {
    const progress = ch.warmupProgress ?? (ch.warmupWeapon === id ? 1 - ch.warmupT / WEAPONS[id].warmup : -1);
    updateWeaponWarmupVisual(ch._gun, progress, performance.now() * .001);
  }
}

// Wrap the helmet so a power-up also reads from behind the shooter.
function fitHelmetBand(group, rig, kind) {
  if (!kind) {
    if (rig.band) rig.band.visible = false;
    return;
  }
  if (!bandGeometry) {
    const parts = new Parts();
    for (const [start, span, color] of [[.81,.06,ink],[.87,.39,cream],[1.26,.06,ink]]) {
      const ring = new THREE.SphereGeometry(1,24,2,0,Math.PI*2,start,span);
      parts.paint(ring.scale(.242,.222,.252),color,0,.237,-.006);
    }
    bandGeometry = keepResource(parts.geometry());
  }
  const material = blasterSkin(kind);
  if (!rig.band) {
    rig.band = new THREE.Mesh(bandGeometry, material);
    group.add(rig.band);
  }
  rig.band.visible = true;
  rig.band.material = material;
  rig.band.position.setFromMatrixPosition(rig.head.matrixWorld);
  rig.band.position.y += rig.body.position.y;
  rig.band.quaternion.setFromRotationMatrix(rig.head.matrixWorld);
}

const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI);
function grip(gun, arm, lift) {
  if (!gun) return;
  gun.position.set(0,-.048,.407).applyMatrix4(arm.matrixWorld);
  gun.position.y += lift;
  gun.quaternion.setFromRotationMatrix(arm.matrixWorld).multiply(tilt);
}

export function poseRunner(ch, dt, group = ch.mesh, gun = ch._gun, offHand = ch._dualGun || ch._grappleGun) {
  const rig = group?.runner;
  if (!rig || !group.visible || ch.alive === false) return;
  const { body, arms } = rig;
  inverse.copy(group.quaternion).invert();
  let pitch = ch.pitch || 0;
  if (ch.aim) pitch = Math.asin(THREE.MathUtils.clamp(local.copy(ch.aim).applyQuaternion(inverse).y,-1,1));
  else if (ch.target?.alive) {
    local.subVectors(ch.target.pos,ch.pos).applyQuaternion(inverse);
    pitch = Math.atan2(local.y,Math.hypot(local.x,local.z));
  }
  pitch = THREE.MathUtils.clamp(pitch,-.96,.96);
  const kick = Math.max(0,1-(performance.now()-(ch.lastVisualShot ?? -1000))/135);
  // The runner faces local +Z. Its right hand is at -X.
  const main = ch.grapple ? 1 : 0;
  poseSkater(rig, dt, group.quaternion, ch.snapshotVel || ch.vel, ch.grounded, pitch,
    main, !!offHand, kick, !!(ch.grind || ch.grinding));
  fitHelmetBand(group, rig, ch.powerup?.kind);
  grip(gun, arms[main], body.position.y);
  grip(offHand, arms[1-main], body.position.y);
}

// A single soft contact pass stays readable on unlit floors and low quality.
export function createSkaterPass(scene, world) {
  const grindPass = createGrindPass(scene,world);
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
    grindPass?.(characters);
    let n=0;
    for (const ch of characters) {
      const root = ch.mesh, rig = root?.runner;
      if (!rig || !root.visible || !ch.alive) continue;
      const normal = rig.slope.copy(up).applyQuaternion(root.quaternion);
      const {x,y,z} = root.position;
      const grounded = ch.grounded ?? Math.abs(ch.snapshotVel?.y || 0)<.6;
      if (ch.grind || ch.grinding) {
        const v = ch.snapshotVel || ch.vel;
        if (v.x || v.z) normal.set(-v.x*v.y,v.x*v.x+v.z*v.z,-v.z*v.y).normalize();
      } else if (grounded && !world.escher) {
        for (const r of world.ramps) {
          if (!inRampFootprint(r,x,z) || Math.abs(rampSurfaceY(r,x,z)-y)>.11) continue;
          const incline = (r.h1-r.h0)/(r.oriented ? r.length :
            r.axis==='x' ? r.maxX-r.minX : r.maxZ-r.minZ);
          const angle = r.oriented ? r.yaw||0 : r.axis==='x' ? 0 : Math.PI/2;
          normal.set(-Math.cos(angle)*incline,1,-Math.sin(angle)*incline).normalize();
          break;
        }
      }
      equipRunner(ch);
      poseRunner(ch,dt);
      if (ch.grappleAttached && ch._grappleMuzzle) {
        updateGrappleVisual(ch.grappleVisual, ch._grappleMuzzle.getWorldPosition(position), ch.grappleAnchor);
      }
      if (!grounded || ch.grind || ch.grinding || n>=shadow.instanceMatrix.count) continue;
      orient.setFromUnitVectors(up,normal);
      position.copy(root.position).addScaledVector(normal,.018);
      scale.setScalar(rig.mounted ? 1.64 : 1);
      shadow.setMatrixAt(n++,matrix.compose(position,orient,scale));
    }
    shadow.count = n;
    shadow.instanceMatrix.needsUpdate = true;
  };
}
