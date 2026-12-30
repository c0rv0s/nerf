import * as THREE from 'three';
import { Relief } from './relief.js';
import { rosette } from './olympus-legends.js';

const half=Math.PI/2, tau=4*half;
const gold=0xffbc42, shine=0xffe09e, bronze=0xb2561b, iron=0x432032, dark=0x171126;
const wine=0xad1234, lapis=0x153b83;
const fire=new THREE.Color(6,.7,.046), hot=new THREE.Color(5.8,2,.08);
const ice=new THREE.Color(.23,2.63,5.85);

function forge({scene,trim,solid},metal) {
  const mount=trim.at(-44,64.69,0),base=solid.at(-44,64.69,0);
  // The anvil hangs above the Hyper pickup, clear of the skating lane.
  base.slab(dark,[[-2.25,0],[-2,.49],[-.78,.72],[-.59,1.36],[-2.44,1.62],[-2.44,2.47],
    [4.34,2.47],[2.43,1.69],[.96,1.49],[.73,.87],[1.99,.5],[2.25,0]],0,2.95,iron);
  mount.box(bronze,0,-.07,0,4.77,.31,3.22);
  mount.box(gold,.23,2.21,0,5.46,.21,3.02);
  mount.box(fire,0,2.59,0,6.17,.23,1.71);
  mount.box(hot,0,2.6,0,6.31,.096,1.82);
  for(const s of [-1,1]){
    rosette(mount.at(0,1.13,1.5*s,s<0?Math.PI:0),.71,hot);
    for(const x of [-1.83,1.83]){
      base.rod(bronze,[x,0,s*1.45],[x*1.8,8.73,s*3.94],.126,.11);
      mount.rod(gold,[x*1.71,7.98,s*3.72],[x*1.8,8.71,s*3.94],.27,.37);
    }
  }
  const tool=new Relief();
  tool.turn([[0,0,dark],[1.31,0,bronze],[1.43,.25,gold],[1.39,.48,iron],[1.37,2.04,bronze],
    [1.42,2.26,gold],[1.41,2.47,bronze],[.47,2.75,dark],[.39,6.14]],8);
  for(let k=0;k<4;k++){
    const edge=tool.at(0,1.24,0,k*half);
    edge.box(wine,0,0,1.31,1.55,1.42,.17);
    edge.slab(gold,[[-.52,0],[0,-.63],[.52,0],[0,.63]],1.44,.19);
    edge.slab(fire,[[-.26,0],[0,-.37],[.26,0],[0,.37]],1.56,.13);
  }
  const hammer=tool.mount(scene,'Hammer of the gods',metal);
  const sparks=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.11),
    new THREE.MeshBasicMaterial({color:0xffab3d,toneMapped:false}),39);
  sparks.name='Sparks from the anvil';
  sparks.boundingSphere=new THREE.Sphere(new THREE.Vector3(-44,67.4,0),13);
  scene.add(sparks);
  const mat=new THREE.Matrix4();
  return (t,surge)=>{
    const phase=t%2.6;
    const fall=THREE.MathUtils.smoothstep(phase,2.26,2.6);
    const rise=THREE.MathUtils.smoothstep(phase,.12,1.97);
    hammer.position.set(-44,67.4+2.76*(rise-fall),0);
    sparks.visible=phase<.87;
    if(sparks.visible){
      for(let j=0;j<sparks.count;j++){
        const a=j*2.4;
        const r=(1.08+phase*(4+j%6))*(1+surge*.17);
        const y=67.43+phase*(2.51+j%7-12.4*phase);
        const scale=Math.max(0,1.32-1.69*phase);
        sparks.setMatrixAt(j,mat.makeScale(scale,scale*2,scale).setPosition(-44+Math.sin(a)*r,y,Math.cos(a)*r));
      }
      sparks.instanceMatrix.needsUpdate=true;
    }
  };
}

function chapel({world,scene,trim,solid},metal) {
  const hub=trim.at(44,67.48,0);
  const frame=solid.at(44,67.48,0);
  frame.turn([[0,3.82,gold],[1,3.82,dark],[.86,4.63,bronze],[1.81,5.1,gold],[2.6,5.59,lapis],
    [3.62,5.88,bronze],[3.76,6,dark],[0,6]],16);
  hub.at(0,5.45,0).ring(ice,2.42,.15,.29,24);
  const core=new THREE.Mesh(new THREE.IcosahedronGeometry(1.34,1),
    new THREE.MeshStandardMaterial({color:0x358fe4,emissive:0x15bfff,emissiveIntensity:1.1,flatShading:true}));
  core.name='Heart of the storm';
  core.position.set(44,67.48,0);
  scene.add(core);
  world.colliders.push({type:'sphere',radius:1.34,center:core.position.clone()});
  const orbit=new Relief(), bolts=new Relief();
  orbit.at(0,0,0,0,.56).ring(gold,2.79,.24,.26,28);
  orbit.at(0,0,0,0,-.74).ring(bronze,2.46,.16,.19,28);
  orbit.ring(shine,1.98,.12,.14,22);
  for(let i=0;i<6;i++){
    const a=i*tau/6;
    const prong=hub.at(0,0,0,a);
    prong.at(0,0,4.34).turn([[0,-.87,ice],[.27,0,bronze],[.55,.35,gold],[.46,1.02,lapis],
      [.22,1.24,bronze],[.16,5.31,gold],[.76,5.76,dark],[.74,5.96]],8);
    const bolt=bolts.at(0,0,0,a);
    for(let j=0;j<10;j++){
      bolt.rod(ice,[0,0,1+j*.33],[0,0,1+(j+1)*.33],.085,.085,4);
    }
    const tip=orbit.at(0,0,0,0,.56).at(0,0,0,a);
    tip.slab(gold,[[-.22,0],[.48,.99],[.09,.09],[.38,.06],[-.48,-1],[.19,-.09]],2.84,.31,bronze);
  }
  const rings=orbit.mount(scene,'Thunder rings',metal);
  rings.position.copy(core.position);
  const clock={value:0};
  const lightning=new THREE.MeshBasicMaterial({vertexColors:true});
  lightning.onBeforeCompile=s=>{
    s.uniforms.tick=clock;
    s.vertexShader='uniform float tick;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float r=length(position.xz);
      float j=floor((r-1.)/.33+.5);
      float k=floor(tick*12.)+j*15.937+floor(3.5+atan(position.x,position.z)*.95493);
      float fade=sin(j*.314159);
      transformed.y+=fade*(sin(k)*.48+cos(25.*k)*.36);
      transformed.xz+=fade*vec2(.33*sin(k*5.08),.24*sin(k*3.3));`);
  };
  const arcs=bolts.mount(scene,'Chapel lightning',lightning);
  arcs.position.copy(core.position);
  return (t,surge)=>{
    clock.value=t;
    core.rotation.set(t*.27,t*.52,t*.13);
    core.material.emissiveIntensity=1.49+.41*Math.sin(t*5.65)+surge;
    rings.rotation.y=t*.79;
    arcs.material.color.setScalar(1+surge+.21*Math.sin(t*6));
  };
}

export function relics(hall,metal) {
  const hammer=forge(hall,metal),storm=chapel(hall,metal);
  const {world}=hall;
  world.anim.push((dt,t)=>{
    const surge=world.crowdEnergy.value;
    hammer(t,surge);
    storm(t,surge);
  });
  hammer(0,0);
  storm(0,0);
}
