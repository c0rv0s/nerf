import { BOT_NAMES } from './map-rules.js';
import { buildRobot } from './mascots.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSkaterRig } from './skating.js';
import { Parts } from './toy-parts.js';
import { keepResource } from './render-resources.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';

const identities = new THREE.Matrix4();
const kits = new Map();

// Reverse larger panels for a narrow ink silhouette in the existing trim draw.
function inkEdges(parts) {
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  for (const shape of parts.shapes.slice()) {
    shape.computeBoundingBox();
    shape.boundingBox.getSize(size);
    if (Math.max(size.x,size.y,size.z) < .125) continue;
    shape.boundingBox.getCenter(center);
    const g = shape.clone();
    const idx = g.index.array;
    for(let i=0;i<idx.length;i+=3) {
      const a=idx[i];
      idx[i]=idx[i+1];
      idx[i+1]=a;
    }
    const scale = n => 1 + .014 / Math.max(.09,n);
    g.translate(-center.x,-center.y,-center.z).scale(scale(size.x),scale(size.y),scale(size.z));
    g.translate(center.x,center.y,center.z);
    g.attributes.color.array.fill(.002);
    parts.shapes.push(g);
  }
}

// Batch the outfit with the robot, keeping two draws per character.
function kitGeometry(name, rig) {
  const team = new Parts(), detail = new Parts();
  const batches = [[], []];
  function bind(index) {
    for (const [i, parts] of [team, detail].entries()) {
      if (!parts.shapes.length) continue;
      if (parts === detail) inkEdges(parts);
      batches[i].push(parts.rigid(index));
    }
  }
  buildRobot(name,detail,team,bind,rig);
  return keepResource(mergeGeometries(batches.map(parts=>mergeGeometries(parts)),true));
}

export function setKitColor(group, color) {
  const paint = group.runner.body.material[0];
  paint.color.set(color).offsetHSL(0,.1,-.065);
  paint.emissive.copy(paint.color);
}

function kit(name, rig) {
  const design = BOT_NAMES.includes(name) ? name : BOT_NAMES[0];
  const outfit = rig.mounted ? 'rider' : rig.legsOnly ? 'legs' : rig.skis ? 'skis' : 'skates';
  const key = design + '/' + outfit;
  if (!kits.has(key)) kits.set(key, kitGeometry(design,rig));
  return kits.get(key);
}

export function setRunnerDesign(group, name) {
  const rig = group.runner;
  rig.body.geometry = kit(name,rig);
  rig.body.name = name;
  const heavy = ['Tornado','Quake','Meteor','Turbo'].includes(name);
  rig.drop = name === 'Nova' ? 0 : heavy ? 1.68 : name === 'Zapper' ? 1 : 1.4;
  rig.spread = heavy ? .17 : name === 'Phantom' ? .018 : .085;
  rig.crouch = heavy ? .084 : ['Whiplash','Comet'].includes(name) ? .11 : 0;
  rig.tilt = ['Cyclone','Zapper','Riptide','Nova','Ember'].includes(name) ? .12 : 0;
}

export function buildRunner(color, mounted, name, { skis=false, legsOnly=false }={}) {
  const group = new THREE.Group();
  const rig = createSkaterRig(mounted,skis);
  rig.legsOnly = legsOnly;
  const body = new THREE.SkinnedMesh(kit(name,rig), [
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.37, emissiveIntensity:.22 }),
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.49, envMapIntensity:.62 }),
  ]);
  // Detached bones also drive the player's copies in Infinite Bloom.
  body.bindMode = THREE.DetachedBindMode;
  body.bind(new THREE.Skeleton(rig.bones), identities);
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.92,0),skis ? 1.9 : 1.58);
  body.castShadow = !legsOnly;
  body.receiveShadow = true;
  body.position.y = mounted ? .95 + HORSE_HEIGHT_DELTA : 0;
  group.add(body);
  rig.body = body;
  group.runner = rig;
  setRunnerDesign(group, name || BOT_NAMES[0]);
  setKitColor(group, color);
  return group;
}
