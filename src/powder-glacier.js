import * as THREE from 'three';
import { pi, sides, noise } from './arena-kit.js';
import { snow, cyan } from './powder-night.js';
import { addGrindRail } from './grind.js';

const cobalt=0x2547a2, blue=0x2b83ce, frost=0x91eaff, night=0x152b69;

function iceArch(park,x,z,yaw,width) {
  const {solid,lit,body,pool}=park;
  const m=solid.at(x,13,z,yaw),l=lit.at(x,13,z,yaw);
  const random=noise(244+z*119);
  const n=20;
  // Build a jagged cut through the blue ice. Each rim recedes into a darker ring.
  const edge=(i,r,d)=>{
    const a=i*pi/n;
    return [Math.cos(a)*r*width,Math.sin(a)*r*(yaw<0?6.69:7.58),d];
  };
  let prev;
  for(let i=0;i<=n;i++) {
    const row=[edge(i,.97+.067*random(),-1.21),edge(i,1+.096*random(),.24),
      edge(i,1.14+.086*random(),2.04+random()),edge(i,1.37+.147*random(),2.91+random()),
      edge(i,1.59+.08*random(),.75)];
    if(prev)for(let j=0;j<4;j++) {
      const color=[cobalt,blue,i%2?0x528ee7:0x6282c5,i%3?snow:0x91c6fb][j];
      m.face(color,prev[j],row[j],row[j+1]);
      m.face([night,0x3572bf,0x6088d1,0xc3ecff][j],prev[j],row[j+1],prev[j+1]);
    }
    if(i>1&&i<n-1) {
      const [u,y,d]=row[2];
      const icicle=m.at(u,y,d+.1,random(),0,(random()-.5)*.27);
      const length=.63+random()*2.13;
      icicle.at(0,-length,0).turn([[0,0,0x92dffc],[.24,length*.59,snow],[.44,length+.7]],5);
      const [v,h]=row[1];
      if(i%2)l.at(v,h+.55,.97).drum(0x58cfff,.051,.24,1.32,5);
    }
    prev=row;
  }
  if(Math.abs(yaw)<.01||yaw===pi) {
    for(const s of sides)body(x+s*(width+2.8),17.63,z,5.21,9.26,3.51);
    body(x,21.56,z,width*2+.58,2.12,3.12);
  } else {
    for(const s of sides)body(x-.58,17.56,z+s*(width+2.45),1.98,9.12,4.64);
    body(x+1.22,21.54,z,2.38,2.11,width*2+.58);
  }
  pool(x,13.068,z,width*3.7,14,0x00aafa,yaw);
}

function crystals(park,x,y,z,r,random) {
  const {solid:m,lit:l,pool,glass}=park;
  const a=m.at(x,y,z),b=l.at(x,y,z),v=glass.at(x,y,z);
  for(let i=0;i<7;i++) {
    const dir=i*2.4,t=i===0?0:.35+random()*.71;
    const h=r*(i===0?2.41:1+random()*1.08),size=r*(.135+random()*.14);
    a.at(0,-.22,0,dir,t).turn([[size*.73,0,0x1557c7],[size,h*.79,0x67dffc],[0,h]],5);
    b.at(0,-.18,0,dir,t).face(i%2?0x21cbff:0x48f5ff,[-size*.64,.26,size*.72],
      [0,h*.78,size*1.02],[0,h+.04,0],[size*.77,h*.72,size*.64]);
    v.at(0,-.18,0,dir,t).drum(frost,size*.79,size*1.08,h*.82,5);
  }
  pool(x,y+.093,z,r*4,r*4,0x0574cc);
  pool(x,y+.063,z,r*2.84,r*2.42,0);
  park.body(x,y+r*.66,z,r*.8,r*1.33,r*.84);
}

export function glacier(park) {
  const {solid:m,lit:l,glass,scene,body,deck,world,link,block,pool}=park;
  const rnd=noise(403);
  // The opening on the south side carries the ramp through the roof.
  deck(44,23,-4,28,26,'plain',snow,1.46);
  deck(44,23,16.25,28,2.5,'plain',snow,1.46);
  deck(55.5,23,12,5,6,'plain',snow,1.46);
  deck(30.5,23,12,1,6,'plain',snow,1.46);
  world.ramps.push({axis:'x',minX:31,maxX:53,minZ:9,maxZ:15,h0:13,h1:23,crestBlend1:1.4});
  m.at(42,18,12,0,0,Math.atan2(10,22)).box(0x75c8ef,0,-.21,0,Math.hypot(22,10),.42,6.01);
  for(const z of [9.14,14.86])l.rod(cyan,[31,13.085,z],[53,23.085,z],.072);
  const points=[[31.15,13.068,12],[36.5,15.5,12],[42,18,12],[47.5,20.5,12],[54.3,23,12]];
  for(let i=1;i<points.length;i++)link(points[i-1],points[i]);
  const spine=[[31,13.86,9.84],[53,23.86,9.84],[55.6,23.86,9.84]];
  addGrindRail(world,spine);
  for(let i=1;i<spine.length;i++)l.rod(cyan,spine[i-1],spine[i],.094);
  for(let i=0;i<6;i++)m.rod(blue,[31+4.4*i,13+2*i,9.84],[31+4.4*i,13.83+2*i,9.84],.127);
  iceArch(park,30,0,-pi/2,6.64);
  for(const s of sides) {
    iceArch(park,44,s*16.75,s>0?0:pi,6.65);
    for(const k of sides) {
      const x=44+s*11.83,z=k<0?-15.53:18.39;
      const a=m.at(x,12.93,z,.041*k);
      a.turn([[4.44,-4,0x3666a3],[4.61,2.74,0x5792d9],[3.63,8.11,0x9dccfc],[3.23,10.28,snow],[0,11.91]],7);
      body(x,18.36,z,6.74,10.96,5.45);
    }
    if(s>0)continue;
    const wall=m.at(31.45,12.39,s*10.98,s*.27);
    wall.turn([[3.63,0,0x2047a2],[4,3.03,0x3771bd],[3.48,9.14,frost],[2.7,10.71,snow],[0,12.13]],7);
    body(31.47,17.45,s*11.71,4.27,8.89,6.3);
  }
  for(const k of sides) {
    const y=23.02;
    for(let j=0;j<8;j++) {
      const z=k*(5.72+1.51*j);
      const h=2+rnd()*4.94;
      const a=m.at(31.92+rnd()*.79,y-.5,z,rnd()*.81,0,.21+rnd()*.28);
      if(k>0&&j>1&&j<7)continue;
      a.turn([[1.72,0,blue],[1.29,h*.55,0x5db7df],[1.07,h*.68,snow],[0,h]],5);
    }
    for(let j=0;j<6;j++) {
      const x=35.12+j*3.92;
      const p=m.at(x,y-.53,15.72*k,rnd()*.24,k*.34);
      const h=2.41+rnd()*3.13;
      p.turn([[1.98,0,0x4d7ace],[1.38,h*.53,0x8bb9f2],[1.21,h*.72,snow],[0,h]],6);
    }
    crystals(park,27.98,13,9.56*k,2.6,rnd);
  }
  block(night,58.15,18.7,0,.7,11.54,33.88);
  // A curtain of frozen falls catches narrow shafts of turquoise light.
  for(let i=-17;i<=17;i++) {
    const x=57.09+rnd()*.54,z=i*.807;
    const h=8.92+1.33*rnd();
    const p=m.at(x,13,z,rnd());
    p.turn([[.65,0,blue],[.52,2.31,0x40a0e8],[.38,h-.57,frost],[.69,h,snow],[.91,h+.5]],6);
    l.rod(i%4?0x3dc5f2:0xc0fbff,[x-.39,13.6,z],[x-.36,12.78+h,z],.035,.14,5);
    glass.at(x-.18,13,z).drum(cyan,.48,.54,h,5);
  }
  for(const [x,z,r] of [[37,-8,2.57],[48,-3.54,2.32],[56,6.03,2.37],[40,6,1.8]])crystals(park,x,13,z,r,rnd);
  for(const [x,z,r] of [[39,-3,2],[51,4,2.85],[45,-13,1.86]])crystals(park,x,23,z,r,rnd);
  const vault=noise(4897);
  const facets=[0x2946af,0x3687d1,0x314eaa,0x2365c4,0x4238a1,0x3263b9];
  let row;
  for(let j=0;j<=11;j++) {
    const edge=[];
    for(let i=0;i<=12;i++){
      const v=[30+i*28/12,21.44-.91*vault(),-16.98+j*25.94/11];
      edge.push(v);
      if(i&&j) {
        m.face(facets[Math.floor(vault()*6)],row[i-1],row[i],v);
        m.face(facets[Math.floor(vault()*6)],row[i-1],v,edge[i-1]);
      }
    }
    row=edge;
  }
  for(let i=0;i<100;i++) {
    const x=33+rnd()*23,z=rnd()*22-14;
    const h=1.23+rnd()*3.61;
    m.at(x,21.55-h,z,rnd(),0,(rnd()-.5)*.26).drum(rnd()>.4?0x699cde:0x3c81be,.024,.68,h+.21,5);
  }
  for(const [x,z] of [[34,0],[49,-7],[52,6]]) {
    pool(x,13.051,z,17,16,0x1946aa);
    pool(x,20.47,z,17,16,0x153aa4,0,pi/2);
  }
  for(const z of [-12,0,12]) {
    pool(56.02,13.056,z,11,15,0x286fd9);
    pool(55.98,15,z,12,11,0x2669f2,-pi/2,0);
  }
  const light=new THREE.PointLight(0x26d7ff,73,24,1.77);
  light.position.set(42,16.96,2.3);scene.add(light);
}
