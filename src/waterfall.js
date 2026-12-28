import * as THREE from 'three';

// Accelerate the foam down the sheet, then spread the landing out into rings.
export function cascade(scene, world, time, x, z, width, height, bottom, top, flow, alongX) {
  const uniforms = {
    clock: time, span:{ value:width }, drop:{ value:height }, flow:{ value:flow },
    haze:{ value:scene.fog?.color ?? new THREE.Color(0xbcecff) },
    range:{ value:new THREE.Vector2(scene.fog?.near ?? 75,scene.fog?.far ?? 230) },
  };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width,height,28,32),
    new THREE.ShaderMaterial({
      uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
      vertexShader:`
        varying vec2 st;
        varying float depth;
        uniform float clock, span, flow;
        void main(){
          st = uv;
          vec3 p = position;
          float y = 1.-st.y;
          p.z += flow * .44 * (1.-exp(-12.*y));
          p.z += smoothstep(0.,.18,y)*(.09*sin(p.x*5.+clock*1.9)+.053*sin(7.*p.x+clock));
          p.x *= 1.+y*.018*sin(y*7.+clock*2.);
          vec4 eye = modelViewMatrix * vec4(p,1.);
          depth = -eye.z;
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader:`
        uniform float clock, span, drop;
        uniform vec2 range;
        uniform vec3 haze;
        varying vec2 st;
        varying float depth;
        void main(){
          float x = st.x * span, y = (1.-st.y) * drop;
          float t = sqrt(.06+.20387*y)-clock;
          float edge = min(st.x,1.-st.x)*span;
          float sway = .23*sin(t*8.+x*2.4)+.27*sin(t*4.+x*5.3);
          float ribbons = .5+.5*sin(7.4*x+sway+sin(x*3.6));
          float glint = .5+.5*sin(x*18.+t*1.4+.6*sin(t*11.));
          float stream = (1.-smoothstep(.02,.42,fwidth(x))) * smoothstep(.68,1.,glint);
          float fleck = smoothstep(.57,.98,.5+.5*sin(t*15.+sin(x*3.)+x*7.));
          float foam = .45*stream*fleck+.26*ribbons+.48*stream*ribbons;
          foam += 1.-smoothstep(.12,.44,y);
          foam += 1.-smoothstep(.32,1.1,st.y*drop+.19*sway-.22*ribbons);
          foam += (1.-smoothstep(.0,.25,edge))*.7;
          vec3 c = mix(vec3(.018,.38,.78),vec3(.025,.87,1.12),ribbons);
          c = mix(c,vec3(1.46,2.,2.4),clamp(foam,0.,1.));
          float alpha = (.38+.52*foam)*smoothstep(.0,.15,edge+.06*sway);
          gl_FragColor = vec4(mix(c,haze,smoothstep(range.x,range.y,depth)),min(.96,alpha));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  sheet.name = 'Spillway';
  sheet.position.set(x,(bottom+top)/2,z);
  if (alongX) sheet.rotation.y = Math.PI/2;
  sheet.raycast = () => {};
  scene.add(sheet);
  const splash = new THREE.Mesh(new THREE.PlaneGeometry(width+3.8,5.1),new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:`
      varying vec2 st;
      void main(){ st=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec2 st;
      uniform float span, clock;
      void main(){
        vec2 p = vec2(max(0.,abs(st.x)-span*.43), st.y);
        float r = length(p);
        float foam = 1.-smoothstep(.22,.74,r+.12*sin(10.*st.x+clock*3.)+.14*sin(7.*st.x-clock*4.));
        float ring = smoothstep(.65,.96,sin(r*10.-clock*6.+sin(st.x*4.-clock)*.8));
        float fade = 1.-smoothstep(.39,2.13,r);
        gl_FragColor = vec4(.88,1.61,2.,(.18+.36*ring+.45*foam)*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  splash.name = 'Whitewater';
  splash.rotation.order='YXZ';
  splash.rotation.set(-Math.PI/2,alongX ? Math.PI/2 : 0,0);
  splash.position.set(x + (alongX ? .44*flow : 0), bottom+.069, z + (alongX ? 0 : .44*flow));
  splash.raycast = () => {};
  scene.add(splash);
  const count = Math.ceil(9*width);
  const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),
    new THREE.MeshBasicMaterial({ color:0xcaf7ff, transparent:true, opacity:.78, depthWrite:false }),count);
  spray.name = 'Water spray';
  spray.position.copy(splash.position);
  if (alongX) spray.rotation.y=Math.PI/2;
  spray.boundingSphere = new THREE.Sphere(new THREE.Vector3(),width*.5+3.1);
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix = new THREE.Matrix4();
  const drops = Array.from({ length:count }, (_,i) => ({
    x:(Math.random()-.5)*width, drift:Math.random()*1.44-.72, z:Math.random()*2.8-1.4+.24*flow,
    phase:i/count, rate:.82+Math.random()*.66, high:.35+Math.random()*.86, size:.046+Math.random()*.12,
  }));
  world.anim.push((dt,t) => {
    for (let i=0;i<drops.length;i++) {
      const d=drops[i], k=(d.phase+t*d.rate)%1;
      const s=d.size*(1-k)*(1+.34*Math.sin(Math.PI*k));
      matrix.makeScale(s,s*(.65+Math.abs(1-2*k)),s);
      matrix.setPosition(d.x+d.drift*k,4*d.high*k*(1-k),d.z*k);
      spray.setMatrixAt(i,matrix);
    }
    spray.instanceMatrix.needsUpdate=true;
  });
  scene.add(spray);
  (world.cascades ||= []).push({ x,z,bottom,top,width });
}
