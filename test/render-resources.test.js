import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { keepModel, releaseModels, localLighting } from '../src/render-resources.js';

test('limited arena lighting tolerates detached groups and selects a visible lamp', () => {
  const scene = new THREE.Scene(), group = new THREE.Group(), camera = new THREE.Camera();
  const one = new THREE.PointLight(0xff0000,30), two = new THREE.PointLight(0x00ff00,10);
  scene.add(group,two);
  group.add(one);
  const update = localLighting(scene,1);
  scene.remove(group);
  update(camera);
  const fill = scene.getObjectByName('Local illumination');
  assert.equal(fill.intensity, 10);
  assert.equal(fill.color.getHex(),0x00ff00);
  assert.equal(two.layers.mask,0);
  two.removeFromParent();
  update(camera);
  assert.ok(fill.intensity <= 10);
});

test('arena teardown frees shared references once, retaining weapon templates', () => {
  const prefab = keepModel(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()));
  const tex = new THREE.Texture(), mesh = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({map:tex}));
  const disposed = [];
  for (const asset of [prefab.geometry,prefab.material,mesh.geometry,mesh.material,tex]) {
    asset.addEventListener('dispose', () => disposed.push(asset.uuid));
  }
  releaseModels(mesh,mesh.clone(),prefab.clone(),null);
  assert.deepEqual(disposed.sort(), [mesh.geometry.uuid,mesh.material.uuid,tex.uuid].sort());
});
