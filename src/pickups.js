// Spinning/bobbing pickup items: weapons, ammo, health, traversal gear,
// hidden stars, and the gold/silver Nerf medal powerups.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WEAPONS, buildBlaster } from './weapons.js';
import { Parts } from './toy-parts.js';
import { keepModel } from './render-resources.js';
import { aiTex } from './maps.js';

const RESPAWN = { weapon: 18, ammo: 14, health: 16, shield: 40, star: 45, gold: 60, silver: 50, speed: 45, djump: 45, jetpack: 60, grapple: 60, 'dual-blaster': 15 };
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const weaponPickupModels = {};
const pickupModels = new Map();
const temporaryPickupModels = {};

function weaponPickupModel(id) {
  // Geometry construction and merging is expensive enough to show up as an
  // impact hitch when a meteor creates a weapon drop. Clones share the static
  // geometry/materials while retaining independent transforms.
  weaponPickupModels[id] ||= buildBlaster(id);
  return weaponPickupModels[id].clone();
}

function pickupUp(def) {
  return def.up || WORLD_UP;
}

function pickupFloatHeight(def) {
  return def.kind === 'points' ? 1.75 : 1.0;
}

function temporaryPickupKey(def) {
  if (def.kind === 'weapon' || def.kind === 'drop') return `weapon:${def.weapon}`;
  if (def.kind === 'ammo') return `ammo:${def.weapon}`;
  if (def.kind === 'points') return `points:${def.amount}`;
  if (def.kind === 'gold' || def.kind === 'silver') {
    return `${def.kind}:${def.quietWaterMedal === true ? 'quiet' : 'bright'}`;
  }
  return def.kind;
}

function removePointLights(root) {
  const lights = [];
  root.traverse(child => { if (child.isPointLight) lights.push(child); });
  for (const light of lights) light.removeFromParent();
}

function rememberTemporaryPickupModel(def, source = null) {
  const key = temporaryPickupKey(def);
  if (!temporaryPickupModels[key]) {
    // Temporary drops are short-lived and can appear during combat. Reuse all
    // geometry/materials, and never let a new drop change the scene light
    // count: that would force every lit Olympus material to recompile.
    const model = source ? source.clone(true) : pickupModel(def);
    removePointLights(model);
    temporaryPickupModels[key] = model;
  }
  return temporaryPickupModels[key];
}

function temporaryPickupMesh(def) {
  return rememberTemporaryPickupModel(def).clone(true);
}

function placePickupMesh(mesh, def, t = 0, phase = 0) {
  const up = pickupUp(def);
  const height = pickupFloatHeight(def) + Math.sin(t * 2 + phase) * 0.18;
  mesh.position.copy(def.pos).addScaledVector(up, height);
}

// Neon point-value badges (canvas sprites, cached per value)
const POINT_COLORS = { 1000: '#ffd23c', 750: '#ff9c40', 500: '#c86aff', 250: '#4dffd2' };
const _badgeTex = {};
function pointBadge(amount) {
  if (!_badgeTex[amount]) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const col = POINT_COLORS[amount] || '#ffffff';
    g.beginPath(); g.arc(64, 64, 56, 0, 7);
    g.fillStyle = 'rgba(10,10,30,.85)'; g.fill();
    g.lineWidth = 8; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.arc(64, 64, 44, 0, 7);
    g.lineWidth = 3; g.strokeStyle = col; g.stroke();
    g.font = 'bold 34px Arial Black, Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(String(amount), 64, 66);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    _badgeTex[amount] = t;
  }
  return _badgeTex[amount];
}

function pickupModel(def) {
  const key = temporaryPickupKey(def);
  if (!pickupModels.has(key)) {
    const model = makeMesh(def);
    const buckets = new Map();
    for (const part of model.children) {
      if (!part.isMesh || part.children.length) continue;
      if (!buckets.has(part.material)) buckets.set(part.material, []);
      buckets.get(part.material).push(part);
    }
    for (const [material, parts] of buckets) {
      if (parts.length < 2) continue;
      const geometry = mergeGeometries(parts.map(part => {
        part.updateMatrix();
        const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
        return g.applyMatrix4(part.matrix);
      }), false);
      model.remove(...parts);
      model.add(new THREE.Mesh(geometry, material));
    }
    pickupModels.set(key, keepModel(model));
  }
  return pickupModels.get(key).clone(true);
}

// Baked highlights keep the icons legible in both sun and shadow.
const supplyPaint = new THREE.MeshBasicMaterial({ vertexColors: true });
function supply(def) {
  const p = new Parts();
  const ink = 0x0c1335, white = 0xfafaff, orange = 0xff570e;
  if (def.kind === 'ammo') {
    const paint = WEAPONS[def.weapon].color;
    p.box(ink, 0, -.107, 0, .85, .44, .41);
    p.box(paint, 0, -.14, 0, .88, .26, .434);
    p.box(ink, 0, -.14, 0, .49, .215, .45);
    for (const i of [-1, 0, 1]) p.box(white, i * .121, -.14, 0, .065, .155, .47, 0, -.29);
    for (const sign of [-1, 1]) {
      p.box(paint, sign * .413, .074, 0, .106, .19, .438);
      p.box(white, sign * .413, .017, 0, .108, .054, .45);
    }
    for (const x of [-.255, -.085, .085, .255]) {
      p.link(paint, [x, .1, 0], [x, .286, 0], .075, .075, 7);
      p.link(orange, [x, .286, 0], [x, .383, 0], .081, .072, 7);
    }
  } else if (def.kind === 'health') {
    const red = 0xff2457;
    p.box(ink, 0, -.032, 0, .98, .714, .55);
    p.box(white, 0, -.026, 0, .85, .674, .625);
    p.box(red, 0, .466, 0, .45, .087, .15);
    for (const s of [-1, 1]) {
      p.box(red, .186 * s, .385, 0, .084, .152, .148);
      p.box(red, .47 * s, -.032, 0, .064, .277, .583);
    }
    p.box(red, 0, -.026, 0, .189, .532, .697);
    p.box(red, 0, -.026, 0, .529, .188, .697);
  } else if (def.kind === 'shield') {
    for (const [r, c, depth] of [[.591, 0x33e6ff, .18], [.49, ink, .218], [.419, 0x116bde, .24]]) {
      p.tube(c, 0, 0, 0, r, r, depth, 6);
    }
    for (const s of [-1, 1]) {
      p.box(white, s * .113, -.062, 0, .29, .114, .27, 0, s * .513);
      p.box(white, s * .202, .049, 0, .089, .228, .27);
    }
    p.box(white, 0, .202, 0, .48, .088, .27);
  } else {
    const color = def.kind === 'speed' ? 0x73ff3b : 0x32eaff;
    for (const y of [-.231, .187]) for (const s of [-1, 1]) {
      p.box(ink, s * .19, y, 0, .557, .241, .188, 0, -s * .539);
      p.box(color, s * .19, y, 0, .483, .165, .22, 0, -s * .539);
      p.box(white, s * .19, y + .049, 0, .444, .04, .232, 0, -s * .539);
    }
  }
  const geometry = p.geometry();
  if (def.kind === 'speed') geometry.rotateZ(-Math.PI / 2);
  const { color, normal } = geometry.attributes;
  for (let i = 0; i < color.count; ++i) {
    const light = 1.04 + .53 * normal.getY(i) + .24 * normal.getX(i);
    color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
  }
  const mesh = new THREE.Mesh(geometry, supplyPaint);
  mesh.name = def.kind + ' pickup';
  return mesh;
}

function makeMesh(def) {
  const g = new THREE.Group();
  const glowMat = (color, glow = 0.45) => new THREE.MeshStandardMaterial({
    color, roughness: 0.5, emissive: color, emissiveIntensity: glow });
  if (def.kind === 'dual-blaster') {
    const gun = weaponPickupModel('blaster');
    gun.rotation.y = Math.PI / 2;
    gun.rotation.z = -0.15;
    g.add(gun);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff9c40, transparent: true, opacity: 0.72,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.035, 7, 28), haloMat);
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
  } else if (def.kind === 'weapon' || def.kind === 'drop') {
    const gun = weaponPickupModel(def.weapon);
    gun.rotation.y = Math.PI / 2;
    gun.rotation.z = -0.15;
    g.add(gun);
  } else if (['ammo', 'health', 'djump', 'speed', 'shield'].includes(def.kind)) {
    g.add(supply(def));
  } else if (def.kind === 'points') {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: pointBadge(def.amount),
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      depthTest: true,
    }));
    sprite.renderOrder = 30;
    sprite.scale.setScalar(1.7);
    g.add(sprite);
  } else if (def.kind === 'jetpack') {
    const shell = new THREE.MeshStandardMaterial({
      color: 0x26354b, roughness: 0.34, metalness: 0.58,
      emissive: 0x10263d, emissiveIntensity: 0.42,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.34), shell);
    g.add(body);
    for (const x of [-0.29, 0.29]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.72, 12),
        glowMat(0x43cfff, 0.62));
      tank.position.x = x;
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 10), glowMat(0xff8a32, 1.4));
      nozzle.position.set(x, -0.52, 0);
      nozzle.rotation.z = Math.PI;
      g.add(tank, nozzle);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.13, 0.28), glowMat(0x43cfff, 0.9));
    wing.position.y = 0.16;
    g.add(wing);
    const light = new THREE.PointLight(0x43cfff, 16, 9);
    light.position.y = -0.25;
    g.add(light);
  } else if (def.kind === 'grapple') {
    const shell = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.5, metalness: 0.34,
      emissive: 0x18381d, emissiveIntensity: 0.13,
      ...aiTex('canopy-grapple', 0.72, 0.72),
    });
    const brass = new THREE.MeshStandardMaterial({
      color: 0xc59135, roughness: 0.34, metalness: 0.76,
    });
    const glow = glowMat(0xbaff70, 1.05);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.95), shell);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.72, 10), brass);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.78;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 7, 14), glow);
    coil.position.z = -1.14;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.68, 0.32), shell);
    grip.position.set(0, -0.48, 0.18);
    grip.rotation.x = -0.24;
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.18, 10), brass);
    spool.rotation.z = Math.PI / 2;
    spool.position.set(0.43, 0.02, 0.12);
    g.add(body, barrel, coil, grip, spool);
    const light = new THREE.PointLight(0xa8ff70, 16, 9);
    light.position.z = -0.7;
    g.add(light);
  } else if (def.kind === 'star') {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), glowMat(0xffe040, 1.4));
    g.add(star);
  } else { // gold / silver medal
    const gold = def.kind === 'gold';
    const color = gold ? 0xffc928 : 0xdce7f4;
    const edgeColor = gold ? 0xffee9a : 0xf7fbff;
    const insetColor = gold ? 0x743900 : 0x536174;
    const quietWaterMedal = def.quietWaterMedal === true;
    const metal = new THREE.MeshStandardMaterial({
      color, metalness: quietWaterMedal ? 0.46 : 0.94,
      roughness: quietWaterMedal ? 0.58 : (gold ? 0.2 : 0.15),
      envMapIntensity: quietWaterMedal ? 0.25 : 1.25,
      emissive: color, emissiveIntensity: quietWaterMedal ? 0.06 : 0.14,
    });
    const brightMetal = new THREE.MeshStandardMaterial({
      color: edgeColor, metalness: 0.92, roughness: 0.16,
      emissive: color, emissiveIntensity: quietWaterMedal ? 0.04 : 0.2,
    });
    const inset = new THREE.MeshStandardMaterial({
      color: insetColor, metalness: 0.72, roughness: 0.3,
      emissive: color, emissiveIntensity: quietWaterMedal ? 0.02 : 0.08,
    });

    // A layered, beveled relic rather than a flat glowing disc. The raised N
    // reads from either side while the toothed rim gives it a trophy silhouette.
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 32), inset);
    edge.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.2, 32), metal);
    face.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.055, 8, 36), brightMetal);
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 6, 30), inset);
    g.add(edge, face, rim, innerRim);

    const addEmblem = z => {
      for (const [x, rot] of [[-0.18, 0], [0.18, 0], [0, -0.57]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.52, 0.065), inset);
        bar.position.set(x, 0, z);
        bar.rotation.z = rot;
        g.add(bar);
      }
    };
    addEmblem(0.125);
    addEmblem(-0.125);

    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.075), brightMetal);
      tooth.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0);
      tooth.rotation.z = a;
      g.add(tooth);
    }
    if (!quietWaterMedal) {
      const haloMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.62, depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.018, 5, 42), haloMat);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.012, 5, 32, Math.PI * 1.35), haloMat);
      arc.rotation.z = -0.65;
      g.add(halo, arc);
      const glint = new THREE.MeshBasicMaterial({ color: edgeColor });
      for (const [x, y, s] of [[-0.92, 0.42, .11], [.86, -.5, .085], [.18, .96, .07]]) {
        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), glint);
        spark.position.set(x, y, 0);
        g.add(spark);
      }
      const light = new THREE.PointLight(color, 24, 12);
      g.add(light);
    }
  }
  return g;
}

export class PickupManager {
  // hooks: {onPickup(character, def) -> bool (true = consumed)}
  constructor(scene, defs, hooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.items = defs.map((def, index) => {
      const mesh = pickupModel(def);
      // Existing map pickups seed the transient cache for free. Olympus
      // already contains every meteor reward, so impact-time work is clones.
      rememberTemporaryPickupModel(def, mesh);
      placePickupMesh(mesh, def);
      scene.add(mesh);
      // Detach lights from the toggled group: removing a light from the render
      // list changes the scene's light count and forces a full shader
      // recompile (the pickup hitch). Kept in-scene, dimmed to 0 instead.
      const lights = [];
      mesh.traverse(o => { if (o.isPointLight) lights.push(o); });
      for (const L of lights) {
        const wp = new THREE.Vector3();
        L.getWorldPosition(wp);
        L.parent.remove(L);
        L.position.copy(wp);
        L.userData.base = L.intensity;
        scene.add(L);
      }
      return {
        def,
        netId: `map-${index}`,
        mesh,
        lights,
        active: true,
        timer: 0,
        phase: Math.random() * 6,
      };
    });
    // Point rewards only exist after a death, so unlike weapons/powerups they
    // cannot borrow a visible map pickup's first-frame GPU upload. Keep one
    // hidden clone per badge value in the scene so the loading pass uploads
    // the shared canvas textures and compiles their actual SpriteMaterial.
    this.dropPrewarmGroup = new THREE.Group();
    this.dropPrewarmGroup.visible = false;
    for (const amount of [250, 500, 750, 1000]) {
      const mesh = temporaryPickupMesh({ kind: 'points', amount });
      mesh.visible = false;
      this.dropPrewarmGroup.add(mesh);
    }
    scene.add(this.dropPrewarmGroup);
    this.t = 0;
  }

  // Drop a one-off pickup into the world (e.g. a dead player's weapon).
  // No respawn — despawns after 30s if nobody grabs it.
  addDrop(def) {
    const mesh = temporaryPickupMesh(def);
    placePickupMesh(mesh, def);
    this.scene.add(mesh);
    this.items.push({ def, mesh, lights: [], active: true, temporary: true, ttl: 30, timer: 0, phase: Math.random() * 6 });
  }

  // Build the CPU-side templates and return visible shader probes for the
  // caller's normal pre-match renderer.compile pass.
  createDropPrewarmGroup(defs) {
    const group = new THREE.Group();
    for (const def of defs) group.add(temporaryPickupMesh(def));
    return group;
  }

  prepareDropPrewarm() {
    const group = this.dropPrewarmGroup;
    if (!group) return () => {};
    const groupVisible = group.visible;
    const childVisibility = group.children.map(child => child.visible);
    group.visible = true;
    for (const child of group.children) child.visible = true;
    return () => {
      group.visible = groupVisible;
      group.children.forEach((child, index) => {
        child.visible = childVisibility[index];
      });
    };
  }

  update(dt, characters) {
    this.t += dt;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.temporary) {
        it.ttl -= dt;
        if (it.ttl <= 0 || !it.active) {
          this.scene.remove(it.mesh);
          this.items.splice(i, 1);
          continue;
        }
      }
      if (!it.active) {
        it.timer -= dt;
        if (it.timer <= 0) {
          it.active = true;
          it.mesh.visible = true;
          for (const L of it.lights) L.intensity = L.userData.base;
        }
        continue;
      }
      if (it.def.kind !== 'points') it.mesh.rotation.y += dt * 2;
      placePickupMesh(it.mesh, it.def, this.t, it.phase);
      for (const L of it.lights) L.position.copy(it.mesh.position);
      if (it.hostMirror) continue;

      const itemUp = pickupUp(it.def);
      const itemHeight = pickupFloatHeight(it.def);
      const pickupX = it.def.pos.x + itemUp.x * itemHeight;
      const pickupY = it.def.pos.y + itemUp.y * itemHeight;
      const pickupZ = it.def.pos.z + itemUp.z * itemHeight;
      for (const ch of characters) {
        if (!ch.alive) continue;
        const up = ch.up || WORLD_UP;
        const centerHeight = ch.height * 0.5;
        const dx = ch.pos.x + up.x * centerHeight - pickupX;
        const dy = ch.pos.y + up.y * centerHeight - pickupY;
        const dz = ch.pos.z + up.z * centerHeight - pickupZ;
        if (dx * dx + dy * dy + dz * dz < 5.2) {
          if (this.hooks.onPickup(ch, it.def)) {
            it.active = false;
            it.mesh.visible = false;
            for (const L of it.lights) L.intensity = 0;
            it.timer = RESPAWN[it.def.kind] ?? 20;
          }
          break;
        }
      }
    }
  }

  snapshotState() {
    return this.items
      .filter(item => !item.temporary && !item.active)
      .map(item => ({
        id: item.netId,
        timer: Math.max(0, item.timer || 0),
      }));
  }

  applyAuthoritativeState(states) {
    const inactive = new Map((Array.isArray(states) ? states : [])
      .filter(state => state && typeof state.id === 'string')
      .map(state => [state.id, state]));
    for (const item of this.items) {
      if (item.temporary) continue;
      const state = inactive.get(item.netId);
      item.active = !state;
      item.timer = state ? Math.max(0, Number(state.timer) || 0) : 0;
      item.mesh.visible = item.active;
      for (const light of item.lights) {
        light.intensity = item.active ? light.userData.base : 0;
      }
    }
  }

  clear() {
    for (const it of this.items) {
      this.scene.remove(it.mesh);
      for (const L of it.lights) this.scene.remove(L);
    }
    this.scene.remove(this.dropPrewarmGroup);
    this.items.length = 0;
  }
}
