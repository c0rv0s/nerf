import * as THREE from 'three';
import { arenaKit, sides, pi, V } from './arena-kit.js';
import { connectRail } from './grind.js';
import { runsZ, runHeight, snowHeight, onPiste, carve } from './powder-slope.js';
import { snowfield, winterNight, pine, lamp, amber, navy, snow, steel, cherry, cyan } from './powder-night.js';
import { lifts, pisteSign } from './powder-lifts.js';
import { avalanche } from './powder-slide.js';
import { lodge } from './powder-lodge.js';
import { glacier } from './powder-glacier.js';

function flag(park,x,z,s,high=false) {
  const {solid:m,lit:l}=park;
  const h=high?9.9:4.77,y=snowHeight(x,z);
  m.at(x,y-.32,z).drum(navy,.107,.077,h+.57,7);
  l.at(x,y+h+.22,z).drum(lamp,.189,.093,.31,7);
  const a=m.at(x,y+h,z,s>0?.14:-.25),b=l.at(x,y+h,z,s>0?.14:-.25);
  if(!high){
    a.face(cherry,[0,0,0],[2.19*s,-.58,.36],[0,-1.48,0]);
    b.face(lamp,[.42*s,-.33,.1],[1.13*s,-.626,.21],[.42*s,-.97,.1]);
    return;
  }
  a.rod(steel,[0,0,0],[3.43*s,0,0],.071);
  const p=(u,v)=>[u*s,-v,.16*Math.sin(v*1.2)+.15];
  for(let i=0;i<12;i++) {
    const f=i*.56;
    a.face(i%2?0xf31b67:0xe71360,p(.16,f),p(3.15,f),p(3.15,f+.56),p(.16,f+.56));
  }
  b.slab(0xffdc65,[[s*2.13,-.59],[s*.63,-3.77],[s*1.54,-3.63],[s*.8,-5.65],
    [s*2.82,-2.64],[s*1.78,-2.75]],0,.77);
  b.face(0xffdcea,[s*.12,-5.83,.412],[s*3.17,-6.17,.412],[s*3.17,-6.47,.412],[s*.12,-6.13,.412]);
}

function gates(park) {
  const {solid:m,lit:l,body,sign}=park;
  const name=pisteSign('POWDER KEG','NIGHT SERIES');
  for(const s of sides) {
    const z=s*58,y=runHeight(z);
    for(const k of sides) {
      const x=9*k;
      m.box(navy,x,y+4.42,z,1.28,8.84,1.12);
      body(x,y+4.49,z,1.31,8.98,1.15);
      m.box(cherry,x,y+2,z,1.51,4.02,1.28);
      for(let j=0;j<3;j++)l.box(lamp,x,y+3.1-.51*j,z,1.63,.18,1.41);
      m.rod(steel,[x,y+3.73,z],[x,y,z+5*s],.129);
      flag(park,11.6*k,55*s,k,true);
    }
    m.box(navy,0,y+8.05,z,19.76,3.44,1.35);
    m.box(snow,0,y+9.86,z,19.95,.52,1.62);
    body(0,y+8.11,z,19.66,3.53,1.31);
    for(const k of sides)sign(name,0,y+8.03,z+k*.715,19.12,3.02,k>0?0:pi);
    l.box(0xff2b70,0,y+6.29,z,19.51,.21,1.43);
    for(let i=0;i<24;i++)for(let j=0;j<3;j++)
      m.box((i+j)%2?navy:0xe7f3ff,(i-11.5)*.704,y+.018,z+j*.704,.697,.045,.697);
  }
}

function huts(park) {
  const {solid,lit,block,sign,pool}=park;
  const ads=[pisteSign('SKI PATROL','RESCUE  01'),pisteSign('SNOW LAB','BOARD  SHOP','#2983ee')];
  for(const s of sides)for(const k of sides) {
    const x=s*45,z=k*64,h=runHeight(z),dir=k<0?0:pi;
    const m=solid.at(x,h,z,dir),l=lit.at(x,h,z,dir);
    block(navy,x,h+2.65,z,16,5.3,7.41);
    m.box(snow,0,5.78,0,17.1,.81,8.42);
    m.box(s>0?steel:0x8a3356,0,4.87,0,16.62,1.29,8.19);
    l.box(lamp,0,4.13,0,16.52,.135,8.11);
    sign(ads[s===k?0:1],x,h+4.91,z-k*4.17,13.77,1.1,dir);
    for(const j of sides){
      l.box(0xffb352,j*3.58,2.54,3.76,6.73,2.6,.19);
      m.box(steel,3.56*j,1.41,3.83,6.89,.24,.27);
      for(let a=1;a<=4;a++)m.box(navy,j*a*1.696,2.44,3.9,.154,2.73,.17);
      m.box(navy,j*7.6,2.11,3.88,.31,4.22,.33);
    }
    pool(x,h+.044,z-4*k,23,13,0xb37f63);
  }
}

function course(park) {
  const {world,solid:m,lit:l,link,body,pool,sign}=park;
  const mark=pisteSign('STORM','SNOW TEAM','#fe1262');
  for(const s of sides) {
    for(const k of sides) {
      const x=s*14.63;
      const heights=runsZ.filter(z=>z>=7&&z<=52).map(z=>z*k);
      const points=heights.map(z=>[x,snowHeight(x,z)+.94,z]);
      connectRail(world,points,[x,snowHeight(x,k*5.7),k*5.7],[x,snowHeight(x,k*53.8),k*53.8]);
      for(let j=1;j<points.length;j++){
        const p=points[j-1],q=points[j];
        m.rod(0xf46217,p,q,.157,.157,8);
        l.rod(amber,[x,p[1]+.118,p[2]+.035*k],[x,q[1]+.118,q[2]-.035*k],.077);
        m.rod(navy,[x,p[1]-.97,p[2]],p,.09);
      }
      for(const z of [13,22,32,42,49])flag(park,s*16.05,k*z,s,z===22);
      for(const [u,z,h] of [[54,51,13],[57,37,17],[49,39,13],[37,29,10],[30,48,12],[56,72,12],[33,71,14],[55,25,11]])
        pine(park,s*u,k*z,h);
      for(const [u,v] of [[41,42],[33,51],[52,32],[49,23]]) {
        const x=u*s,z=v*k,y=snowHeight(x,z);
        const a=m.at(x,y-.43,z,k>0?pi:0);
        a.box(0x194686,0,1.42,0,6.44,3.19,1.77);
        a.box(snow,0,3.07,0,6.61,.44,1.93);
        body(x,y+.99,z,6.46,3.53,1.79);
        sign(mark,x,y+1.37,z-k*.932,6.17,1.87,k>0?0:pi);
      }
      const gx=26*s,gz=46*k,gy=snowHeight(gx,gz);
      const pad={x:gx,y:gy,z:gz,r:1.82,vy:22.8,vz:-k*19.6,onTrigger(ch){
        ch.vel.x=0;ch._canalLaunch=true;
      }};
      world.jumpPads.push(pad);
      const d=(snowHeight(gx,gz+.34)-snowHeight(gx,gz-.34))/.68;
      const slope=l.at(gx,gy+.13,gz,0,-Math.atan(d));
      slope.ring(cyan,1.85,.39,.1,20);
      for(const t of [-.6,.24])for(const j of sides)slope.rod(lamp,[j*.81,.061,t+k*.5],[0,.061,t-k*.19],.076);
      pool(gx,gy+.14,gz,6,7,0x45cbfc,0,-pi/2-Math.atan(d));
      const dest=[gx,snowHeight(gx,k>0?22:1.5),k>0?22:1.5];
      link([gx,gy,gz],dest,'launch');
    }
    // The outer rails are the fast return through the trees.
    for(const k of sides) {
      const x=s*45.33,from=k*21.8,to=k*56.05;
      const line=[[x,snowHeight(x,from)+.91,from],[x,runHeight(k*52)+1.06,k*52],[x,runHeight(to)+1.06,to]];
      connectRail(world,line,[x,snowHeight(x,from),from],[x,runHeight(to),to]);
      for(let i=1;i<line.length;i++){
        m.rod(cherry,line[i-1],line[i],.151);
        for(let j=0;j<4;j++) {
          const v=V(...line[i-1]).lerp(V(...line[i]),j/4);
          m.rod(navy,v.toArray(),[v.x,v.y-1.08,v.z],.075);
        }
      }
    }
  }
}

function routes(park) {
  const {grid,link,loot}=park;
  const lanes=[-55,-46,-37,-29,-21,-15,-7,0,7,15,21,29,37,46,55];
  grid(lanes,[-71,-56,-48,-41,-34,-27,-21,21,27,34,41,48,56,71],snowHeight);
  grid([-56,-31,31,56],[-74,-68,-62,-57,57,62,68,74],snowHeight);
  grid([-23,-14,-6,0,6,14,23],[-15,-7,0,7,15],snowHeight);
  grid([-55,-48,-44,-36,-32,32,37,43,51,55],[-12,-6,0,6,12],13,
    (x,z)=>!(z>8&&x>31));
  grid([-55,-51,-35,-32],[-12,-6,0,6,12],20);
  grid([-48,-44,-39],[-14],20);
  grid([33,39,45,51,55],[-12,-6,0,6],23);
  for(const s of sides) {
    for(const k of sides) {
      for(const [a,b] of [[7,18],[18,36],[36,52]]) {
        const x=s*15;
        let last;
        for(const z of [a,(a+b)/2,b]) {
          const p=[x,snowHeight(x,k*z),k*z];
          if(last)link(last,p);
          last=p;
        }
      }
      for(const z of [29,40]){
        const points=[3,8,11,14,18,24,28].map(x=>[x*s,snowHeight(x*s,z*k),z*k]);
        for(let i=1;i<points.length;i++)link(points[i-1],points[i]);
      }
    }
  }
  link([-31.4,20,3],[-26,13,3],'drop');
  link([32,23,-4],[25,snowHeight(25,-4),-4],'drop');
  link([25,snowHeight(25,-4),-4],[23,snowHeight(23,-7),-7]);
  link([23,snowHeight(23,-15),-15],[23,snowHeight(23,-7),-7]);
  link([-35,13,0],[-24,13,0]);
  link([35,13,0],[24,13,0]);
  for(const [weapon,x,y,z] of [['hyper',-47,13,0],['zooka',54,13,0],['parasite',-54,20,11],
    ['whomper',48,23,0],['sidewinder',0,26,-70],['scatter',0,0,69],
    ['pulsar',-54,0,54],['blaster',53,26,-54]])loot('weapon',x,y,z,weapon);
  for(const [weapon,x,y,z] of [['zooka',39,13,-5],['hyper',-34,20,11],['sidewinder',6,26,-69],['scatter',-6,0,69]])
    loot('ammo',x,y,z,weapon);
  for(const s of sides) {
    loot('shield',s*49,snowHeight(s*49,34*s),34*s);
    loot('shield',s*14.75,snowHeight(14.75,31*s),31*s);
    for(const z of [-25,25])loot('health',36*s,snowHeight(36*s,z),z);
    for(const k of sides)loot('health',29*s,runHeight(64*k),64*k);
  }
  loot('gold',-34,20,-1);loot('silver',43,23,-9);
  loot('shield',43,13,-9);
  loot('health',36,13,5);
  loot('speed',47,13,10.8);
  loot('star',-54,20,-10);loot('star',55,13,-8);loot('star',42,0,72);
}

export function buildPowderKeg(scene,kit) {
  const park=arenaKit(scene,kit,'powderkeg',{
    podiumAnchor:V(0,26.09,-60),toneMappingExposure:1.03,playerSpeed:12.7,
    waypointLinkDist:16,waypointLinkDy:4.3,characterTraction:ch=>onPiste(ch) ? .47 : 1,groundMotion:carve,
  });
  scene.background=new THREE.Color(0x7189d6);
  scene.fog=new THREE.FogExp2(0x7394d5,.0072);
  scene.environmentIntensity=.24;
  const key=kit.baseLighting(scene,0xa5c5ff,0x6875b2,[-59,112,-56],92);
  key.color.setHex(0xffc9c0);key.intensity=1.76;
  key.shadow.normalBias=.21;
  key.shadow.mapSize.set(1536,1536);
  for(const lamp of scene.children) {
    if(lamp.isHemisphereLight)lamp.intensity=1.09;
    if(lamp.isAmbientLight)lamp.intensity=.19;
  }
  snowfield(park,kit);
  winterNight(park);
  gates(park);
  huts(park);
  lifts(park);
  avalanche(park);
  lodge(park,kit);
  glacier(park);
  course(park);
  routes(park);
  const world=park.finish();
  scene.getObjectByName('powderkeg architecture').castShadow=true;
  return world;
}
