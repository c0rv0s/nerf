import * as THREE from 'three';
import { Relief } from './relief.js';

const tau = 2*Math.PI;

// Basalt organ pipes rise out of the existing walkable scree. The gaps line
// up with the recovery pads, vines, waterfall and east skybridge.
export function basaltCrags(scene,world,collider) {
  const pillars = Relief.solids();
  const channels = [];
  const edges = [
    [0,[[-30,10],[8,24],[90,14]],[-58,55]],
    [1,[[-29,17],[-62,26]],[18,61]],
    [2,[[0,18],[-34,11]],[-54,42]],
    [3,[[28,18],[-38,9]],[-65,4]],
  ];
  const cut=(m,r,h,seed)=>{
    m.at(0,0,0,seed).turn([[0,-.25,0x311d30],[r*1.2,-.25,0x311d30],[r, h*.41,0x472636],
      [r*.83,h*.74,0x36213a],[r*.73,h*.92,0x49283d],[r*.51,h-.42,0x73373f],
      [r*.4,h,0x422438],[0,h]],6);
  };
  for (const [k,gaps,vents] of edges) {
    const edge=pillars.at(0,0,0,k*tau/4);
    const clear=u=>gaps.every(([at,r])=>Math.abs(u-at)>r);
    for(let i=0;i<22;i++){
      const u=(i-10.5)*7.78, phase=i*7.4+k*67.4;
      if(!clear(u))continue;
      const dist=Math.min(...vents.map(v=>Math.abs(u-v)));
      const crest=5*Math.sin(phase)+7*Math.cos(phase*.53)+13*Math.max(0,Math.abs(u)/20-3);
      const r=7.05+1.07*Math.sin(phase*.65);
      cut(edge.at(u,0,83+Math.sin(phase)),r*1.36,dist<6?62:65+crest,phase);
      if(dist<6)continue;
      cut(edge.at(u+1,0,90),r,54+crest,phase*.77);
      cut(edge.at(u-1,0,96),r*.78,37+crest*.7,phase*1.22);
      cut(edge.at(u+2,0,102),r*.7,23+crest*.67,phase*3.11);
    }
    for(const u of vents){
      cut(edge.at(u,0,90),7.1,61.2,u);
      for(const sign of [-1,1]) {
        cut(edge.at(u+sign*6.4,0,92),5.24,66+sign*5+Math.sin(u)*4,u);
        cut(edge.at(u+sign*5.8,0,103),4.82,30+8*sign,u*3);
      }
      channels.push([k,u]);
    }
  }
  const stone=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87});
  stone.userData.basalt=true;
  const m=pillars.mount(scene,'Olympus columnar basalt',stone);
  pillars.collide(world,m,collider);
  return channels;
}

function pumice() {
  let seed=42004;
  const bytes=new Uint8Array(256*256);
  for(let i=0;i<bytes.length;i++)bytes[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24;
  const noise=new THREE.DataTexture(bytes,256,256,THREE.RedFormat);
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  noise.magFilter=THREE.LinearFilter;
  noise.minFilter=THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps=true;
  noise.needsUpdate=true;
  return noise;
}

function cascades(scene,channels,clock,impact,noise) {
  const pos=[],uv=[],indices=[];
  const streams=channels.concat([[1,-13.4,true],[3,13.4,true]]);
  for(const [k,u,inside] of streams){
    const a=k*tau/4;
    for(let j=0;j<=32;j++){
      const t=j/32, h=inside?40-40.22*t:61.2-62*t;
      const z=inside ? 53.79-1.39*(1-Math.exp(-t*22))-1.2*t*t :
        89+8*(1-Math.exp(-t*15))+4*t+14*t**5;
      for(const sign of [-1,1]){
        const x=inside?u+.12*Math.sin(14*t)+sign*(1.81-.39*t+.36*Math.sin(t*8)):
          u+Math.sin(t*6+u)*.78+sign*(3.25+1.28*Math.cos(9*t+u)+t**2*1.98);
        const id=pos.length/3;
        pos.push(z*Math.sin(a)+x*Math.cos(a), h, z*Math.cos(a)-x*Math.sin(a));
        uv.push(sign,t+u);
        if(j>0&&sign===1)indices.push(id-3,id-1,id,id-3,id,id-2);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,noise:{value:noise},impact},
    side:THREE.DoubleSide,
    vertexShader:`
      varying vec2 stream;
      void main() {
        stream=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D noise;
      uniform float clock;
      uniform vec4 impact;
      varying vec2 stream;
      void main() {
        vec2 v=vec2(stream.x,stream.y-clock*.28);
        float n=texture2D(noise, v*vec2(.021,.032)).r;
        float vein=texture2D(noise, v*vec2(.069,.16)+n*.009).r;
        float heat=1.-.96*pow(abs(stream.x),3.);
        float core=clamp(.42*vein+.65*n+.4*heat-.17,0.,1.);
        vec3 red=mix(vec3(.16,.005,.012),vec3(3.,.12,.007),smoothstep(.27,.71,core));
        gl_FragColor=vec4(mix(red,vec3(6.,2.7,.12),pow(core,4.))*(1.+.55*exp(-3.*impact.w)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Molten spillways';
  scene.add(mesh);
}


const peaks=[[-286,232,218,150],[236,254,192,137],[-274,-227,179,132],[179,-324,242,120]];

function volcanoes(scene,clock,impact,noise) {
  const mountains=new Relief();
  const colors=[0x472034,0x2d1830,0x6b2d3c,0x381a2e,0x572134,0x341529].map(c=>new THREE.Color(c));
  // Wind-eroded ridges converge on a broken, incandescent crater.
  for(const [x,z,h,r] of peaks) {
    const m=mountains.at(x,-5,z);
    const steps=56;
    const slope=(i,k)=>{
      const a=tau*i/steps;
      const t=k/8;
      const ridge=Math.sin(11*a)+.43*Math.sin(25*a+3*t)+.68*Math.sin(7*a);
      const bend=a+.085*Math.sin(t*6+Math.sin(a*4))*t;
      const d=r*(.23+.9*(1-t)**1.44+ridge*(.065-.044*t)+.05*Math.sin(a*4));
      const y=h*t+ridge*3.3+Math.sin(a*4+t*8)*4;
      return [d*Math.sin(bend),y,d*Math.cos(bend)];
    };
    for(let i=0;i<steps;i++) {
      for(let k=0;k<8;k++){
        const a=slope(i,k),b=slope(i+1,k),c=slope(i+1,k+1),d=slope(i,k+1);
        const heat=(k/8)**6;
        const light=.84+.32*Math.cos(i*.9);
        const side=colors[i%6].clone().multiplyScalar(light);
        side.r+=heat*(.28+.36*Math.sin(i)**2);
        m.face(side,a,b,c);
        m.face(side.multiplyScalar(.73),a,c,d);
        if(i%7===1 || (i%5===0&&k>4)){
          const f=(p,q,t)=>[1.035*(p[0]+t*(q[0]-p[0])),p[1]+t*(q[1]-p[1])+1.6,1.035*(p[2]+t*(q[2]-p[2]))];
          const s=.46+.24*Math.sin(k*1.92+i);
          const u=.46+.24*Math.sin((k+1)*1.92+i);
          const w=.2+.066*Math.cos(k+i);
          const lava=new THREE.Color(1.6+heat*3,.065+.32*heat,.009);
          m.face(lava,f(a,b,s-w),f(a,b,s+w),f(d,c,u+.17),f(d,c,u-.17));
        }
        if(k===7) {
          const e=[d[0]*.79,h+4,d[2]*.79],j=[c[0]*.79,h+4,c[2]*.79];
          m.face(new THREE.Color(3,.22,.03),d,c,j,e);
          m.face(new THREE.Color(5,.68,.04),e,j,[0,h+3,0]);
        }
      }
    }
  }
  const mat=new THREE.MeshBasicMaterial({fog:false,vertexColors:true,side:THREE.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.uniforms.clock=clock;
    s.uniforms.impact=impact;
    s.uniforms.stone=noise;
    s.vertexShader='varying vec3 volcano;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvolcano=position;');
    s.fragmentShader='varying vec3 volcano; uniform sampler2D stone; uniform float clock; uniform vec4 impact;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
       vec2 st=vec2(volcano.x*.55+volcano.z*.89,volcano.y+volcano.z*.3);
       float burn=smoothstep(.7,1.,diffuseColor.r);
       st.y+=burn*clock*23.;
       float ridge=texture2D(stone,st*.007).r*.42+texture2D(stone,st*.001).r*.65;
       float vent=1.-smoothstep(.0,2.8,impact.w);
       diffuseColor.rgb*=.62+.73*ridge+burn*(.75*ridge+.27*vent);
       diffuseColor.rgb+=vec3(.19,.041,.012)*exp(-volcano.y*.032);
       diffuseColor.rgb+=vec3(.022,.012,.027);
       `);
  };
  mat.stone=noise;
  mountains.mount(scene,'Smoking cones',mat);
}

function eruption(scene,clock,impact,noise) {
  const pos=[],seeds=[],uv=[],index=[];
  for(const [x,z,h] of peaks) {
    for(let j=0;j<90;j++) {
      const start=pos.length/3;
      for(const p of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        pos.push(x,h-5,z);
        seeds.push(j,Math.sin(j*21+x)*.5+.5,Math.sin(j*77+z)*.5+.5);
        uv.push(...p);
      }
      index.push(start,start+1,start+2,start,start+2,start+3);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock,impact,noise:{value:noise}},
    vertexShader:`
      attribute vec3 seed;
      uniform float clock;
      uniform vec4 impact;
      varying vec2 xy;
      varying vec3 ash;
      void main() {
        xy=uv;
        float smoke=step(seed.x,17.5);
        float burst=.5+.5*cos(clock*.55+position.x);
        float thrust=burst*burst+.65*exp(-impact.w);
        float t=fract(clock*mix(.37+.13*seed.y,.09,smoke)+seed.z);
        float a=seed.x*5.2;
        vec3 v=vec3(cos(a),0.,sin(a))*(8.+t*seed.y*97.);
        v.y=(t*(1.-t)*4.)*(33.+68.*seed.z+39.*thrust)-t*t*63.;
        vec3 cloud=vec3(14.*cos(a)+t*t*139.,t*149.+12.,17.*sin(a)+t*t*26.);
        vec4 p=modelViewMatrix*vec4(position+mix(v,cloud,smoke),1.);
        vec2 size=mix(vec2(.68,1.76)*(1.+seed.y+thrust),vec2(34.+32.*t),smoke);
        p.xy+=uv*size;
        ash=vec3(t,seed.y,smoke);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 xy;
      varying vec3 ash;
      uniform sampler2D noise;
      uniform float clock;
      void main() {
        float r=dot(xy,xy);
        if(r>1.)discard;
        float t=ash.x;
        vec2 p=xy*.018+vec2(ash.y,-t*.025);
        float n=texture2D(noise,p).r*.61+.39*texture2D(noise,p*4.).r;
        float heat=pow(1.-t,5.)*(1.3-.75*n);
        vec3 smoke=mix(vec3(.056,.018,.047),vec3(3.9,.29,.025),heat*heat)*(.56+n);
        float fade=smoothstep(.0,.16,t+.02)*(1.-smoothstep(.36,1.,t))*.84;
        gl_FragColor=mix(vec4(6.,.26+2.*(1.-r),.08,1.-r),
          vec4(smoke,fade*(1.-smoothstep(.12,1.,r+.64*n-.25))),ash.z);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const clouds=new THREE.Mesh(geo,mat);
  clouds.frustumCulled=false;
  clouds.name='Volcanic ash and cinders';
  scene.add(clouds);
}

export function caldera(scene,world,channels,clock,impact) {
  const noise=pumice();
  const lake=scene.getObjectByName('Olympus magma lake').material;
  const outlines=world.lavaZones.filter(zone=>zone.hades).map(({points})=>
    new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z))));
  const pools=new THREE.Mesh(new THREE.ShapeGeometry(outlines),lake);
  pools.name='Fires of Hades';
  pools.rotation.x=-Math.PI/2;
  pools.position.y=.13;
  scene.add(pools);
  lake.onBeforeCompile=s=>{
    s.uniforms.t=clock;
    s.uniforms.stone=noise;
    s.vertexShader='varying vec2 bed;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbed=position.xy*(modelMatrix[3].y>0.?4.:1.);');
    s.fragmentShader='varying vec2 bed; uniform float t; uniform sampler2D stone;\n'+s.fragmentShader.replace(
      '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        vec2 scroll=t*vec2(.0006,-.00025);
        float flow=texture2D(stone,bed*.00023+scroll).r;
        float crust=texture2D(stone,bed*.00047+.007*flow-scroll).r;
        float strata=texture2D(stone,bed*.0023+.003*crust+scroll).r;
        float heat=.52*flow+.34*crust+.19*strata;
        vec3 lava=mix(vec3(.073,.008,.026),vec3(.33,.024,.008),smoothstep(.28,.56,heat));
        lava+=vec3(1.94,.27,.004)*smoothstep(.53,.71,heat)+vec3(2.,1.16,.07)*smoothstep(.67,.885,heat);
        totalEmissiveRadiance=totalEmissiveRadiance*.33+lava;
        diffuseColor.rgb*=.25;
      `);
  };
  cascades(scene,channels,clock,impact,noise);
  volcanoes(scene,clock,impact,noise);
  eruption(scene,clock,impact,noise);
}
