import * as THREE from 'three';
import { Parts } from './toy-parts.js';

const forward = new THREE.Vector3(0, 0, 1);
const normal = new THREE.Vector3();
const ink = 0x161836, safety = 0xff4a16, white = 0xfffbd9;

function round(weapon) {
  const p = new Parts(), color = weapon.color;
  const hot = new THREE.Color(color).multiplyScalar(2.4);
  const ring = (r, d, hex, angle = 0) => p.paint(
    new THREE.TorusGeometry(r, d, 4, 12).rotateX(angle), hex, 0, 0, 0);
  if (weapon.disc) {
    p.paint(new THREE.CylinderGeometry(1.43, 1.43, .42, 12), ink, 0, 0, 0);
    ring(1.4, .17, hot, Math.PI / 2);
    for (const sign of [-1, 1]) {
      p.paint(new THREE.CylinderGeometry(1.12, 1.12, .1, 12), color, 0, sign * .23, 0);
      p.box(white, 0, sign * .29, 0, .21, .06, 1.75);
    }
  } else if (weapon.splash) {
    p.oval(color, 0, 0, 0, .98,.98,.98,12);
    ring(.989, .085, ink);
    ring(.996, .055, hot, Math.PI / 2);
    for (const s of [-1,1]) {
      p.tube(ink, 0,0,.9*s, .44,.44,.1,10);
      p.tube(hot, 0,0,.967*s, .32,.32,.06,10);
      p.tube(white, 0,0,1.003*s, .16,.16,.06,8);
    }
  } else {
    const len = weapon.lightning || weapon.pierce ? 4.8 : 2.4;
    p.tube(color, 0,0,0, .67,.67,len,8);
    p.tube(ink, 0,0,.5*len, .735,.735,.28,8);
    p.oval(weapon.lightning ? white : safety, 0,0,.5*len+.22, .83,.83,.72,8);
    p.tube(white, 0,0,-.34*len, .686,.686,.29,8);
    p.tube(hot, 0,0,-.5*len, .7,.7,.28,8);
    p.tube(ink, 0,0,-.5*len-.15, .34,.34,.1,8);
    p.tube(hot, 0,0,-.5*len-1.83, .02,.26,3.6,5);
  }
  return p.geometry();
}

export function aimRound(mesh, velocity, weapon, time) {
  if (velocity.lengthSq() > 1e-6) mesh.quaternion.setFromUnitVectors(forward, normal.copy(velocity).normalize());
  if (weapon.disc) mesh.rotateY(time * 27);
  else if (weapon.splash) mesh.rotateX(time * 9);
}

export class RoundRack {
  constructor() {
    this.shapes = new Map();
    this.free = [];
    this.material = new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  geometry(weapon) {
    if (!this.shapes.has(weapon)) this.shapes.set(weapon, round(weapon));
    return this.shapes.get(weapon);
  }
  take(weapon, size, dir) {
    const shape = this.geometry(weapon);
    const mesh = this.free.pop() || new THREE.Mesh(shape, this.material);
    mesh.geometry = shape;
    mesh.scale.setScalar(size);
    mesh.visible = true;
    aimRound(mesh, dir, weapon, 0);
    return mesh;
  }
  put(mesh) {
    mesh.removeFromParent();
    if (this.free.length < 64) this.free.push(mesh);
  }
  dispose() {
    this.free.length = 0;
    this.material.dispose();
    for (const geo of this.shapes.values()) geo.dispose();
    this.shapes.clear();
  }
}

// Ring, hot core and foam splinters share a single instanced draw, including in VR.
function burstShape() {
  const vertices = [], parts = [];
  function vertex(x, y, z, kind, seed) {
    vertices.push(x, y, z);
    parts.push(kind, seed);
  }
  function point(i, r) {
    const a = i * Math.PI / 10;
    vertex(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0);
  }
  for (let i = 0; i < 20; i++) {
    point(i,1); point(i + 1,1); point(i,.88);
    point(i + 1,1); point(i + 1,.88); point(i,.88);
  }
  for (let i = 0; i < 14; i++) {
    const seed = i / 14;
    vertex(1,0,0,1,seed); vertex(.55,.055,0,1,seed); vertex(.44,-.09,0,1,seed);
    vertex(.54,.1,0,1,seed); vertex(.28,0,0,1,seed); vertex(.49,-.07,0,1,seed);
  }
  for (let i = 0; i < 12; i++) {
    for (const k of [i, i + 1]) {
      const a = k * Math.PI / 6;
      vertex(Math.cos(a), Math.sin(a), 0, 2, 0);
    }
    vertex(0,0,0,2,0);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(parts, 2));
  return geometry;
}

const burstVertex = `
  attribute vec2 part;
  attribute vec4 centerSize, tintTime;
  varying vec4 tint;
  void main() {
    float t = tintTime.w, v = 1. - t;
    vec4 p = modelViewMatrix * vec4(centerSize.xyz, 1.);
    float size = centerSize.w * length(modelViewMatrix[0].xyz);
    // Keep distant hits visible without making close explosions opaque.
    size += min(size * .65, max(0., -p.z) * .0034);
    float visibility = smoothstep(.08, .7, -p.z);
    size = min(size, max(.001, -.19 * p.z));
    vec3 c = tintTime.rgb;
    float alpha;
    if (part.x < .5) {
      p.xy += size * (.22 + (1. - v * v * v) * .97) * position.xy;
      alpha = .91 * v * v;
    } else if (part.x < 1.5) {
      float a = part.y * 6.283185 + dot(centerSize.xyz,vec3(.19,.66,.13));
      float r = .87 + .73 * fract(part.y * 5.7);
      vec2 dir = vec2(cos(a), sin(a));
      vec2 spark = mat2(dir, vec2(-dir.y, dir.x)) * position.xy;
      p.xy += spark * size * r * (.27 + 1.41 * (1. - v * v));
      p.y -= t * t * size * .79;
      p.z += sin(a * 3.77) * t * size * .63;
      c = mix(c, vec3(1.,.9,.55), step(.59, fract(part.y * 4.2)));
      alpha = 1. - smoothstep(.27,.98,t);
    } else {
      p.xy += position.xy * size * (.18 + .56 * (1. - v * v));
      c = mix(c, vec3(1.), .48);
      alpha = .85 * v * v * v;
    }
    tint = vec4(c * (1.16 + v), alpha * visibility);
    gl_Position = projectionMatrix * p;
  }`;
const burstFragment = `
  varying vec4 tint;
  void main() {
    gl_FragColor = tint;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class FXPool {
  constructor(scene, capacity = 72) {
    this.scene = scene;
    this.capacity = capacity;
    this.puffs = [];
    this.free = Array.from({ length: capacity }, () => ({ pos: new THREE.Vector3(), color: new THREE.Color() }));
    const geo = burstShape();
    geo.instanceCount = 0;
    const buffer = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('centerSize', this.centers = buffer());
    geo.setAttribute('tintTime', this.tints = buffer());
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: burstVertex, fragmentShader: burstFragment,
      depthWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    this.mesh.name = 'Foam bursts';
    this.mesh.frustumCulled = false;
    this.mirrors = [{ m: this.mesh }];
  }
  setScene(scene) {
    if (scene === this.scene) return;
    this.clear();
    this.scene = scene;
  }
  spawnPuff(pos, color, scale = 1) {
    const p = this.free.pop() || this.puffs.shift();
    p.pos.copy(pos);
    p.color.setHex(color);
    p.t = 0;
    p.scale = scale;
    this.puffs.push(p);
  }
  update(dt) {
    if (!this.puffs.length) return;
    let count = 0;
    for (const p of this.puffs) {
      p.t += dt * (p.scale > 1.5 ? 2.45 : p.scale < .29 ? 7 : 3.75);
      if (p.t >= 1) { this.free.push(p); continue; }
      this.centers.setXYZW(count, p.pos.x, p.pos.y, p.pos.z, p.scale);
      this.tints.setXYZW(count, p.color.r, p.color.g, p.color.b, p.t);
      this.puffs[count++] = p;
    }
    this.puffs.length = this.mesh.geometry.instanceCount = count;
    if (!count) { this.mesh.removeFromParent(); return; }
    this.centers.needsUpdate = this.tints.needsUpdate = true;
    if (!this.mesh.parent) this.scene.add(this.mesh);
  }
  clear() {
    this.mesh.removeFromParent();
    this.mesh.geometry.instanceCount = 0;
    while (this.puffs.length) this.free.push(this.puffs.pop());
  }
  dispose() {
    this.clear();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.free.length = 0;
  }
}
