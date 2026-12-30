import { buildRunner, setKitColor, setRunnerDesign } from './skater-model.js';
import { snowHeight } from './powder-slope.js';
import * as THREE from 'three';
import { poseSkater } from './skating.js';
import { createGrindPass } from './grind-visual.js';
import { Parts } from './toy-parts.js';
import { keepResource } from './render-resources.js';
import { WEAPONS, applyBlasterSkin, blasterSkin, buildBlaster, buildGrappleLauncher, updateWeaponWarmupVisual } from './weapons.js';
import { updateGrappleVisual } from './grapple.js';
import { inRampFootprint, rampSurfaceY } from './engine.js';

export { buildRunner, setKitColor, setRunnerDesign };

const ink = 0x10122b, cream = 0xfffaf1;
const local = new THREE.Vector3(), inverse = new THREE.Quaternion();
let bandGeometry;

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
    gun ? main : -1, !!offHand, kick, !!(ch.grind || ch.grinding));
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
  let skiLegs, skiColor;
  return (characters,dt) => {
    grindPass?.(characters);
    let n=0;
    for (const ch of characters) {
      let root = ch.mesh;
      if (ch.isPlayer && world.skis) {
        if (!skiLegs) {
          skiColor = ch.color;
          skiLegs = buildRunner(skiColor,false,ch.design,{ skis:true,legsOnly:true });
          skiLegs.name = 'First-person skis';
          scene.add(skiLegs);
        }
        skiLegs.visible = ch.alive && !scene.userData.end;
        if (skiLegs.runner.body.name !== ch.design) setRunnerDesign(skiLegs,ch.design);
        if (skiColor !== ch.color) {
          skiColor = ch.color;
          setKitColor(skiLegs, skiColor);
        }
        skiLegs.position.copy(ch.pos);
        skiLegs.rotation.y = ch.yaw + Math.PI;
        root = skiLegs;
      }
      const rig = root?.runner;
      if (!rig || !root.visible || !ch.alive) continue;
      const normal = rig.slope.copy(up).applyQuaternion(root.quaternion);
      const {x,y,z} = root.position;
      const grounded = ch.grounded ?? Math.abs(ch.snapshotVel?.y || 0)<.6;
      if (ch.grind || ch.grinding) {
        const v = ch.snapshotVel || ch.vel;
        if (v.x || v.z) normal.set(-v.x*v.y,v.x*v.x+v.z*v.z,-v.z*v.y).normalize();
      } else if (grounded && !world.escher) {
        if (rig.skis && Math.abs(snowHeight(x,z)-y)<.16) {
          normal.set(snowHeight(x-.5,z)-snowHeight(x+.5,z),1,snowHeight(x,z-.5)-snowHeight(x,z+.5)).normalize();
        }
        for (const r of world.ramps) {
          if (!inRampFootprint(r,x,z) || Math.abs(rampSurfaceY(r,x,z)-y)>.11) continue;
          const incline = (r.h1-r.h0)/(r.oriented ? r.length :
            r.axis==='x' ? r.maxX-r.minX : r.maxZ-r.minZ);
          const angle = r.oriented ? r.yaw||0 : r.axis==='x' ? 0 : Math.PI/2;
          normal.set(-Math.cos(angle)*incline,1,-Math.sin(angle)*incline).normalize();
          break;
        }
      }
      if (rig.legsOnly) {
        poseSkater(rig,dt,root.quaternion,ch.vel,grounded,0,-1,false,0,!!ch.grind);
      } else {
        equipRunner(ch);
        poseRunner(ch,dt);
      }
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
