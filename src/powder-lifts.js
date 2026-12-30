import * as THREE from 'three';
import { Relief } from './relief.js';
import { sides, carriage, pi } from './arena-kit.js';
import { cablePose, runHeight } from './powder-slope.js';
import { navy, steel, snow, cherry, cyan, lamp, amber } from './powder-night.js';

function car(park,s,i) {
  const {scene,world,material,lamps,pane}=park;
  const cab=new THREE.Group(),m=new Relief(),l=new Relief(),g=new Relief();
  const enclosed=s<0;
  cab.name=enclosed?'Express gondola':'Open chair';
  m.box(navy,0,-.18,0,4.34,.36,4.21);
  m.box(0x567296,0,-.025,0,4.1,.119,3.96);
  if(enclosed) {
    m.box(0xcf193e,0,3.34,0,4.51,.45,4.48);
    m.box(snow,0,3.62,0,4.28,.168,4.28);
    l.box(0xffefc5,0,3.085,0,3.91,.094,3.89);
    for(const k of sides) {
      const a=m.at(0,0,0,k>0?0:pi);
      a.slab(0xed1a3b,[[-2.18,.82],[-2.15,.12],[-1.93,-.43],[1.93,-.43],[2.15,.12],[2.18,.82]],2,.32);
      a.box(inkBlue,0,1.91,2.03,.12,2.3,.175);
      a.box(navy,0,.87,2,4.35,.16,.45);
      a.box(0xffd3bb,0,.39,2.19,4.26,.12,.071);
      l.box(lamp,0,.1,k*2.204,3.35,.13,.062);
      g.box(0x38adff,0,1.97,k*1.99,4.09,2.21,.087);
      for(const j of sides) {
        m.box(cherry,k*2.1,.38,j*1.58,.257,1.01,.93);
        m.box(navy,k*2.061,1.985,j*1.59,.12,2.31,.84);
        m.box(cherry,k*2.113,1.985,j*1.171,.189,2.35,.154);
        g.box(0x68dfff,k*2.14,2.015,j*1.73,.062,2.16,.699);
      }
    }
  } else {
    m.box(0x1959bb,0,.37,1.61,4.31,.82,.96);
    m.box(0x12224b,0,1.31,2,4.3,1.45,.28);
    for(let j=-1;j<=1;j++) {
      m.box(0x357fd3,j*1.39,1.37,1.793,1.305,1.44,.22);
      m.box(navy,j*1.39,.79,1.44,1.333,.19,1.04);
    }
    for(const k of sides) {
      m.rod(steel,[k*2,0,1.67],[k*2,3.71,1.57],.12);
      m.rod(steel,[k*2,3.71,1.57],[0,4.31,0],.145);
      m.rod(amber,[k*2,1,1.67],[k*2,1,-1.75],.095);
    }
    l.box(cyan,0,-.14,0,4.43,.13,4.29);
  }
  m.at(0,3.62,0).drum(navy,.21,.13,1.34,8);
  m.box(steel,0,4.93,0,.45,.31,1.63);
  for(const z of [-.51,.51])m.rod(navy,[-.26,5.12,z],[.26,5.12,z],.245,.245,10);
  m.mount(cab,'Suspension',material);
  l.mount(cab,'Boarding lights',lamps);
  if(enclosed)g.mount(cab,'Smoked glass',pane);
  const initial=cablePose(0,s,i);
  cab.position.set(initial.x,initial.y,initial.z);
  scene.add(cab);
  const move=carriage(park,cab,4.34,4.21,.36);
  world.anim.push((dt,t,chars)=>{
    const {x,y,z,lane}=cablePose(t,s,i);
    cab.rotation.y=s>0&&lane<0?pi:0;
    move(chars,x,y,z);
  });
}
const inkBlue=0x0a1536;

export function pisteSign(text,small,color='#ee1457') {
  return (g,w,h)=>{
    g.fillStyle='#11244a';g.fillRect(0,0,w,h);
    g.fillStyle=color;
    g.beginPath();g.moveTo(0,0);g.lineTo(144,0);g.lineTo(69,h);g.lineTo(0,h);g.fill();
    g.fillStyle='#fff5be';
    g.beginPath();g.moveTo(71,24);g.lineTo(52,88);g.lineTo(88,88);g.lineTo(21,163);
    g.lineTo(40,105);g.lineTo(13,105);g.lineTo(45,24);g.fill();
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#fff';
    g.font='italic 900 88px sans-serif';g.fillText(text,312,small?78:104,371);
    if(small) {
      g.fillStyle='#7ef4fe';g.font='900 42px monospace';g.fillText(small,301,151,343);
    }
  };
}

function station(park,s,k,label) {
  const {solid,lit,body,sign,pool}=park;
  const x=20.7*s,z=k*63,y=runHeight(z),dir=k<0?0:pi;
  const m=solid.at(x,y,z,dir),l=lit.at(x,y,z,dir);
  const accent=s<0?0xcc2345:0x2862b4;
  m.box(navy,0,6.41,0,16,1.22,7.19);
  m.box(accent,0,6.54,0,16.19,.7,7.23);
  m.box(snow,0,7.176,0,16.35,.61,7.45);
  m.box(0x859dce,0,5.71,0,15.96,.21,7.05);
  for(const a of sides) {
    m.box(navy,a*7.1,2.96,0,.67,5.93,1.31);
    m.box(accent,a*7.1,1.43,0,1.08,2.86,1.75);
    m.box(steel,a*7.1,.46,0,1.29,.94,1.96);
    l.box(lamp,a*7.1,2.38,0,1.13,.23,1.83);
    body(x+7.1*a,y+2.97,z,1.13,5.94,1.81);
    for(const c of sides) {
      l.box(lamp,a*3.58,5.55,c*3,5.47,.14,.52);
      m.rod(steel,[a*6.94,3.24,0],[a*5.38,5.69,c*2.41],.201);
    }
    l.box(s<0?amber:cyan,0,.048,a*2.68,13,.058,.17);
    sign(label,x,y+6.39,z+3.69*a,12.2,1.7,a>0?0:pi);
  }
  for(const h of [4.88,5.33])m.at(0,h,0).ring(steel,3.06,.6,.26,24);
  m.at(0,4.89,0).drum(navy,.63,.69,1,8);
  for(let i=0;i<6;i++)m.at(0,5.14,0,i*pi/6).box(steel,0,0,0,.24,.19,6.01);
  pool(x,y+.033,z,22,12,0);
  pool(x,y+.068,z,19,9,0x898374);
  body(x,y+6.57,z,16,1.78,7.31);
}

export function lifts(park) {
  const {solid:m,lit:l}=park;
  for(const s of sides) {
    const label=s<0?pisteSign('SKY EXPRESS','GONDOLA  01'):pisteSign('BLUE BIRD','CHAIR  02','#3081ff');
    for(const k of sides)station(park,s,k,label);
    for(let i=0;i<4;i++)car(park,s,i);
    for(const side of sides) {
      let prev;
      for(let j=0;j<=56;j++) {
        const {x,y,z}=cablePose((side===1?36:54)+3.85+14.149*j/56-(s>0?5:0),s,0);
        const pt=[x,y+5.19,z];
        if(prev)m.rod(inkBlue,prev,pt,.086,.086,5);
        prev=pt;
      }
    }
    for(const z of [-33,30]) {
      const x=s*20.7;
      const {y}=cablePose(3.85+(63-z)*14.15/126-(s>0?5:0)+36,s,0);
      const h=y+5.52;
      m.at(x,-1,z).drum(steel,.62,.34,h+1.05,8);
      m.box(navy,x,h,z,8.61,.48,1.01);
      m.box(snow,x,h+.33,z,8.77,.27,1.17);
      park.body(x,h*.5,z,.83,h,.83);
      for(const k of sides) {
        m.rod(steel,[x,h-3.28,z],[x+k*2.58,h,z],.131);
        for(const a of sides)m.rod(inkBlue,[x+k*2.71,h-.6,z+a*.38],[x+k*3.52,h-.6,z+a*.38],.341,.341,10);
        l.box(k>0?cherry:lamp,x+k*4.01,h+.62,z,.33,.49,.36);
      }
    }
  }
}
