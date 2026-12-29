import * as THREE from 'three';

const axes = [['x','y','z'], ['y','z','x'], ['z','x','y']];

// Project the bounds onto one opaque face. The whole box must lie inside
// the face's silhouette and beyond its depth, with room for depth bias.
function behind(active, axis, minA, maxA, minB, maxB, minC, maxC) {
  const forward = minA > 0;
  const near = forward ? minA : -maxA;
  const faces = active[axis*2 + (forward ? 0 : 1)];
  if (near <= 0 || !faces.length) return false;
  const far = forward ? maxA : -minA;
  // Project the box once, then compare against each wall facing this side.
  const b0 = minB / (minB > 0 ? far : near), b1 = maxB / (maxB > 0 ? near : far);
  const c0 = minC / (minC > 0 ? far : near), c1 = maxC / (maxC > 0 ? near : far);
  for (const f of faces) {
    if (near > f.depth && b0 > f.b0 && b1 < f.b1 && c0 > f.c0 && c1 < f.c1) return true;
  }
  return false;
}

function blockerFaces(boxes) {
  const faces = [];
  for (const {min,max} of boxes) {
    for (const [axis,[a,b,c]] of axes.entries()) {
      const area = (max[b]-min[b])*(max[c]-min[c]);
      if (area < 12 || max[b]-min[b] < .5 || max[c]-min[c] < .5) continue;
      const front = new THREE.Box3().set(min,max);
      const back = front.clone();
      front.max[a] = min[a];
      back.min[a] = max[a];
      faces.push({front,back,min,max,axis,a,b,c,area,depth:0,b0:0,b1:0,c0:0,c1:0});
    }
  }
  return faces.sort((a,b)=>b.area-a.area);
}

export function createOcclusion(boxes) {
  const faces = blockerFaces(boxes);
  const origin = new THREE.Vector3();
  const view = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const active = [[],[],[],[],[],[]];
  const corner = new THREE.Vector3();
  function update(camera) {
    origin.setFromMatrixPosition(camera.matrixWorld);
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    for (const list of active) list.length = 0;
    const near = frustum.planes[5];
    for (const face of faces) {
      const {min,max,a,b,c} = face;
      const s = min[a] > origin[a] ? 1 : -1;
      const surface = s>0 ? min[a] : max[a];
      const depth = (surface-origin[a])*s;
      if (depth < .1) continue;
      const plane = s>0 ? face.front : face.back;
      if (!frustum.intersectsBox(plane)) continue;
      corner.set(near.normal.x>0 ? plane.min.x : plane.max.x,
        near.normal.y>0 ? plane.min.y : plane.max.y,
        near.normal.z>0 ? plane.min.z : plane.max.z);
      if (near.distanceToPoint(corner) < .02) continue;
      face.depth = depth + .04;
      face.b0 = (min[b]+.02-origin[b])/depth;
      face.b1 = (max[b]-.02-origin[b])/depth;
      face.c0 = (min[c]+.02-origin[c])/depth;
      face.c1 = (max[c]-.02-origin[c])/depth;
      active[face.axis*2 + (s>0 ? 0 : 1)].push(face);
    }
  }

  // Large windows can be hidden by different walls on opposite sides.
  // Split only those panes. Any uncertain piece keeps the full draw.
  function hidden(bounds, splits = 0) {
    if (!frustum.intersectsBox(bounds)) return true;
    const { min,max } = bounds;
    const x0 = min.x-origin.x, x1 = max.x-origin.x;
    const y0 = min.y-origin.y, y1 = max.y-origin.y;
    const z0 = min.z-origin.z, z1 = max.z-origin.z;
    if (behind(active,0, x0,x1,y0,y1,z0,z1) || behind(active,1, y0,y1,z0,z1,x0,x1) ||
        behind(active,2, z0,z1,x0,x1,y0,y1)) return true;
    if (!splits) return false;
    const key = max.x-min.x > max.z-min.z ? 'x' : 'z';
    const lo = min[key], hi = max[key], mid = (lo+hi)*.5;
    max[key] = mid;
    let covered = hidden(bounds,splits-1);
    max[key] = hi;
    if (covered) {
      min[key] = mid;
      covered = hidden(bounds,splits-1);
      min[key] = lo;
    }
    return covered;
  }
  return {update,hidden,intersects:box=>frustum.intersectsBox(box)};
}

export function cullInteriors(scene, world, roots) {
  const boxes = world._visualBoxes?.filter(box=>box.occludes);
  if (!boxes?.length || world.recursiveVisual) return;
  const visibility = createOcclusion(boxes);
  const candidates = [];
  const size = new THREE.Vector3();
  for (const root of roots) root.traverseVisible(mesh => {
    const m = mesh.material;
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.isBatchedMesh ||
        mesh.morphTargetInfluences || !mesh.frustumCulled || mesh.layers.mask!==1 ||
        !m?.depthTest || m.displacementMap || m.isShaderMaterial || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        (m.transparent && !m.transmission)) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox.getSize(size).length() > 26) return;
    const position = geometry.attributes.position;
    candidates.push({mesh,geometry,material:m,position,version:position.version,
      matrix:new THREE.Matrix4(), box:new THREE.Box3()});
  });
  const hidden = [];
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function(renderer, scene, camera, target) {
    before.call(this, renderer, scene, camera, target);
    if (!camera.isPerspectiveCamera || camera.isArrayCamera || renderer.xr.isPresenting) return;
    visibility.update(camera);
    for (const item of candidates) {
      const {mesh,geometry,box,matrix} = item;
      if (!mesh.visible || mesh.castShadow || mesh.layers.mask!==1 ||
          mesh.material!==item.material || mesh.geometry!==geometry || !mesh.frustumCulled ||
          geometry.attributes.position!==item.position || item.position.version!==item.version) continue;
      if (box.isEmpty() || !matrix.equals(mesh.matrixWorld)) {
        matrix.copy(mesh.matrixWorld);
        box.copy(geometry.boundingBox).applyMatrix4(matrix).expandByScalar(.01);
      }
      // Decals with polygon offset can win the depth test at grazing angles.
      if (mesh.material.polygonOffset ? visibility.intersects(box) :
          !visibility.hidden(box, mesh.material.transmission ? 4 : 0)) continue;
      mesh.layers.disableAll();
      hidden.push(mesh);
    }
  };
  scene.onAfterRender = function(renderer, scene, camera) {
    for (const mesh of hidden) mesh.layers.set(0);
    hidden.length = 0;
    after.apply(this,arguments);
  };
}
