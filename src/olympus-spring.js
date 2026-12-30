import * as THREE from 'three';
import { Relief } from './relief.js';
import { rosette } from './olympus-legends.js';

const pi=Math.PI, half=pi/2;
const gold=0xffbe48, light=0xffebaf, bronze=0xb3612c, ivory=0xfff0ca, black=0x14223f;
const lapis=0x13456e, wave=0x14918e, shine=new THREE.Color(.34,2.1,3.9);

function dome({scene,world,trim},collider){
  // The dome rests on the rectangular drum. Its only opening is the jetpack oculus.
  const rx=17.32,ry=11.8,rz=10.35,cut=1.23,steps=8,n=32;
  const shape=new THREE.Shape();
  shape.moveTo(-18,-11);shape.lineTo(-18,11);shape.lineTo(18,11);shape.lineTo(18,-11);shape.closePath();
  const hole=new THREE.Path();
  for(let i=0;i<n;i++){
    const t=2*pi*i/n;
    hole[i===0?'moveTo':'lineTo'](rx*Math.cos(t),rz*Math.sin(t));
  }
  hole.closePath();
  shape.holes.push(hole);
  const eave=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{bevelEnabled:false,depth:.62})
    .rotateX(-half).translate(0,99.5,71),
    new THREE.MeshStandardMaterial({color:0xf3d4aa,roughness:.62}));
  eave.name='Aether cornice';
  eave.receiveShadow=true;
  scene.add(eave);
  world.colliders.push(collider(eave,eave.name,true));
  const closed=Relief.solids();
  const frame=trim.at(0,100.12,71);
  const shell=closed.at(0,100.12,71);
  const axes=new THREE.Vector3(rx,ry,rz);
  const outline=[];
  shell.frame.scale(axes);
  const point=(a,t)=>[rx*Math.cos(a)*Math.cos(t),ry*Math.sin(a),rz*Math.cos(a)*Math.sin(t)];
  for(let j=0;j<=steps;j++){
    const a=cut*j/steps;
    outline.push([Math.cos(a),Math.sin(a),ivory]);
    if(j===steps || j%3===0){
      const band=frame.at(0,ry*Math.sin(a),0);
      band.frame.scale(new THREE.Vector3(rx,1,rz));
      band.ring(gold,Math.cos(a),j===steps?.055:.026,j===steps?.49:.31,n);
    }
    if(j===0)continue;
    for(let k=0;k<16;k++){
      const t=pi*k/8;
      frame.rod(k%2?bronze:gold,point(a-cut/steps,t),point(a,t),k%2?.12:.19);
    }
  }
  for(let j=steps;j>=0;j--){
    const a=cut*j/steps;
    outline.push([.986*Math.cos(a),.986*Math.sin(a),ivory]);
  }
  outline.push(outline[0]);
  shell.turn(outline,n);
  const glass=closed.mount(scene,'Aether glass',new THREE.MeshBasicMaterial({
    color:0x37e2dd,transparent:true,opacity:.34,depthWrite:false,
  }));
  glass.renderOrder=3;
  closed.collide(world,glass,collider);
}

function spout(m) {
  const face=m.at(0,0,0,0,half);
  face.turn([[0,0,bronze],[1.46,0,gold],[1.57,.23,black],[1.31,.39,wave],
    [1.09,.58,gold],[.84,.78,bronze],[.61,1.12,gold],[0,1.12]]);
  for(const s of [-1,1]){
    const side=(c,pts,z)=>m.slab(c,pts.map(([x,y])=>[x*s,y]),z,.38,bronze);
    side(gold,[[.22,.5],[1.43,1.31],[.84,-.48],[.42,-.65]],.79);
    side(lapis,[[.26,.42],[1.1,.88],[.37,-.08]],1.01);
    side(shine,[[.28,.32],[.82,.59],[.51,.17],[.27,.12]],1.22);
    m.rod(gold,[s*.56,-.24,.64],[s*.32,-.65,1.45],.44,.35);
  }
  m.slab(light,[[-.33,.68],[0,1.76],[.33,.68],[0,.22]],1.16,.21,gold);
  m.at(0,-.64,1.15,0,half).turn([[.52,.05,bronze],[.55,.32,gold],[.4,.61,black],[0,.62]],10);
}

function fountains({scene,world,trim}){
  const streams=new Relief();
  for(const s of [-1,1]){
    spout(trim.at(s*5.38,95.1,79.81,pi));
    const lip=[s*5.38,94.46,78.08];
    const arc=t=>[lip[0],lip[1]+t*(4.2-7.55*t),lip[2]-4.3*t];
    for(let j=0;j<17;j++)streams.rod(0x67e7ff,arc(j/17),arc((j+1)/17),.26-j*.004,.256-j*.004,8);
    const splash=streams.at(...arc(1));
    for(let j=0;j<12;j++){
      const jet=splash.at(0,0,0,j*pi/6);
      jet.rod(0xdffeff,[0,.036,.08],[0,.24+.23*Math.sin(j*9.3),.41+j%3*.08],.11,.01,5);
    }
    for(const r of [.72,1.21])splash.at(0,.074,0).ring(0x7be5ff,r,.08,.04,20);
  }
  const time={value:0};
  const water=new THREE.MeshBasicMaterial({vertexColors:true});
  water.onBeforeCompile=s=>{
    s.uniforms.flow=time;
    s.vertexShader='varying vec3 vJet;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvJet=position;');
    s.fragmentShader='varying vec3 vJet; uniform float flow;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float streak=sin(vJet.z*7.4+flow*11.+sin(vJet.x*17.+vJet.y*1.6)*1.7);
      float surge=sin(flow*6.+vJet.x*5.+vJet.z*4.);
      diffuseColor.rgb*=.68+.3*surge+.82*smoothstep(.44,.97,streak);`);
  };
  streams.mount(scene,'Twin springs',water);
  world.anim.push((dt,t)=>{time.value=t;});
}

function panel(m,w,h,stone,accent) {
  m.box(black,0,0,0,w,h,.15);
  m.box(gold,0,0,.09,w-.36,h-.32,.14);
  m.box(stone,0,0,.16,w-.43,h-.64,.11);
  for(const s of [-1,1]){
    m.box(accent,0,s*(h/2-.8),.22,w-.52,.28,.07);
    m.box(ivory,s*(w/2-.31),0,.26,.38,h-.14,.45);
    for(const k of [-1,1])m.box(gold,s*(w/2-.31),k*(h/2-.47),.26,.52,.38,.62);
  }
}

export function spring(hall,collider) {
  const {world,trim:m}=hall;
  dome(hall,collider);
  fountains(hall);
  // A low central stair breaks the coping on the hall approach.
  world.ramps.push({axis:'z',minX:-3,maxX:3,minZ:63,maxZ:66,h0:90.5,h1:91.1});
  for(let j=0;j<4;j++)m.box(j%2?ivory:gold,0,90.5+j*.15,63.375+j*.75,6,.19,.75);
  for(const s of [-1,1]){
    const exterior=m.at(18.09*s,94.96,70,s*half);
    for(const u of [-6.62,0,6.62]){
      if(s<0 && u===0)continue;
      const bay=exterior.at(u,0,0);
      panel(bay,6.56,8.82,lapis,wave);
      rosette(bay.at(0,0,.25),1.63,shine);
    }
    for(const z of [50.4,56.8]){
      const section=m.at(s*10.09,96.48,z,s*half);
      panel(section,6.3,11.93,lapis,wave);
      rosette(section.at(0,-.08,.26),1.62,shine);
    }
    for(const z of [62,70.3,78.6]){
      if(s<0 && z===70.3)continue;
      const side=m.at(s*15.94,95,z,-s*half);
      panel(side,7.55,8.68,wave,lapis);
    }
    for(const x of [4.38,13.23]){
      const outer=m.at(s*x,95,82.13);
      panel(outer,8.82,8.72,lapis,wave);
      rosette(outer.at(0,0,.22),2.14,shine);
    }
    for(const z of [61.98,78.72]){
      m.at(s*14.91,91.28,z).turn([[.82,0,bronze],[.82,.73,gold],[.59,.94,ivory],[.48,7.54,gold],[.79,7.89,light],[.79,8.23]],10);
    }
  }
  for(const y of [91.04,99.43]){
    m.box(gold,0,y,82.06,36.71,.43,.64);
    m.box(gold,0,y,79.93,32.07,.43,.52);
    m.box(gold,18.04,y,71,.64,.43,22.41);
  }
  m.box(gold,-18.04,99.43,71,.64,.43,22.41);
  panel(m.at(0,95,79.83,pi),16,8.64,lapis,wave);
  for(const s of [-1,1])panel(m.at(s*12.16,95,79.75,pi),8.11,8.64,wave,lapis);
}
