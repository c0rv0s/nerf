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
  #ifdef CONTACT
    uniform sampler2D depthMap;
    uniform vec4 frustum;
    float viewDistance(vec2 uv) {
      float d = texture2D(depthMap, uv).x;
      return frustum.z / (frustum.w - d);
    }
    // Opposite samples cancel on a flat surface, including inclined ramps.
    float pocket(vec2 axis, vec3 eye, float radius) {
      vec2 offset = radius * axis / (eye.z * frustum.xy);
      vec2 a = vUv - offset, b = vUv + offset;
      vec3 left  = vec3((a - .5) * frustum.xy, 1.) * viewDistance(a) - eye;
      vec3 right = vec3((b - .5) * frustum.xy, 1.) * viewDistance(b) - eye;
      vec2 len = vec2(length(left), length(right));
      float weight = 1. - smoothstep(.6, 1.65, max(len.x,len.y));
      float cavity = -left.z / max(len.x,.003) - right.z / max(len.y,.003);
      return weight * clamp(cavity-.047, 0., 1.);
    }
    float occlusion() {
      float z = viewDistance(vUv);
      vec3 eye = vec3((vUv - .5) * frustum.xy, 1.) * z;
      float r = min(.62, z * .042);
      float shade = pocket(vec2(1.,0.),eye,r) + pocket(vec2(0.,1.),eye,r)
                  + pocket(vec2(.707,.707),eye,r) + pocket(vec2(.707,-.707),eye,r);
      r *= .34;
      shade += pocket(vec2(.924,.383),eye,r) + pocket(vec2(-.383,.924),eye,r)
             + pocket(vec2(.383,.924),eye,r) + pocket(vec2(.924,-.383),eye,r);
      return shade * .118 * smoothstep(.58,1.4,z) * (1. - smoothstep(29.,72.,z));
    }
  #endif
  void main() {
    vec3 c = texture2D(source, vUv).rgb;
    #ifdef CONTACT
      c *= 1. - vec3(.78, .72, .62) * occlusion();
    #endif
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
    uniforms: { depthMap: { value: null }, frustum: { value: new THREE.Vector4() },
      source: texture(0), nearGlow: texture(1), midGlow: texture(2), farGlow: texture(3) },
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
  const compositePass = materials.at(-1);
  function contacts(enabled) {
    const target = targets[0];
    if (enabled === !!target.depthTexture) return;
    target.dispose();
    target.depthTexture = enabled ? new THREE.DepthTexture(target.width, target.height) : null;
    target.resolveDepthBuffer = enabled;
    compositePass.defines = enabled ? { CONTACT: 1 } : {};
    compositePass.uniforms.depthMap.value = target.depthTexture;
    compositePass.needsUpdate = true;
  }
  function render(scene, eye) {
    if (targets[0].depthTexture) {
      const { near, far, projectionMatrix: { elements: m } } = eye;
      const f = far / (far - near);
      compositePass.uniforms.frustum.value.set(2/m[0],2/m[5],near*f,f);
    }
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
  return { resize, render, contacts, targets, materials, sceneTarget: targets[0] };
}
