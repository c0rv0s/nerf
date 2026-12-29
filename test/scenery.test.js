import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { batchBranches, batchSceneryShadows } from '../src/scenery.js';

function court() {
  const scene = new THREE.Scene(), group = new THREE.Group();
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  scene.add(light, group);
  group.position.set(2,1,3);
  for (let i=0; i<9; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
    mesh.castShadow = true;
    mesh.position.x = i*2;
    group.add(mesh);
  }
  const before = () => {
    scene.updateMatrixWorld();
    scene.onBeforeRender({shadowMap:{enabled:true}},scene,new THREE.PerspectiveCamera(),null);
  };
  return {scene,group,light,before};
}

test('depth-only batches keep front faces, world transforms and camera masks intact', () => {
  const {scene,group,light,before} = court();
  group.children[6].material.alphaTest = .2;
  group.children[7].customDepthMaterial = new THREE.MeshDepthMaterial();
  group.children[8].scale.x = -1;
  batchSceneryShadows(scene,[group]);
  before();
  const batch = scene.getObjectByName('Scenery shadows');
  assert.ok(batch.layers.test(light.shadow.camera.layers));
  assert.equal(batch.layers.test(new THREE.PerspectiveCamera().layers),false);
  assert.equal(batch.material.shadowSide,THREE.BackSide);
  assert.equal(batch.geometry.index.count,36*6);
  assert.equal(batch.geometry.attributes.position.count,8*6);
  assert.equal(group.children.filter(o=>o.castShadow).length,3);
  const shader = { uniforms:{}, vertexShader:'#include <project_vertex>' };
  batch.customDepthMaterial.onBeforeCompile(shader);
  const eye = light.shadow.camera;
  eye.position.set(12.1,42,8.81);
  eye.lookAt(2,4,6);
  eye.updateMatrixWorld();
  const poses = shader.uniforms.poses.value;
  for (let frame = 0; frame < 2; frame++) {
    group.rotation.z += .37;
    group.children[2].position.z += .49;
    before();
    batch.onBeforeShadow(null,batch,null,eye);
    for (let i=0; i<6; i++) {
      const mesh = group.children[i];
      assert.equal(mesh.castShadow,false);
      const matrix = new THREE.Matrix4().multiplyMatrices(eye.matrixWorldInverse,mesh.matrixWorld);
      assert.deepEqual(poses.slice(i*16,i*16+16),new Float32Array(matrix.elements));
      assert.equal(batch.geometry.attributes.slot.getX(i*8),i);
      const p = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,0);
      assert.deepEqual(new THREE.Vector3().fromBufferAttribute(batch.geometry.attributes.position,i*8),p);
    }
  }
});

test('a mirrored, hidden, replaced or deformed prop returns to live shadows before drawing', () => {
  const {scene,group,before} = court();
  batchSceneryShadows(scene,[group]);
  const [a,b,c,d,e,f] = group.children;
  a.scale.z = -1;
  b.visible = false;
  c.geometry = new THREE.SphereGeometry();
  d.geometry.attributes.position.needsUpdate = true;
  e.material.side = THREE.DoubleSide;
  group.remove(f);
  before();
  const index = scene.getObjectByName('Scenery shadows').geometry.index;
  for (const mesh of [a,b,c,d,e,f]) assert.ok(mesh.castShadow);
  const batch = scene.getObjectByName('Scenery shadows');
  assert.equal(batch.geometry.drawRange.count,3*36);
  assert.ok(index.array.slice(0,3*36).every(i=>i>=6*8));
  b.visible = true;
  before();
  assert.ok(b.castShadow);
  group.visible = false;
  before();
  assert.equal(batch.visible,false);
  assert.equal(batch.geometry.drawRange.count,0);
});

test('swapped vertex and index buffers stop casting their original shadows', () => {
  const {scene,group,before} = court();
  batchSceneryShadows(scene,[group]);
  const [a,b] = group.children;
  a.geometry.setAttribute('position',a.geometry.attributes.position.clone());
  b.geometry.setIndex(b.geometry.index.clone());
  before();
  assert.ok(a.castShadow && b.castShadow);
  assert.equal(scene.getObjectByName('Scenery shadows').geometry.drawRange.count,7*36);
});

test('large shadow batches preserve per-mesh slots across compaction', () => {
  const {scene,group,before} = court();
  for (let i=9; i<59; i++) {
    const mesh = group.children[0].clone();
    mesh.position.z = 1.123*i;
    group.add(mesh);
  }
  batchSceneryShadows(scene,[group]);
  const batches = scene.children.filter(o => o.name === 'Scenery shadows');
  assert.equal(batches.length,2);
  group.children[2].visible = false;
  group.children[49].visible = false;
  before();
  const eye = new THREE.OrthographicCamera();
  const active = [];
  for (const batch of batches) {
    const shader = {uniforms:{},vertexShader:'#include <project_vertex>'};
    batch.customDepthMaterial.onBeforeCompile(shader);
    batch.onBeforeShadow(null,batch,null,eye);
    const {index, attributes, drawRange} = batch.geometry;
    for (let i=0; i<drawRange.count; i+=36) {
      const slot = attributes.slot.getX(index.getX(i));
      active.push(shader.uniforms.poses.value[16*slot+14]);
    }
  }
  assert.deepEqual(active,group.children.filter(m=>m.visible).map(m=>Math.fround(3+m.position.z)));
});

test('branch shading and shadows use the same unrounded transforms as separate draws', () => {
  const scene = new THREE.Scene();
  const parts = Array.from({length:8},(_,i)=>({
    geometry:new THREE.CylinderGeometry(.3,.4,7.7,8,2),
    matrixWorld:new THREE.Matrix4().makeRotationZ(i*.151).setPosition(29.83+i,10.1,-9.2),
  }));
  batchBranches(scene,parts,new THREE.MeshStandardMaterial());
  const [mesh] = scene.children;
  assert.equal(mesh.geometry.index.count,8*parts[0].geometry.index.count);
  const eye = new THREE.PerspectiveCamera();
  const color = { uniforms:{}, vertexShader:THREE.ShaderLib.standard.vertexShader };
  const depth = { uniforms:{}, vertexShader:THREE.ShaderLib.depth.vertexShader };
  mesh.material.onBeforeCompile(color);
  mesh.customDepthMaterial.onBeforeCompile(depth);
  for (const x of [1.149, 10.87]) {
    eye.position.set(x,15.2,20);
    eye.lookAt(30,9,-10);
    eye.updateMatrixWorld();
    mesh.onBeforeRender(null,scene,eye);
    mesh.onBeforeShadow(null,mesh,null,eye);
    for (const [i,{geometry,matrixWorld}] of parts.entries()) {
      const m = new THREE.Matrix4().multiplyMatrices(eye.matrixWorldInverse,matrixWorld);
      const n = new THREE.Matrix3().getNormalMatrix(m);
      assert.deepEqual(color.uniforms.models.value.slice(i*16,i*16+16),new Float32Array(matrixWorld.elements));
      assert.deepEqual(color.uniforms.views.value.slice(i*16,i*16+16),new Float32Array(m.elements));
      assert.deepEqual(color.uniforms.normals.value.slice(i*9,i*9+9),new Float32Array(n.elements));
      assert.deepEqual(depth.uniforms.poses.value.slice(i*16,i*16+16),new Float32Array(m.elements));
      const p = new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,0).applyMatrix4(matrixWorld);
      assert.ok(mesh.geometry.boundingBox.containsPoint(p));
    }
  }
});
