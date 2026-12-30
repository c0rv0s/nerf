import * as THREE from 'three';
import { addGrindRail, connectRail } from './grind.js';
import { arenaKit, pi, sides, V } from './arena-kit.js';
import { skylight, column, palm, terrazzo, logo, pink, mint, ice, ink, sun, gold, plum, cream } from './after-hours-art.js';
import { fountain, glassElevator, escalators } from './after-hours-motion.js';
import { cinema, arcade, foodCourt, skateHall } from './after-hours-shops.js';

function balcony(park,x,y,z,width,dir,spans) {
  const {solid,glass,lit,world}=park;
  const m=solid.at(x,y,z,dir),a=lit.at(x,y,z,dir),g=glass.at(x,y,z,dir);
  m.box(0xb97694,0,-.51,-.06,width-.016,1.04,.58);
  m.box(cream,0,-.186,.12,width,.24,.41);
  m.box(plum,0,-1.12,-.23,width-.03,.23,.31);
  a.box(pink,0,-.42,.251,width-.33,.192,.119);
  a.box(mint,0,-.932,.252,width-.24,.16,.12);
  for(const [u,v] of spans) {
    const count=Math.ceil((v-u)/2.4);
    for(let i=0;i<=count;i++)m.box(gold,u+(v-u)*i/count,.53,-.25,.097,1.06,.14);
    g.box(0x38c9de,(u+v)/2,.52,-.23,v-u,.95,.055);
    m.rod(ink,[u,1.01,-.25],[v,1.01,-.25],.116);
    a.rod(ice,[u+.044,1.114,-.25],[v-.044,1.114,-.25],.045);
    const p=t=>[x+t*Math.cos(dir)-.25*Math.sin(dir),y+1.15,z-t*Math.sin(dir)-.25*Math.cos(dir)];
    addGrindRail(world,[p(u),p(v)]);
  }
}

// The two courts open onto the middle gallery. Grind either long edge or
// cut in from a shop aisle to drop onto the medal below.
function overlook(park,s) {
  const {deck,solid:m,lit:l,glass,link,sign,world,pool}=park;
  const color=s>0?mint:pink;
  deck(0,7,25*s,104,10,'terrazzo');
  deck(0,7,40*s,104,4,'terrazzo');
  const name=s>0?'SKATE PARK':'FOOD COURT';
  const label=logo(name,s>0?'#7dfffb':'#ffe6ae','#361246','sport');
  for(const k of sides) {
    deck(29*k,7,34*s,46,8,'terrazzo');
    const z=(34+4.25*k)*s;
    m.box(ink,0,6.64,z,12.28,.71,.59);
    l.box(color,0,6.53,z,12.09,.16,.63);
    m.box(plum,k*6.14,6.63,34*s,.42,.73,7.92);
    l.box(color,k*5.92,6.64,34*s,.077,.24,7.91);
    for(const x of [-6,-3,0,3,6])m.rod(gold,[x,7,z],[x,8,z],.071);
    glass.box(0x45bebd,0,7.45,z,11.94,.81,.08);
    const rail=[[-6,8,z],[6,8,z]];
    m.rod(ink,...rail,.108);
    l.rod(color,[-5.96,8.092,z],[5.96,8.092,z],.062);
    addGrindRail(world,rail);
    sign(label,0,7.52,z-k*s*.132,7.6,.72,k*s<0?0:pi);
    link([k*7.34,7,34*s],[0,0,34*s],'drop');
    for(const i of [0,1,2]){
      const a=l.at(k*(6.67+i*.77),7.046,34*s);
      for(const b of sides)a.rod(color,[0,0,0],[k*.45,0,1.53*b],.055);
    }
    pool(k*6.17,7.035,34*s,8.5,9,s>0?0x115759:0x8a285f);
  }
}

function galleries(park) {
  const {deck,block,solid:m,lit:l,sign,pool,body}=park;
  deck(0,0,0,104,84,'terrazzo');
  const brands=[['RADIO WAVE','#f65ab9','neon'],['KICKS','#79ffcd','sport'],['Pixel Palace','#ffea63','pixel'],
    ['Seafoam','#69fbeb','script'],['Laser Disc','#ff6fba','sport'],['DAYDREAM','#f2bbff','film'],
    ['BUBBLE','#ffc04a','bold'],['Star Sports','#8cefff','sport'],['VHS CLUB','#ff89a4','pixel'],
    ['LUNA','#fef2c2','film'],['BLITZ','#d4f65e','sport'],['Sunset Surf','#ffaf82','script']];
  const prints=brands.map(([name,color,style])=>logo(name,color,'#21163e',style));
  function shop(x,y,z,dir,i,w) {
    const a=m.at(x,y,z,dir),b=l.at(x,y,z,dir);
    const c=[pink,mint,sun,0xa188ef][i%4];
    a.box(0x412446,0,2.98,-.38,w,5.95,.7);
    a.box(ink,0,4.79,.1,w-.22,2.05,.61);
    b.box(c,0,3.86,.438,w-.38,.137,.123);
    sign(prints[i%prints.length],x+Math.sin(dir)*.47,y+4.87,z+Math.cos(dir)*.47,w*.78,1.77,dir);
    for(const s of sides) {
      a.box(gold,(w*.5-.21)*s,2.93,.21,.34,5.84,.54);
      a.box(0x3a2544,s*w*.241,1.96,.03,w*.439,3.45,.26);
      for(let j=0;j<4;j++) {
        const u=s*(1.63+j*.86);
        a.box([plum,0x397184,0xb45770,0x7769a1][(i+j)%4],u,1.78,.25,.7,2.58-j*.31,.15);
        b.box(c,u,1.86,.351,.59,.12,.084);
      }
      b.box(0xffcc9b,w*.452*s,1.91,.306,.11,3.36,.14);
    }
    a.box(ink,0,.38,.13,w-.46,.68,.43);
    a.box(gold,0,.75,.16,w-.54,.11,.49);
    pool(x+Math.sin(dir),y+.028,z+Math.cos(dir),w,7,c,dir);
  }
  for(const s of sides) {
    block(0x744362,52.51*s,11,0,1.02,22,84.2);
    block(0x6a4265,0,11,42.5*s,104,22,1);
    overlook(park,s);
    deck(23*s,7,0,10,40,'terrazzo');
    deck(0,14,34*s,104,16,'terrazzo');
    deck(38*s,14,0,28,52,'terrazzo');
    deck(15.36*s,14,23*s,5.35,6,'terrazzo');
    balcony(park,0,7,20*s,36,s<0?0:pi,[[-6,-1.6],[1.6,6]]);
    balcony(park,18*s,7,0,40,-s*pi/2,[[-12,-3],[3,11.8]]);
    balcony(park,0,14,26*s,48,s<0?0:pi,[[-10.5,-2.5],[2.5,11.5]]);
    balcony(park,24*s,14,0,52,-s*pi/2,[[-23,-11],[-7,7],[11,23]]);
    for(const z of [-15,15])column(park,26*s,z);
    for(const x of [-32,-9,9,32])column(park,x,24*s);
    for(let i=0;i<3;i++)shop(28.47*s,7,(i-1)*13.33,-s*pi/2,i+(s<0?0:3),13.24);
    body(28.45*s,10.1,0,.92,6.2,40);
    for(let i=0;i<4;i++)shop(51.18*s,14,(i-1.5)*15,-s*pi/2,i+(s<0?8:4),14.9);
    for(const y of [7,14])for(let i=0;i<6;i++)
      shop((i-2.5)*17,y,41.27*s,s<0?0:pi,(y===7?4:0)+i+(s<0?0:6),16.88);
    const brand=logo('PALM PLAZA','#ffc5c4','#8a2758','script');
    sign(brand,0,19.5,s*40.65,17.19,3.92,s<0?0:pi);
    for(const y of [7,14])for(const x of [-24,24]) {
      const z=(y===7?33:35)*s;
      block(0xb15578,x,y+.79,z,10,1.58,3.38);
      m.box(cream,x,y+1.56,z,10.33,.24,3.58);
      l.box(y===7?mint:pink,x,y+.95,z,10.09,.16,3.47);
      for(const k of sides)m.at(x+k*4.66,y+1.68,z).drum(gold,.088,.116,2.91,7);
      m.box(ink,x,y+4.71,z,10.35,.44,3.7);
      l.box(sun,x,y+4.39,z,10.13,.25,3.54);
      pool(x,y+.031,z,14,8,0);
    }
    // Record stores on the top level have an aisle through the stock room.
    for(const z of [-18,0,18]) {
      block(0x7e4775,37*s,16.35,z,2.7,4.7,9.27);
      m.box(ink,37*s,18.46,z,3.06,1.95,10.06);
      sign(prints[z===0?4:8],35.38*s,18.53,z,9.82,1.62,-s*pi/2);
      for(let i=0;i<5;i++)for(const k of sides) {
        const x=37*s+k*1.4;
        m.rod(ink,[x,15.96,z+i*1.73-3.5],[x+k*.11,15.96,z+i*1.73-3.5],.77,.77,14);
        l.rod(i%2?pink:mint,[x+k*.118,15.96,z+i*1.73-3.5],[x+k*.16,15.96,z+i*1.73-3.5],.26,.25,10);
      }
      pool(s*34,14.04,z,14,12,0x923f9a);
    }
  }
  for(const s of sides) {
    palm(park,7*s,0,10.9,13.92,s+1.5);
    palm(park,7*s,0,-10.9,14.7,s+2.5);
    palm(park,20.55*s,0,-2*s,4.74,s+5);
    palm(park,7*s,7,23.56*s,10.3,s+1.25);
    palm(park,-7*s,7,23.56*s,10.5,s+3.5);
    palm(park,30.14*s,14,-12*s,6.7,s+.5);
    palm(park,30.14*s,14,12*s,6.7,s+.1);
  }
}

function routes(park) {
  const {world,link,grid,loot,lit:l,solid:m,pool}=park;
  for(const s of sides) {
    const x=31*s;
    const points=[[x-7,.81,34.5],[x+7,.81,34.5]];
    connectRail(world,points,[x-8,0,34.5],[x+8,0,34.5]);
    l.rod(mint,...points,.133);
    for(const t of [-6,0,6])m.rod(gold,[x+t,0,34.5],[x+t,.79,34.5],.088);
    for(const k of sides) {
      const x=k*37,z=15*s;
      l.at(x,.039,z).ring(k<0?pink:mint,1.65,.39,.056,16);
      l.at(x,.046,z).ring(sun,.99,.16,.064,16);
      pool(x,.09,z,5.2,5.2,k<0?pink:mint);
      world.jumpPads.push({x,y:0,z,r:1.51,vy:21.7,vz:s*9.6,onTrigger(ch){
        ch.vel.x=0;ch._canalLaunch=true;
      }});
      link([x,0,z],[x,7,28*s],'launch');
      link([31*k,7,22*s],[31*k,0,16*s],'drop');
      link([46*k,7,22*s],[46*k,0,16*s],'drop');
      link([3*k,14,27*s],[-2.6*k,7,23.4*s],'drop');
      link([5*k,7,21*s],[5*k,0,15.6*s],'drop');
    }
  }
  const regular=[-46,-37,-28,-21,-12,-5,0,5,12,21,28,37,46];
  grid(regular,[-38,-32,-24,-16,-10,-4,4,10,16,24,32,38],0,
    (x,z)=>!(Math.abs(x)>19&&Math.abs(z)>29&&z>0)&&!(Math.abs(x)===12&&Math.abs(z)<20&&x*z<=0));
  grid([-31,-16,-3,3,16,31],[-30,-24,24,30],0);
  grid([-49,-41,-31,-23,-14,14,23,31,41,49],[29,34.5,40.6],0);
  grid([-46,-37,-29,-16,-8,0,8,16,29,37,46],[-37,-29,-23,23,29,37],7,(x,z)=>x!==0||Math.abs(z)<30);
  grid([-25,-20.5,20.5,25],[-17,-10,-2,2,10,17],7,(x,z)=>x*z<0||Math.abs(z)<4);
  grid(regular,[-38,-29,29,38],14);
  grid([-46,-39.8,-32,-26,26,32,39.8,46],[-22,-12,-7,0,7,12,22],14);
  for(const [weapon,x,y,z] of [['hyper',-46,0,0],['zooka',48.1,0,0],['whomper',-30.8,0,35.4],
    ['parasite',17.5,0,-35],['scatter',-46,7,30],['sidewinder',46,7,-30],['pulsar',-44,14,2],
    ['blaster',44,14,-2]])loot('weapon',x,y,z,weapon);
  for(const [weapon,x,y,z] of [['scatter',-42,7,30],['sidewinder',42,7,-30],['zooka',-43,14,-6],['hyper',42,14,7]])
    loot('ammo',x,y,z,weapon);
  loot('gold',-2,0,36);loot('silver',0,0,-35);
  loot('dual-blaster',-19.5,0,-32.4);
  loot('speed',30.14,0,36.5);
  for(const s of sides) {
    loot('health',s*49,0,31*s);
    loot('health',s*29,0,-24*s);
    loot('health',s*44,14,-34*s);
    loot('shield',s*12,0,29.85*s);
    loot('shield',s*45,0,-5*s);
  }
  loot('star',-48,0,-14);loot('star',48.59,0,12);loot('star',-48,14,-27);
}

export function buildAfterHours(scene,kit) {
  const park=arenaKit(scene,kit,'afterhours',{podiumAnchor:V(0,7.05,29),toneMappingExposure:.91});
  scene.background=new THREE.Color(0x743b84);
  scene.fog=new THREE.FogExp2(0x6d3874,.008);
  scene.environmentIntensity=.12;
  const key=kit.baseLighting(scene,0xbbaaff,0x914565,[31,85,33],68);
  for(const lamp of scene.children) {
    if(lamp.isHemisphereLight)lamp.intensity=1.01;
    if(lamp.isAmbientLight)lamp.intensity=.088;
  }
  key.color.setHex(0xffdaaf);
  key.intensity=1.21;
  key.castShadow=false;
  for(const s of sides) {
    const glow=new THREE.PointLight(s>0?0xff9d50:0xff309c,54,36,1.72);
    glow.position.set(s*26,5,0);scene.add(glow);
  }
  const aqua=new THREE.PointLight(0x46eeff,52,31,1.74);aqua.position.set(0,5,0);scene.add(aqua);
  galleries(park);
  skylight(park);
  escalators(park);
  for(const s of sides)glassElevator(park,s);
  fountain(park);
  arcade(park);
  cinema(park);
  foodCourt(park);
  skateHall(park);
  routes(park);
  const tile=terrazzo(scene,park.world);
  return park.finish({terrazzo:tile});
}
