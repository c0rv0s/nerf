import * as THREE from 'three';

export function sequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// A landmark's haze should stay constant as the camera turns.
export function radialFog(shader) {
  const varying = 'varying vec3 horizonRay;\n';
  shader.vertexShader = varying + shader.vertexShader.replace('#include <fog_vertex>',
    'horizonRay = mvPosition.xyz;');
  shader.fragmentShader = varying + shader.fragmentShader.replace('#include <fog_fragment>',
    THREE.ShaderChunk.fog_fragment.replaceAll('vFogDepth', 'length(horizonRay)'));
}

// World-space terrain, with a separate profile and treeline for each ridge.
export class Landscape {
  constructor(scene, seed) {
    this.scene = scene;
    this.random = sequence(seed);
    this.points = [];
    this.colors = [];
  }
  tri(a, b, c, tint = 1) {
    for (const [x,y,z,color] of [a,b,c]) {
      this.points.push(x,y,z);
      this.colors.push(color.r * tint,color.g * tint,color.b * tint);
    }
  }
  strip(first, second) {
    for (let i = 0; i < first.length; i++) {
      const j = (i + 1) % first.length;
      const dx = first[j][0] - first[i][0], dz = first[j][2] - first[i][2];
      const shade = .836 + .22 * this.random() + .26 * (dx + dz) / Math.max(1, Math.hypot(dx,dz));
      this.tri(first[i], second[i], first[j], shade);
      this.tri(second[j], first[j], second[i], shade + .04);
    }
  }
  ridge(radius, floor, rise, palette, segments = 128, stretch = 1) {
    const { random } = this;
    const phase = random() * Math.PI * 2;
    const colors = palette.map(hex => new THREE.Color(hex));
    const rings = [[], [], [], []];
    for (let i = 0; i < segments; i++) {
      const a = i * Math.PI * 2 / segments;
      const wave = Math.sin(a * 5 - phase) * .19 + Math.sin(a * 13 + 2 * phase) * .13 + Math.sin(a * 22) * .05;
      const h = floor + rise * (.55 + wave + random() * .21);
      const r = radius * (.97 + .07 * Math.sin(a * 8 + phase) + .06 * random());
      for (const [j,t] of [0,.46,.82,1].entries()) {
        const u = t === 1 ? 0 : .075 * (random() - .5);
        const d = r * (.78 + .22 * t + u);
        const y = t === 0 ? floor : THREE.MathUtils.lerp(floor, h, t + u);
        rings[j].push([Math.cos(a) * d * stretch, y, Math.sin(a) * d, colors[j]]);
      }
    }
    for (let i = 1; i < rings.length; i++) this.strip(rings[i-1],rings[i]);
    return rings[3];
  }
  mound(x,z,r,depth,top,layers,n=10,stretch=1) {
    const rotation = this.random() * 4;
    const angles = [], widths = [];
    for (let i = 0; i < n; i++) {
      angles.push(rotation + (i + this.random() * .29) * Math.PI * 2 / n);
      widths.push(.88 + this.random() * .19);
    }
    let last;
    for (const [level,width,hex] of layers) {
      const points = [];
      const color = new THREE.Color(hex);
      for (let i = 0; i < n; i++) {
        const d = widths[i] * r * width;
        points.push([x + Math.sin(angles[i]) * d, depth + (top - depth) * (level + .04 * Math.sin(i*3.7) * Math.sin(Math.PI*level)),
          z + Math.cos(angles[i]) * d * stretch, color]);
      }
      if (last) this.strip(last,points);
      last = points;
    }
    const c = [x,top,z,last[0][3]];
    for (let i = 0; i < n; i++) this.tri(c,last[i],last[(i + 1) % n]);
  }
  pine(x, y, z, h, shade, sun) {
    const low = new THREE.Color(shade), high = new THREE.Color(sun);
    const crown = [x,y + h,z,high];
    const base = [];
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      base.push([x + Math.cos(a) * h * .21, y, z + Math.sin(a) * h * .21, low]);
    }
    for (let i = 0; i < 5; i++) this.tri(base[i],base[(i+1)%5],crown,.62 + .48 * this.random());
  }
  finish(name) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.points,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    const mesh = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.DoubleSide }));
    mesh.material.onBeforeCompile = radialFog;
    mesh.name = name;
    this.scene.add(mesh);
    return mesh;
  }
}
