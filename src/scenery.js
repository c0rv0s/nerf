import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Only the shadow camera sees the packed depth geometry. Keep the original
// color pass, including its material ordering, culling and light response.
const shadowLayer = 7;
const poseCount = 48; // WebGL2 guarantees 256 vertex uniform vectors.

function depthSide(m) {
  return m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide :
    m.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide);
}

function solid(mesh) {
  const m = mesh.material;
  return mesh.isMesh && !mesh.isInstancedMesh && !mesh.isSkinnedMesh && !mesh.isBatchedMesh &&
    !mesh.customDepthMaterial && !mesh.morphTargetInfluences && mesh.layers.mask === 1 &&
    !Array.isArray(m) && m.visible && !m.wireframe && !m.alphaTest && !m.alphaToCoverage &&
    !m.displacementMap && !m.clipShadows && mesh.geometry.drawRange.start === 0 &&
    mesh.geometry.drawRange.count === Infinity;
}

// Depth needs positions only. UV seams, face normals and paint often split
// one corner into several vertices. Weld only identical Float32 bit patterns.
function weldDepth(positions, indices, slots) {
  const count = positions.length / 3;
  const bits = new Uint32Array(positions.buffer);
  const mask = 2 ** Math.ceil(Math.log2(count * 2)) - 1;
  const table = new Uint32Array(mask + 1);
  const remap = new Uint32Array(count);
  let used = 0;
  for (let i=0; i<count; i++) {
    const x=bits[3*i], y=bits[3*i+1], z=bits[3*i+2];
    const hash = Math.imul(slots[i]+1, 2654435761) ^ Math.imul(x,73856093) ^ Math.imul(y,19349663) ^ Math.imul(z,83492791);
    let slot = (hash ^ (hash >>> 16)) & mask;
    while (table[slot]) {
      const k = (table[slot]-1)*3;
      if (slots[table[slot]-1]===slots[i] && bits[k]===x && bits[k+1]===y && bits[k+2]===z) break;
      slot = (slot+1) & mask;
    }
    if (!table[slot]) {
      slots[used] = slots[i];
      bits[3*used] = x;
      bits[3*used+1] = y;
      bits[3*used+2] = z;
      table[slot] = ++used;
    }
    remap[i] = table[slot]-1;
  }
  const compact = used < 65535 ? new Uint16Array(indices.length) : indices;
  for (let i=0; i<indices.length; i++) compact[i] = remap[indices[i]];
  return { positions:positions.slice(0,used*3), indices:compact, slots:slots.slice(0,used) };
}

// Match Three's view * model calculation. Transforming positions before
// upload would round them to Float32 a second time at shadow boundaries.
function depthPoses(proxy, watch) {
  const poses = new Float32Array(16 * poseCount);
  const mv = new THREE.Matrix4();
  const material = proxy.customDepthMaterial = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = shader => {
    shader.uniforms.poses = { value: poses };
    shader.vertexShader = `attribute float slot;
      uniform mat4 poses[${poseCount}];
    ` + shader.vertexShader.replace('#include <project_vertex>',
      THREE.ShaderChunk.project_vertex.replace('modelViewMatrix', 'poses[int(slot)]'));
  };
  proxy.onBeforeShadow = (renderer, object, camera, shadowCamera) => {
    for (const { mesh, slot } of watch) {
      mv.multiplyMatrices(shadowCamera.matrixWorldInverse, mesh.matrixWorld).toArray(poses, 16 * slot);
    }
  };
}

// Bark uses world-space waves and normal mapping. Keep the original matrices
// in both passes so glows follow the same points at branch seams.
export function batchBranches(scene, parts, material) {
  const count = parts.length;
  const matrices = new Float32Array(count*16), views = new Float32Array(count*16);
  const normals = new Float32Array(count*9);
  const bounds = new THREE.Box3();
  const group = parts.map(({matrixWorld}) => ({ matrixWorld }));
  const geometry = mergeGeometries(parts.map(({geometry:g,matrixWorld}, i) => {
    matrixWorld.toArray(matrices,i*16);
    g.computeBoundingBox();
    bounds.union(g.boundingBox.clone().applyMatrix4(matrixWorld));
    g.setAttribute('slot', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(i), 1));
    return g;
  }));
  geometry.boundingBox = bounds;
  geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  material.customProgramCacheKey = () => `branch-poses-${count}`;
  material.onBeforeCompile = shader => {
    shader.uniforms.models = { value:matrices };
    shader.uniforms.views = { value:views };
    shader.uniforms.normals = { value:normals };
    shader.vertexShader = shader.vertexShader.replace('void main() {', `
      attribute float slot;
      uniform mat4 views[${count}], models[${count}];
      uniform mat3 normals[${count}];
      void main() {
      #define modelMatrix models[int(slot)]
      #define modelViewMatrix views[int(slot)]
      #define normalMatrix normals[int(slot)]
    `);
  };
  const batch = new THREE.Mesh(geometry, material);
  batch.name = 'Grove bark';
  batch.castShadow = batch.receiveShadow = true;
  const mv = new THREE.Matrix4(), normal = new THREE.Matrix3();
  batch.onBeforeRender = (renderer, scene, camera) => {
    for (let i=0; i<group.length; i++) {
      mv.multiplyMatrices(camera.matrixWorldInverse,group[i].matrixWorld).toArray(views,i*16);
      normal.getNormalMatrix(mv).toArray(normals,i*9);
    }
  };
  depthPoses(batch, group.map((mesh,slot) => ({mesh,slot})));
  scene.add(batch);
}

function joinDepth(scene, meshes, side) {
  let count = 0, size = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    count += g.attributes.position.count;
    size += g.index?.count ?? g.attributes.position.count;
  }
  const positions = new Float32Array(3 * count);
  const indices = new Uint32Array(size);
  const point = new THREE.Vector3();
  const slots = new Uint8Array(count);
  const watch = [];
  let cursor = 0, base = 0;
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    const pos = geometry.attributes.position;
    const slot = watch.length;
    slots.fill(slot, base, base + pos.count);
    for (let v = 0; v < pos.count; v++) {
      point.fromBufferAttribute(pos, v).toArray(positions, (base + v) * 3);
    }
    const start = cursor;
    const n = geometry.index?.count ?? pos.count;
    for (let i = 0; i < n; i++) indices[cursor++] = base + (geometry.index ? geometry.index.getX(i) : i);
    base += pos.count;
    watch.push({mesh, geometry, slot, start, n, pos, index:geometry.index,
      version:pos.version, indexVersion:geometry.index?.version});
    mesh.castShadow = false;
  }
  const compact = weldDepth(positions, indices, slots);
  const depth = new THREE.BufferGeometry();
  depth.setAttribute('position', new THREE.BufferAttribute(compact.positions, 3));
  depth.setAttribute('slot', new THREE.BufferAttribute(compact.slots, 1));
  depth.setIndex(new THREE.BufferAttribute(compact.indices, 1));
  const proxy = new THREE.Mesh(depth, new THREE.MeshBasicMaterial({shadowSide: side}));
  proxy.layers.set(shadowLayer);
  depthPoses(proxy, watch);
  proxy.name = 'Scenery shadows';
  proxy.castShadow = true;
  proxy.frustumCulled = false;
  scene.add(proxy);

  // Return hidden, removed or deformed props to Three before the next draw.
  return () => {
    let changed = false;
    for (let i = watch.length - 1; i >= 0; i--) {
      const {mesh, geometry, pos, index, version, indexVersion} = watch[i];
      let parent = mesh;
      while (parent !== scene && parent?.visible) parent = parent.parent;
      if (parent === scene && mesh.matrixWorld.determinant() > 0 && geometry === mesh.geometry &&
          geometry.attributes.position === pos && geometry.index === index &&
          pos.version === version && index?.version === indexVersion &&
          solid(mesh) && depthSide(mesh.material) === side) continue;
      mesh.castShadow = true;
      watch.splice(i, 1);
      changed = true;
    }
    if (!changed) return;
    let start = 0;
    for (const entry of watch) {
      if (entry.start !== start) {
        depth.index.array.copyWithin(start, entry.start, entry.start + entry.n);
        entry.start = start;
      }
      start += entry.n;
    }
    depth.setDrawRange(0, start);
    depth.index.needsUpdate = true;
    proxy.visible = start > 0;
  };
}

export function batchSceneryShadows(scene, roots) {
  const lights = scene.children.filter(o => o.isLight && o.castShadow);
  if (!lights.length || lights.some(o => !o.isDirectionalLight)) return;
  scene.updateMatrixWorld(true);
  if (!scene.matrixWorld.equals(new THREE.Matrix4())) return;
  const groups = [[], [], []];
  for (const root of roots) root.traverseVisible(mesh => {
    if (mesh.castShadow && solid(mesh) && mesh.matrixWorld.determinant() > 0) {
      groups[depthSide(mesh.material)].push(mesh);
    }
  });
  const updates = [];
  for (const [side, meshes] of groups.entries()) {
    for (let i = 0; i + 6 <= meshes.length; i += poseCount) {
      updates.push(joinDepth(scene, meshes.slice(i, i + poseCount), side));
    }
  }
  if (!updates.length) return;
  for (const light of lights) light.shadow.camera.layers.enable(shadowLayer);
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, scene, camera, target) {
    previous.call(this, renderer, scene, camera, target);
    if (renderer.shadowMap.enabled) for (const update of updates) update();
  };
}
