import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { sphereHitsTriangleMesh } from '../src/engine.js';
import { rayTriangleCandidates } from '../src/triangle-ray-grid.js';

function gridFor(geometry, size = 1) {
  const points = geometry.attributes.position;
  const triangles = [], triangleCells = new Map();
  const bounds = new THREE.Box3();
  const point = i => new THREE.Vector3().fromBufferAttribute(points, i);
  for (let i = 0; i < points.count; i += 3) {
    const triangle = new THREE.Triangle(point(i), point(i + 1), point(i + 2));
    const box = new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]);
    const entry = { triangle, box, normal: triangle.getNormal(new THREE.Vector3()) };
    triangles.push(entry);
    bounds.union(box);
    for (let x = Math.floor(box.min.x / size); x <= box.max.x / size; x++) {
      for (let z = Math.floor(box.min.z / size); z <= box.max.z / size; z++) {
        const key = x + ',' + z;
        if (!triangleCells.has(key)) triangleCells.set(key, []);
        triangleCells.get(key).push(entry);
      }
    }
  }
  return { triangles, triangleCells, triangleCellSize: size, min: bounds.min, max: bounds.max };
}

test('a face on the last grid line keeps the original Canopy sightline', () => {
  // Match the fallen log's end at x = -20 and the oblique ray from a bot's sight check.
  const box = new THREE.BoxGeometry(14,4,3.7,3,3,3).translate(-27,1.45,-24);
  const mesh = gridFor(box.toNonIndexed(), 2);
  const origin = new THREE.Vector3(-25.242430165110868,1.55,-25.574009355375395);
  const dir = new THREE.Vector3(.917,.281,.284).normalize();
  const faces = rayTriangleCandidates(mesh, origin, dir);
  const original = { ...mesh, triangles:faces, triangleCells:null };
  assert.equal(sphereHitsTriangleMesh(origin,.05,mesh), sphereHitsTriangleMesh(origin,.05,original));
});

test('indexed inside tests agree with all faces near and inside a closed mesh', () => {
  const mesh = gridFor(new THREE.IcosahedronGeometry(5, 5));
  const full = { ...mesh, triangleCells: null };
  for (let i = 0; i < 1200; i++) {
    const position = new THREE.Vector3().setFromSphericalCoords(
      [2.5, 4.7, 4.99, 5, 5.15, 5.6][i % 6], i * 1.349, i * 2.921);
    const radius = i % 3 === 0 ? .04 : .3;
    assert.equal(sphereHitsTriangleMesh(position, radius, mesh),
      sphereHitsTriangleMesh(position, radius, full), 'sample ' + i);
  }
});

test('oblique rays preserve every crossing of an open seabed and skip distant faces', () => {
  const floor = new THREE.PlaneGeometry(40, 40, 42, 42).rotateX(-Math.PI / 2);
  const points = floor.attributes.position;
  for (let i = 0; i < points.count; i++) {
    points.setY(i, 2 * Math.sin(points.getX(i)) + Math.cos(points.getZ(i)));
  }
  const mesh = gridFor(floor.toNonIndexed());
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  ray.direction.set(.917, .281, .284).normalize();
  let count = 0;
  for (let i = 0; i < 256; i++) {
    ray.origin.set(i % 32 - 16, i % 8 - 4, Math.sin(i) * 17);
    const candidates = rayTriangleCandidates(mesh, ray.origin, ray.direction);
    count += candidates.length;
    for (const entry of mesh.triangles) {
      const { a, b, c } = entry.triangle;
      if (ray.intersectTriangle(a, b, c, false, hit)) assert.ok(candidates.includes(entry));
    }
  }
  assert.ok(count < 256 * mesh.triangles.length / 10);
});
