import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexedShape, Parts } from '../src/toy-parts.js';

test('mixed indexed and flat geometry preserves every triangle and texture coordinate', () => {
  const pieces = [new THREE.BoxGeometry(1,2,3), new THREE.IcosahedronGeometry(1,1)];
  const expanded = mergeGeometries(pieces.map(g=>g.index ? g.toNonIndexed() : g),false);
  const packed = mergeGeometries(pieces.map(indexedShape),false);
  const flat = packed.toNonIndexed();
  assert.ok(packed.attributes.position.count < expanded.attributes.position.count);
  for (const key of ['position','normal','uv']) {
    assert.deepEqual(flat.attributes[key].array,expanded.attributes[key].array);
  }
});

test('painted rigid parts keep their original vertices and a single unit joint weight', () => {
  const mold = new THREE.SphereGeometry(.6,10,8);
  const original = mold.clone();
  const parts = new Parts();
  parts.paint(mold, 0xff0022, 2,3,4);
  const g = parts.rigid(12);
  assert.deepEqual(mold.attributes.position.array, original.attributes.position.array);
  assert.deepEqual(g.index.array, original.index.array);
  const { skinIndex, skinWeight, position, color } = g.attributes;
  assert.deepEqual(position.array, original.translate(2,3,4).attributes.position.array);
  assert.equal(position.count,color.count);
  assert.equal(position.count,skinIndex.count);
  assert.equal(position.count,skinWeight.count);
  for (let i=0; i<position.count; i++) {
    assert.equal(skinIndex.getX(i),12);
    assert.equal(skinWeight.getX(i),1);
    assert.equal(skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i),0);
  }
});
