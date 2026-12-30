import * as THREE from 'three';
import { Relief } from './relief.js';
import { connectRail } from './grind.js';
import { sides, pi, noise } from './arena-kit.js';
import { lamp, amber, snow, navy, steel, cherry } from './powder-night.js';
import { pisteSign } from './powder-lifts.js';

const bark=0x582a2d, oak=0xa45227, cedar=0xce803d, trim=0xf4b767, dark=0x351d33;
function pane(m,l,x,y,z,w,h) {
  m.box(dark,x,y,z,w+.37,h+.32,.42);
  l.box(0xffab49,x,y,z,w,h,.51);
  m.box(0x7c3e25,x,y,z,.133,h+.17,.78);
  m.box(oak,x,y+.17,z,w+.15,.15,.66);
  m.box(cedar,x,y-h/2-.13,z,w+.41,.22,.79);
  m.box(snow,x,y-h/2-.027,z+.23,w+.35,.111,.46);
  l.box(0xffde8a,x,y-h*.25,z,w-.11,h*.4,.54);
}

function facade(park,k) {
  const {solid,lit,body,pool}=park;
  const dir=k>0?0:pi;
  const m=solid.at(-44,13,16.65*k,dir),l=lit.at(-44,13,16.65*k,dir);
  for(const s of sides) {
    const u=s*9.1;
    for(let i=0;i<11;i++)m.rod(i%3?oak:cedar,[4.25*s,.37+i*.58,0],[(14.07+(i%2)*.09)*s,.37+i*.58,0],.35,.35,8);
    body(-44+u,16.39,16.65*k,9.6,6.78,.61);
    pane(m,l,u,3.39,.38,6.75,3.7);
    pane(m,l,u,3.39,-.37,6.78,3.69);
    for(const a of [4.45,13.56]) {
      m.box(bark,a*s,5.14,0,.68,10.28,.93);
      m.box(cedar,a*s,5.12,.48,.258,10,.13);
    }
    m.rod(oak,[s*4.48,3.64,.49],[s*1.63,6.57,.49],.28);
    l.at(3.76*s,4.2,1.12).drum(lamp,.31,.38,.84,6);
    m.at(3.76*s,5.06,1.12).drum(dark,.58,.11,.46,6);
    m.rod(dark,[3.76*s,5.24,.19],[3.76*s,5.24,1.21],.087);
    pool(-44+s*9.1,16.5,17.36*k,13,10,0xff923c,dir,0);
  }
  m.box(bark,0,6.4,0,28.7,.8,1.08);
  m.box(cedar,0,6.83,.51,28.41,.21,.49);
  m.box(snow,0,7,.55,28.32,.23,.78);
  l.slab(0xffab47,[[-13.9,9.76],[13.9,9.76],[0,25.12]],0,.31);
  body(-44,25.38,16.65*k,20,4.93,.49);
  for(const s of sides) {
    m.rod(dark,[s*14.45,9.32,.31],[0,25.58,.31],.55,.55,8);
    m.rod(cedar,[s*14.12,9.4,.71],[0,25.3,.71],.16);
    for(let i=0;i<4;i++){
      const x=s*(1.81+i*3.47),top=25.05-Math.abs(x)*1.11;
      m.box(oak,x,9.76+(top-9.76)*.5,0,.263,top-9.51,.53);
      m.box(bark,x,9.74+(top-9.78)*.5,.31,.158,top-9.58,.167);
    }
  }
  for(const h of [9.91,13.54,17.21,20.93]){
    const w=2*(25.21-h)*.91;
    m.box(bark,0,h,0,w,.36,.67);
    m.box(cedar,0,h+.19,.34,w,.11,.21);
  }
  for(let i=-18;i<=18;i++) {
    const h=24.49-1.118*Math.abs(i*.725);
    l.at(i*.725,h,.62).drum(i%2?lamp:0xfff8dd,.138,.086,.24,6);
  }
  pool(-44,27.39,17.2*k,24,14,0xd57a23,dir,0);
}

function logFire(scene,rand) {
  const flames=new Relief(),attributes=[];
  for(let j=0;j<2;j++)for(let i=-5;i<=5;i++) {
    const x=i*.328+(rand()-.5)*.18;
    const h=(1.03+.98*(1-j)+rand()*.84)*(1-.127*Math.abs(x));
    const r=.24+rand()*.121;
    const a=flames.at(x,.86+j*.27,1.09+j*.54,rand()*3);
    a.turn([[.66*r,0,0xff6520],[r,h*.19,j?0xffef8f:0xff9c1c],[r*.73,h*.45,j?0xffc127:0xf8680a],
      [r*.47,h*.67,j?0xff9a14:0xf8430b],[r*.34,h*.8,0xff6e08],[0,h]],7);
    const phase=rand()*pi*2;
    while(attributes.length/2<flames.data.positions.length/3){
      const y=flames.data.positions[attributes.length/2*3+1];
      attributes.push(phase,(y-.86-j*.27)/h);
    }
  }
  const time={value:0};
  const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  material.onBeforeCompile=s=>{
    s.uniforms.time=time;
    s.vertexShader='attribute vec2 flicker; uniform float time;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      float f=flicker.y;
      float a=time*6.53+flicker.x;
      vec3 transformed=position;
      transformed.x+=f*(.26*sin(a-4.8*f)+.165*sin(time*4.7-2.5*f));
      transformed.z+=f*.14*sin(1.2*a-3.5*f);
      transformed.y+=f*f*(.4*sin(a)+.16*sin(1.72*a));`);
  };
  const mesh=flames.mount(scene,'Log fire',material);
  mesh.geometry.setAttribute('flicker',new THREE.Float32BufferAttribute(attributes,2));
  mesh.position.set(-54,13,0);
  mesh.rotation.y=pi/2;
  return time;
}

function hearth(park) {
  const {solid,scene,body,pool,world}=park;
  const m=solid.at(-54,13,0,pi/2);
  const rand=noise(912);
  m.box(0x3f2840,0,9,-1.1,7.46,18,2.2);
  body(-54.56,22,0,4.47,18,7.5);
  for(let i=0;i<23;i++) {
    const n=i%2?4:5;
    for(let j=0;j<n;j++) {
      if(i<6&&j>0&&j<n-1)continue;
      m.box([0x814850,0x98706a,0x6a4240,0xa46b58][Math.floor(rand()*4)],(j-(n-1)/2)*7.41/n,.37+.75*i,.065,
        7.33/n-.041,.72,.72+rand()*.26);
    }
  }
  m.box(0x190f22,0,2.11,.39,4.32,4.19,.51);
  m.box(bark,0,4.91,.46,8.62,.57,2.67);
  m.box(cedar,0,5.22,.51,8.87,.26,2.81);
  m.box(0x916c69,0,.32,.84,8.31,.65,3.27);
  for(const k of sides) {
    m.rod(0x4b211f,[k*1.98,.86,.94],[-k*1.63,1.06,1.88],.28);
    m.rod(cherry,[k*1.73,6.11,.91],[-k*1.91,10.46,.91],.171,.246,8);
    m.rod(amber,[k*1.71,6.23,.76],[-k*1.64,10.22,.76],.109,.154,6);
  }
  for(let i=0;i<3;i++) {
    const d=.94+.53*i;
    m.rod(0x4c2122,[-1.83,.86,d],[1.9,.86,d],.196,.224,9);
    m.rod(oak,[-1.84,.86,d],[1.91,.86,d],.147,.168,9);
  }
  for(let i=0;i<13;i++) {
    const x=(i-6)*.318;
    m.rod(0x332437,[x,.68,2.21],[x,1.12,2.02],.051);
  }
  const time=logFire(scene,rand);
  const fire=new THREE.PointLight(0xff6920,74,18,1.68);
  fire.position.set(-50.56,15,0);scene.add(fire);
  world.anim.push((dt,t)=>{
    time.value=t;
    fire.intensity=64+Math.sin(t*15)*8+Math.sin(t*22)*5;
  });
  pool(-51.68,15.1,0,11,8,0xce5814,pi/2,0);
  pool(-48.31,13.04,0,19,17,0xff7c28);
}

function roof(park,kit) {
  const {solid:m,lit:l,world,scene,material}=park;
  const cover=Relief.solids();
  for(const s of sides) {
    const x=-44;
    cover.slab(0x733749,[[x,38.6],[x+s*15.27,22.27],[x+s*15.27,23.56],[x,39.9]],0,37.3,bark);
    m.slab(snow,[[x,39.86],[x+s*15.69,23.06],[x+s*15.64,24.15],[x,40.95]],0,37.76,snow);
    for(let i=-4;i<=4;i++){
      const z=i*4.55;
      m.rod(cedar,[x,38.61,z],[x+s*15.16,22.34,z],.39,.39,8);
      if(i%2===0&&!(s>0&&i===0)) {
        m.rod(0x442035,[x+s*13.53,13,z],[x+s*13.53,24.55,z],.44,.42,8);
        m.rod(oak,[x+s*13.53,18.1,z],[x+s*8.59,23.61,z],.36);
      }
    }
    for(const k of sides) {
      m.rod(cedar,[x+s*.1,39.36,k*18.71],[x+s*15.36,22.92,k*18.71],.59,.59,8);
      l.rod(0xffcf60,[x+s*.19,38.41,k*18.77],[x+s*15.28,22.21,k*18.77],.107);
      for(let i=0;i<15;i++)m.at(x+s*(1.6+i),37.56-i*1.071,k*18.85).drum(0xaddefb,.03,.14,.56+.31*Math.sin(i*2.7),5);
    }
    m.box(bark,x+s*15.15,22.81,0,.77,.83,37.55);
    l.box(lamp,x+s*15.6,22.94,0,.15,.19,37.44);
  }
  m.rod(snow,[-44,40.58,-19.1],[-44,40.58,19.1],.64,.64,10);
  const mesh=cover.mount(scene,'Lodge rafters',material);
  cover.collide(world,mesh,kit.triangleMeshColliderFromMesh);
  for(const z of [-6,9]) {
    m.box(steel,-52.8,32.47,z,2.52,7.06,2.62);
    m.box(navy,-52.8,35.61,z,2.92,.83,3.09);
    m.box(snow,-52.8,36.19,z,3.07,.48,3.19);
  }
}

function dormers(park) {
  const {solid,lit,pool}=park;
  for(const s of sides) {
    const dir=s*pi/2;
    for(const z of [-10.83,0,10.83]) {
      const x=-44+s*10.23;
      const m=solid.at(x,0,z,dir),l=lit.at(x,0,z,dir);
      const base=30.02;
      m.slab(oak,[[-3.51,base],[-3.51,33.21],[0,36.59],[3.51,33.21],[3.51,base]],-2.94,6,bark);
      pane(m,l,0,31.92,.127,5.53,2.42);
      l.slab(0xffc56d,[[-2.61,33.42],[0,35.98],[2.61,33.42]],.1,.14);
      m.box(oak,0,34.7,.23,.24,2.85,.29);
      m.box(cedar,0,33.28,.27,5.84,.17,.24);
      for(const k of sides) {
        m.slab(bark,[[0,36.47],[k*4.24,32.39],[k*4.27,33.01],[0,37.09]],-2.52,6.77);
        m.slab(snow,[[0,37.06],[k*4.46,32.78],[k*4.32,33.42],[0,37.71]],-2.46,7.04);
        m.rod(cedar,[0,36.77,.957],[k*4.34,32.71,.957],.185);
        l.rod(amber,[k*.11,36.44,.972],[k*4.24,32.46,.972],.053);
      }
      pool(x+s*.77,32.14,z,12.7,9.6,0xf5a13e,dir,0);
    }
    // Laced lamps run down the long eaves.
    for(let i=-2;i<2;i++) {
      const x=-44+s*15.84;
      let last;
      for(let j=0;j<=9;j++) {
        const z=(i+j/9)*9.05,h=22.77-.79*Math.sin(j*pi/9);
        const p=[x,h,z];
        if(last)solid.rod(0x272536,last,p,.045,.045,4);
        if(j!==9)lit.at(x,h-.35,z).drum(j%3?0xffbe52:0xff6c35,.14,.126,.27,7);
        last=p;
      }
    }
  }
}

function lounge(park) {
  const {solid:m,lit:l,pool}=park;
  // Woven hearth rug, skis and a counter under the loft.
  m.box(0x70173b,-47,13.026,0,7.1,.047,11.4);
  for(const s of sides) {
    for(const [d,c] of [[0,trim],[.23,0xe24a32]]) {
      m.box(c,-47+s*(3.36-d),13.063,0,.085,.033,11.16);
      m.box(c,-47,13.066,s*(5.41-d),6.5,.042,.11);
    }
    for(let j=-3;j<=3;j++) {
      const a=m.at(-47+s*2.52,13.089,j*1.28,0,-pi/2);
      a.face(trim,[0,-.48,0],[.29,0,0],[0,.48,0],[-.29,0,0]);
    }
    for(let j=0;j<5;j++) {
      const a=m.at(-57.29,15.65,s*(7.44+j*1.12),pi/2,.28,-.21);
      a.slab([0xe1193e,0xff7c19,navy,0x438cd1,amber][j],
        [[-.2,-2.71],[.21,-2.71],[.22,2.52],[0,2.95],[-.22,2.52]],0,.171);
      a.box(dark,0,-.42,.162,.49,.64,.29);
    }
  }
  for(const z of [-12,12]) {
    const x=-33.83;
    m.box(bark,x,13.92,z,2.7,1.84,4.1);
    m.box(cedar,x,14.86,z,3.065,.32,4.44);
    park.body(x,13.99,z,2.99,2,4.34);
    for(let j=0;j<3;j++) {
      m.at(x,15.06,z+j*.91-.88).drum(0xffe0ad,.18,.23,.41,9);
      m.at(x,15.47,z+j*.91-.88).drum(bark,.197,.18,.02,9);
    }
    l.box(lamp,x,14.47,z,2.78,.19,4.16);
    pool(x,13.029,z,7,9,0);
  }
}


export function lodge(park,kit) {
  const {solid:m,lit:l,world,scene,deck,block,body,sign,pool,link}=park;
  for(const s of sides)facade(park,s);
  roof(park,kit);
  hearth(park);
  dormers(park);
  lounge(park);
  const lodgeSign=pisteSign('EMBER LODGE','HOT COCOA  •  RENTALS','#c53c2d');
  for(const s of sides) {
    sign(lodgeSign,-44,21.43,18.16*s,11.76,2.54,s>0?0:pi);
    m.box(dark,-44,21.43,17.98*s,12.1,2.71,.27);
    for(const z of [7,15]) {
      const x=-30.47;
      m.box(oak,x,16.31,s*z,.71,6.61,.81);
      body(x,16.31,s*z,.71,6.61,.81);
      m.rod(bark,[x,16.82,s*z],[x,19.42,s*(z-2.7)],.24);
    }
  }
  block(0x66363e,-58.06,18.5,0,.79,11.1,33.42);
  for(let i=0;i<15;i++)m.rod(i%2?oak:bark,[-57.76,13.3+i*.68,-16.41],[-57.76,13.3+i*.68,16.41],.376);
  deck(-33.41,20,0,6.82,33.36,'plain',oak);
  deck(-53.72,20,0,7.58,33.36,'plain',oak);
  deck(-43.375,20,-13.88,13.11,5.6,'plain',oak);
  for(const [x,w] of [[-33.41,6.82],[-53.72,7.58]]) {
    for(let j=0;j<15;j++) {
      const z=-15.45+j*2.21;
      m.box(bark,x,19.2,z,w+.16,.41,.32);
      m.box(cedar,x,20.026,z,w-.09,.052,.065);
    }
  }
  const aisle=-40.3;
  world.ramps.push({axis:'z',minX:aisle-2.15,maxX:aisle+2.15,minZ:-11.08,maxZ:9,h0:20,h1:13,crestBlend0:1.07});
  for(let i=0;i<27;i++) {
    const z=9-(i+.5)*20.08/27,y=13+(i+.5)*7/27;
    m.box(i%2?cedar:oak,aisle,y-.27,z,4.52,.54,.741);
    m.box(trim,aisle,y,z+.33,4.51,.08,.088);
  }
  m.at(aisle,16.06,-1.04,0,Math.atan2(7,20.08)).box(bark,0,0,0,4.42,.28,21.26);
  for(const s of sides) {
    const x=aisle+s*2.26;
    m.rod(cedar,[x,14,9],[x,21,-11.08],.122);
    for(let j=0;j<=8;j++)m.rod(bark,[x,12.76+j*.875,9-j*2.51],[x,14+j*.875,9-j*2.51],.077);
  }
  connectRail(world,[[-38.04,14.04,10.2],[-38.04,14.04,9],[-38.04,21.04,-11.08],[-38.04,21.04,-12.4]],
    [-38.04,13,10.6],[-38.04,20,-12.4]);
  const anchors=[[aisle,13,10.44],[aisle,14.75,3.98],[aisle,16.5,-1.04],[aisle,18.25,-6.06],[aisle,20,-12.4]];
  for(let i=1;i<anchors.length;i++)link(anchors[i-1],anchors[i]);
  for(const x of [-36.64,-49.97,-30.19])for(const z of [-6,10]) {
    if(x===-49.97&&z===-6)continue;
    m.rod(trim,[x,21.09,z-4.62],[x,21.09,z+4.62],.133);
    for(let j=-4;j<=4;j++)m.box(bark,x,20.51,z+j,.16,1.05,.14);
  }
  for(const z of [-10,10]) {
    block(0x9f2b35,-49.16,13.69,z,5.63,1.38,2.24);
    m.box(0xc93832,-49.16,14.33,z,5.67,.46,2.33);
    m.box(0x882236,-49.16,14.67,z+Math.sign(z)*.94,5.72,1.33,.54);
    for(const s of sides)m.box(trim,-49.16+s*2.36,14.56,z,.82,.68,1.97);
    pool(-49.16,13.033,z,9,6,0);
  }
  const chandelier=m.at(-44,0,0);
  chandelier.rod(bark,[0,38.57,0],[0,25.6,0],.104);
  for(let i=0;i<12;i++){
    const x=Math.cos(i*pi/6)*3.32,z=Math.sin(i*pi/6)*3.32;
    l.at(x-44,23.61,z).drum(lamp,.25,.33,1.12,8);
    if(i%3===0)chandelier.rod(cedar,[x,24.83,z],[0,27.42,0],.13);
  }
  chandelier.at(0,24.78,0).ring(cedar,3.32,.51,.43,16);
  const warmth=new THREE.PointLight(0xffac4d,221,31,1.55);
  warmth.position.set(-42,22.31,1);scene.add(warmth);
}
