import * as THREE from 'three';
import { Relief } from './relief.js';

const tau=2*Math.PI;
const coal=0x171933, cast=0x22384c, green=0x166577, rust=0x783832, brass=0xc17937;
const furnace=new THREE.Color(3.95,.78,.11), warm=new THREE.Color(2.86,1.34,.28);
const ice=new THREE.Color(.14,2.7,2.43);

function stack(m,h,color) {
  m.turn([[3.26,0,coal],[2.42,h*.26,color],[1.66,h-4.85,coal],[1.93,h-4.21,brass],
    [1.93,h-3.82,color],[1.78,h-3.67,coal],[1.86,h-1.23,brass],[2.26,h-.96,coal],
    [2.29,h-.24,furnace],[2.14,h,brass],[1.65,h,coal],[0,h-2]],8);
}

function boilerHouse(m,k,h,steam) {
  const body=k%2?cast:rust;
  m.turn([[10,-72,coal],[8,h-21,body],[8,h-6,coal],[8.75,h-5,brass],[8.8,h-4.4,cast],
    [8.55,h-.62,brass],[8.79,h,coal],[0,h]],10);
  // Lantern windows in the curved casting.
  for(let j=-3;j<=3;j++) {
    const wall=m.at(0,h,0,(j+.5)*tau/10);
    const light=k%3===1?ice:furnace;
    for(const offset of [-1.04,1.04]) {
      const p=wall.at(offset,0,7.64);
      p.face(light,[-.68,-17,0],[.68,-17,0],[.68,-8.34,0],[0,-7.12,0],[-.68,-8.34,0]);
    }
    wall.box(coal,0,-10.9,7.81,4.93,.49,.32);
    wall.box(brass,2.39,-11.62,7.78,.36,13.6,.49);
    wall.box(warm,0,-2.28,8.16,3.67,.79,.28);
  }
  if(k%3===0){
    m.at(0,h,0).turn([[7,0,green],[6.93,2,green],[4.9,5.7,green],[2.29,7.54,brass],
      [1,8.86,coal],[1.6,9.81,warm],[1.59,12.41,brass],[2.2,12.53,coal],[.29,17,brass],[0,22]],12);
    for(let i=0;i<10;i++){
      const spoke=m.at(0,h,0,i*tau/10);
      spoke.rod(brass,[0,1.91,6.9],[0,5.79,4.83],.12,.17,4);
      spoke.rod(brass,[0,5.79,4.83],[0,8.54,1.31],.17,.12,4);
    }
  }else{
    for(let i=-1;i<=1;i++){
      const height=13+((k*3+i*5+40)%12);
      const flue=m.at(4.63*i,h,i===0?-2.8:1.3);
      stack(flue,height,body);
      if(i!==0)steam(flue,height,1);
    }
  }
}

function viaduct(m,p,q,h) {
  const dx=q[0]-p[0],dz=q[1]-p[1];
  const span=Math.hypot(dx,dz);
  const arch=m.at(p[0],h,p[1],Math.atan2(-dz,dx));
  arch.box(cast,span/2,-.7,0,span,1.4,4.36);
  arch.box(brass,span/2,-1.49,0,span,.37,4.45);
  arch.box(coal,span/2,-7,0,span,.76,2.3);
  for(let i=0;i<8;i++){
    const x=i*span/8;
    arch.rod(rust,[x,-1.27,0],[x+span/16,-7,0],.49,.49,4);
    arch.rod(rust,[x+span/16,-7,0],[x+span/8,-1.27,0],.49,.49,4);
    arch.box(warm,x,-.72,2.19,1.79,.48,.26);
  }
  for(let i=0;i<14;i++){
    const sag=t=>-Math.sin(Math.PI*t)*span*.142-7;
    arch.rod(coal,[span*i/14,sag(i/14),0],[span*(i+1)/14,sag((i+1)/14),0],.176,.176,4);
  }
}

function district(city,steam){
  // Keep the 105 m and 139 m flight paths clear.
  for(let i=0;i<43;i++){
    const a=tau*i/43;
    const r=197+24*Math.sin(i*17.02);
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    const m=city.at(x,0,z,a+Math.PI);
    const h=14+51*(.5+.5*Math.cos(4.26*i))+13*Math.cos(i*1.27);
    const roof=i%3?cast:green;
    const windows=[furnace,0xfbba71,0x91d6df,0xff8f3d,warm][i%5];
    m.turn([[18,-76,coal],[12,h-23,cast],[11,h-4,coal],[13,h-1,brass],[12,h,roof],
      [7,h+6,cast],[7,h+12,coal],[7.7,h+14,brass],[4,h+14.6,roof],[0,h+(i%3?19:31)]],8);
    for(let j=0;j<5;j++){
      const band=m.at(0,h,0,(j-1.5)*tau/8);
      if(i%3===0) {
        for(const off of [-2.4,0,2.4])band.face(windows,[off-.66,-18,10.96],[off+.66,-18,10.96],
          [off+.66,-9,10.96],[off,-7.35,10.96],[off-.66,-9,10.96]);
      }else{
        for(let n=0;n<(i%2?2:3);n++){
          const y=-9-5*n;
          band.face(windows,[-3.33,y,10.97],[3.33,y,10.97],[3.33,y+1.54,10.97],[-3.33,y+1.54,10.97]);
        }
      }
      band.face(i%2?0xca5722:0x367d90,[-1.73,-48,12.74],[1.73,-48,12.74],[1.73,-26,11.56],[-1.73,-26,11.56]);
    }
    if(i%2===0)stack(m.at(8,h-21,5),32+(i%7)*3.8,rust);
    if(i%3===0) m.box(cast,-13,h*.25,0,17,h*1.19,16);
  }
  const points=[];
  for(let k=0;k<12;k++){
    // Leave a berth between the south boilers.
    const a=k===0?.415:k===11?-.415:tau*(k+.5)/12;
    const r=80+Math.sin(k*32.78)*4;
    const x=r*Math.sin(a), z=r*Math.cos(a), h=4+Math.cos(k*4.31)*10;
    points.push([x,z,h]);
    boilerHouse(city.at(x,0,z,a+Math.PI),k,h,steam);
  }
  for(let j=0;j<12;j++){
    const from=points[j], to=points[(j+1)%12];
    if(j===11 || j%3===1)continue;
    viaduct(city,from,to,Math.min(from[2],to[2])-4.33);
  }
}

// Billboards share a single simulation clock and draw. Small vents exhaust
// when the bridge leaves its detent, the high stacks run continuously.
function exhaust(scene,sources,world) {
  const xyz=[],uv=[],rate=[],index=[];
  for(const [x,y,z,size,jet=-1] of sources){
    for(let n=0;n<8;n++){
      const j=xyz.length/3;
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        xyz.push(x,y,z);
        uv.push(u,v);
        rate.push(size,n/8+x*.19,jet);
      }
      index.push(j,j+1,j+2,j,j+2,j+3);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('rate',new THREE.Float32BufferAttribute(rate,3));
  geometry.setIndex(index);
  const bursts=new THREE.Vector4();
  const uniforms={clock:{value:0},release:{value:0},bursts:{value:bursts}};
  const smoke=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`
      uniform float clock, release;
      uniform vec4 bursts;
      attribute vec3 rate;
      varying vec2 pt;
      varying float alpha, phase;
      void main() {
        bool jet=rate.z>-.5;
        float small=1.-step(.5,rate.x);
        float pulse=jet?bursts[int(rate.z)]:release;
        float t=fract(clock*(.19+.39*small)+rate.y);
        vec3 drift=vec3(11.*t*t+1.13*t*sin(7.*rate.y+t*8.),23.*t,3.3*t);
        if(jet)drift=vec3(-.29*position.x,34.,-.29*position.z)*t;
        vec3 p=position+rate.x*drift;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xy+=uv*rate.x*(2.83+t*5.3);
        gl_Position=projectionMatrix*eye;
        pt=uv;
        phase=t;
        alpha=(1.-.99*t)*mix(.28,.47*pulse,small);
        if(alpha<.002)gl_Position=vec4(0.,0.,3.,1.);
      }`,
    fragmentShader:`
      varying vec2 pt;
      varying float alpha, phase;
      void main(){
        vec2 p=pt+.085*sin(7.9*pt.yx+phase*6.);
        float d=1.-smoothstep(.1,.93,dot(p,p));
        vec3 c=mix(vec3(.98,.62,.36),vec3(.42,.6,.74),smoothstep(0.,.27,phase));
        gl_FragColor=vec4(c,d*alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  smoke.name='Stack steam';
  smoke.frustumCulled=false;
  scene.add(smoke);
  return (t,pose)=>{
    uniforms.clock.value=t;
    const shift=pose.moving ? Math.max(0,pose.seconds-10.5)*.65 : 0;
    uniforms.release.value=Math.max(shift,world.crowdEnergy.value);
    for(let i=0;i<world.jumpPads.length;i++)bursts.setComponent(i,world.jumpPads[i].burst);
  };
}

export function foundry(scene,vents,world){
  const city=new Relief();
  const sources=vents.slice();
  for(const [index,pad] of world.jumpPads.entries())sources.push([pad.x,.16,pad.z,.135,index]);
  district(city,(pipe,h,size)=>{
    const p=new THREE.Vector3(0,h,0).applyMatrix4(pipe.frame);
    sources.push([p.x,p.y,p.z,size]);
  });
  const finish=new THREE.MeshLambertMaterial({vertexColors:true});
  const mesh=city.mount(scene,'The foundry district',finish);
  mesh.receiveShadow=false;
  return exhaust(scene,sources,world);
}
