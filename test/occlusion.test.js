import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOcclusion, cullInteriors } from '../src/occlusion.js';

const box = (x,y,z,w,h,d) => new THREE.Box3().setFromCenterAndSize(
  new THREE.Vector3(x,y,z),new THREE.Vector3(w,h,d));
const cameraAt = (x,y,z) => {
  const camera = new THREE.PerspectiveCamera(80,1,.1,400);
  camera.position.set(x,y,z);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  return camera;
};

test('a sight line through a doorway, around a wall or through a clipped wall stays visible', () => {
  const camera = cameraAt(0,0,10);
  const left = box(-2.5,0,0,4,6,.25);
  const right = box(2.5,0,0,4,6,.25);
  const cull = createOcclusion([left,right]);
  cull.update(camera);
  assert.ok(cull.hidden(box(-4,0,-10,1,1,1)));
  assert.ok(cull.hidden(box(4,0,-10,1,1,1)));
  assert.ok(!cull.hidden(box(0,0,-10,6,1,.2),4));
  assert.ok(!cull.hidden(box(4,0,2,1,1,1)));
  assert.ok(!cull.hidden(box(8.9,0,-10,1,1,1)));
  cull.update(cameraAt(0,0,-10));
  assert.ok(cull.hidden(box(-4,0,10,1,1,1)));
  cull.update(cameraAt(0,0,.15));
  assert.ok(!cull.hidden(box(4,0,-10,1,1,1)));
});

test('only skip a rigid object when all eight corners lie behind the wall', () => {
  const wall = box(0,0,0,6,7,.6);
  const cull = createOcclusion([wall]);
  let checked = 0;
  for (const sign of [-1,1]) {
    const camera = cameraAt(4,2,sign*9);
    cull.update(camera);
    for (let i=0;i<256;i++) {
      const center = new THREE.Vector3(i%13-6,i%9-4,-sign*(i%10+5));
      const object = box(...center.toArray(),1.2,1.5,1.2);
      if (!cull.hidden(object)) continue;
      checked++;
      for (const x of [object.min.x,object.max.x]) for (const y of [object.min.y,object.max.y]) {
        for (const z of [object.min.z,object.max.z]) {
          const end = new THREE.Vector3(x,y,z);
          const ray = new THREE.Ray(camera.position,end.clone().sub(camera.position).normalize());
          const hit = ray.intersectBox(wall,new THREE.Vector3());
          assert.ok(hit && hit.distanceTo(ray.origin) < end.distanceTo(ray.origin));
        }
      }
    }
  }
  assert.ok(checked>80);
});

test('depth-biased paint survives occlusion and drawing restores camera layers', () => {
  const scene = new THREE.Scene(), camera = cameraAt(0,0,10);
  const wall = box(0,0,0,6,6,.3);
  wall.occludes = true;
  const prop = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  const trim = new THREE.Mesh(prop.geometry,new THREE.MeshBasicMaterial({polygonOffset:true}));
  prop.position.z = trim.position.z = -3;
  scene.add(prop,trim);
  cullInteriors(scene,{_visualBoxes:[wall]},[prop,trim]);
  scene.updateMatrixWorld();
  scene.onBeforeRender({xr:{isPresenting:false}},scene,camera);
  assert.equal(prop.layers.mask,0);
  assert.equal(trim.layers.mask,1);
  scene.onAfterRender();
  assert.equal(prop.layers.mask,1);
  prop.position.z = 3;
  scene.updateMatrixWorld();
  scene.onBeforeRender({xr:{isPresenting:false}},scene,camera);
  assert.equal(prop.layers.mask,1);
});
