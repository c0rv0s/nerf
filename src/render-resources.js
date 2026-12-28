import * as THREE from 'three';

const shared = new WeakSet();

export function keepGeometry(geometry) {
  shared.add(geometry);
  return geometry;
}

export function keepModel(root) {
  root.traverse(o => {
    if (o.geometry) shared.add(o.geometry);
    if (o.material) shared.add(o.material);
  });
  return root;
}

// Shared templates stay hot. Release GPU handles owned only by the outgoing scene.
export function releaseModels(...roots) {
  const handles = new Set();
  function texture(value) {
    if (value?.isTexture && !value.isRenderTargetTexture) handles.add(value);
  }
  function material(m) {
    if (!m || shared.has(m) || handles.has(m)) return;
    handles.add(m);
    for (const key in m) texture(m[key]);
    if (m.uniforms) for (const uniform of Object.values(m.uniforms)) texture(uniform?.value);
  }
  function visit(o) {
    if (o.geometry && !o.isSprite && !shared.has(o.geometry)) handles.add(o.geometry);
    if (o.isSkinnedMesh && o.skeleton) handles.add(o.skeleton);
    if (o.isInstancedMesh || o.isBatchedMesh) handles.add(o);
    if (o.isLight && o.shadow) handles.add(o.shadow);
    if (o.isScene) texture(o.background);
    if (Array.isArray(o.material)) o.material.forEach(material);
    else material(o.material);
    material(o.customDepthMaterial);
    material(o.customDistanceMaterial);
  }
  for (const root of roots) root?.traverse(visit);
  for (const resource of handles) resource.dispose();
}

// A stable light count avoids compiling a new shader every time a pickup disappears.
export function localLighting(scene, budget) {
  const lamps = [];
  scene.traverse(o => {
    if (o.isPointLight && !o.castShadow) lamps.push({ light: o, position: new THREE.Vector3(), weight: 0 });
  });
  if (lamps.length <= budget) return null;
  for (const { light } of lamps) light.layers.disableAll();
  const slots = Array.from({ length: budget }, () => {
    const fill = new THREE.PointLight(0xffffff, 0);
    fill.name = 'Local illumination';
    scene.add(fill);
    return { fill, lamp: null };
  });
  const eye = new THREE.Vector3();
  let last = 0;
  return camera => {
    const now = performance.now();
    const blend = last ? Math.min(1, (now - last) / 75) : 1;
    last = now;
    camera.getWorldPosition(eye);
    for (const lamp of lamps) {
      const obj = lamp.light;
      let parent = obj;
      while (parent?.visible && parent !== scene) parent = parent.parent;
      lamp.weight = 0;
      if (parent === scene && obj.intensity > 0) {
        obj.getWorldPosition(lamp.position);
        const d2 = lamp.position.distanceToSquared(eye);
        lamp.weight = obj.intensity / (12 + d2) * (lamp.active ? 1.18 : 1);
      }
      lamp.active = false;
    }
    lamps.sort((a, b) => b.weight - a.weight);
    for (let i = 0; i < budget; i++) lamps[i].active = true;
    for (const slot of slots) {
      const { fill } = slot;
      if (slot.lamp && !slot.lamp.active) {
        fill.intensity *= 1 - blend;
        if (fill.intensity > .1) continue;
        slot.lamp = null;
      }
      if (!slot.lamp) {
        slot.lamp = lamps.find(l => l.active && !slots.some(s => s.lamp === l));
      }
      if (!slot.lamp) continue;
      const { light, position, weight } = slot.lamp;
      fill.position.copy(position);
      fill.distance = light.distance;
      fill.decay = light.decay;
      fill.color.copy(light.color);
      fill.intensity += ((weight ? light.intensity : 0) - fill.intensity) * blend;
    }
  };
}
