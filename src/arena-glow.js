import * as THREE from 'three';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Isolate neon before downsampling so thin signs stay lit in motion.
const filter = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 pixel;
  vec3 sampleAt(vec2 offset) {
    vec3 c = texture2D(source, vUv + offset * pixel).rgb;
    #ifdef BRIGHT
      float lum = dot(c, vec3(.299,.587,.114));
      c *= smoothstep(1.08, 1.62, lum);
    #endif
    return min(c, vec3(9.));
  }
  void main() {
    vec3 c = sampleAt(vec2(-1.,-1.)) + sampleAt(vec2(-1., 1.))
           + sampleAt(vec2( 1.,-1.)) + sampleAt(vec2( 1., 1.));
    gl_FragColor = vec4(c * .25, 1.);
  }`;

const composite = `
  varying vec2 vUv;
  uniform sampler2D source, nearGlow, midGlow, farGlow;
  void main() {
    vec3 c = texture2D(source, vUv).rgb;
    c += .11 * texture2D(nearGlow, vUv).rgb
       + .12 * texture2D(midGlow, vUv).rgb
       + .15 * texture2D(farGlow, vUv).rgb;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// One linear scene buffer and three smaller glow levels. Composite directly to screen.
export function createArenaGlow(renderer, samples) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const targets = [1, 4, 8, 16].map((scale, i) => new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: !i, samples: i ? 0 : samples,
    resolveDepthBuffer: false,
  }));
  const texture = i => ({ value: targets[i].texture });
  const materials = [0, 1, 2].map(i => new THREE.ShaderMaterial({
    vertexShader, fragmentShader: filter, toneMapped: false, depthTest: false, depthWrite: false,
    defines: i ? {} : { BRIGHT: 1 },
    uniforms: { source: texture(i), pixel: { value: new THREE.Vector2() } },
  }));
  materials.push(new THREE.ShaderMaterial({
    vertexShader, fragmentShader: composite, depthTest: false, depthWrite: false,
    uniforms: { source: texture(0), nearGlow: texture(1), midGlow: texture(2), farGlow: texture(3) },
  }));
  const quad = new THREE.Mesh(geometry, materials[0]);
  quad.frustumCulled = false;
  const size = new THREE.Vector2();
  function resize() {
    renderer.getDrawingBufferSize(size);
    targets[0].setSize(size.x, size.y);
    for (let i = 1; i < targets.length; i++) {
      const scale = 2 << i;
      targets[i].setSize(Math.ceil(size.x / scale), Math.ceil(size.y / scale));
      const step = i === 1 ? 1 : 1.25;
      materials[i - 1].uniforms.pixel.value.set(step / targets[i - 1].width, step / targets[i - 1].height);
    }
  }
  function render(scene, eye) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(targets[0]);
    renderer.render(scene, eye);
    renderer.autoClear = false;
    for (let i = 0; i < materials.length; i++) {
      quad.material = materials[i];
      renderer.setRenderTarget(targets[i + 1] ?? null);
      renderer.render(quad, camera);
    }
    renderer.autoClear = autoClear;
  }
  return { resize, render, targets, materials, sceneTarget: targets[0] };
}
