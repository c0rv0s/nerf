import * as THREE from 'three';
import { Relief } from './relief.js';
import { cog } from './orrery-drive.js';

const tau=Math.PI*2, half=tau/4;
const iron=0x132138, teal=0x106473, blue=0x254482, red=0x8a3127;
const copper=0xcd622d, umber=0x602c28, brass=0xffad35, gold=0xffda80, black=0x100f23;
const flame=new THREE.Color(4.5,.57,.05), amber=new THREE.Color(3.8,1.93,.44);
const mint=new THREE.Color(.15,3.6,3.5), sea=new THREE.Color(.27,1.46,3.9);

function pipe(m,color,points,r,sides=7) {
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j];
    m.rod(color,a,b,r,r,sides);
    const len=Math.hypot(...b.map((v,i)=>v-a[i]));
    if(len>r*4){
      const end=k=>b.map((v,i)=>a[i]+(v-a[i])*r*k/len);
      m.rod(brass,end(.88),end(1.46),r*1.22,r*1.22,sides);
    }
  }
}

function louvers(m,x,y,z,width,height,light) {
  m.box(black,x,y,z,width,height,.1);
  for(let j=0;j<5;j++)m.box(light,x+(j-2)*width*.18,y,z+.06,width*.085,height*.76,.04);
  for(const s of [-1,1])m.box(copper,x,y+s*height*.51,z+.04,width*1.06,.069,.2);
}

function throat(frame,hull,k) {
  const color=[teal,umber,red,blue][k],lamp=[mint,amber,flame,sea][k];
  // Three openings opposite the bridge. The middle bay stays clear for the entire sprint.
  for(const side of [-1,1]) {
    const x=side*5.78;
    hull.at(x,0,-43).drum(color,.7,.6,5.61,10);
    frame.at(x,0,-43).turn([[.86,0,iron],[.86,.4,copper],[.67,.59,iron],[.8,.66,brass],
      [.8,.82,null],[.78,3.49,gold],[.78,3.64,lamp],[.76,4.26,brass],[.84,4.38,iron],[1.02,4.91,brass],[.92,5.83]],10);
    const corner=side*10.4;
    frame.box(iron,corner,6.2,-42.48,1.27,5.86,1.81);
    frame.box(brass,corner,5.82,-41.64,1.17,5.74,.29);
    frame.box(color,corner,5.76,-41.41,.81,5.63,.23);
    frame.box(lamp,corner,5.85,-41.26,.27,3.93,.12);
    for(const j of [-1,1]){
      const path=[[side*2.56,8.53,-43+j*.39],[side*4.05,7.89,-43+j*.39],
        [x,5.53,-43+j*.39],[x,4.48,-43+j*.39]];
      pipe(frame,brass,path,.19);
    }
    frame.slab(color,[[side*2.61,9.4],[side*2.61,8.64],[side*4.16,7.92],[x,5.27],
      [x+side*.63,4.9],[corner,6.74],[corner,9.4]],-43,1.41,iron);
    louvers(frame,side*7.84,7.8,-42.22,2.65,1.31,lamp);
    frame.rod(copper,[side*6.31,5.6,-42.1],[corner,6.98,-42.1],.31);
    for(const r of [43.8,59.1]){
      const stanchion=frame.at(r*Math.sin(.24*side),0,-r*Math.cos(.24));
      stanchion.turn([[.68,.57,brass],[.62,.78,null],[.65,2.76,lamp],[.68,3.14,gold],[.78,3.35]],10);
    }
  }
  frame.box(iron,0,8.32,-42.99,11.8,2.17,1.83);
  for(const s of [-1,1])frame.box(brass,0,8.32+s*1.03,-42.02,11.76,.18,.27);
  for(const x of [-9.75,9.75]){
    // Pipe runs follow the roof edge, well above the permanent perimeter route.
    pipe(frame,color,[[x,8.31,-43],[x,8.31,-53],[x*1.3,6.64,-57],[x*1.39,3.36,-57]],.35);
  }
}

// Overhead jib and hoist, above two solid counterweights.
function landing(m,h) {
  for(const s of [-1,1]){
    const crane=m.at(s*8.32,10,-54);
    h.at(s*8.32,10,-54).drum(iron,1.54,1.16,3.2,10);
    h.at(s*8.32,13.2,-54).drum(umber,.62,.54,8.17,8);
    crane.turn([[1.62,0,brass],[1.62,.34,red],[1.44,.45,iron],[1.44,2.41,brass],
      [1.51,2.64,red],[1.31,3.25,brass],[.81,3.44,null],[.82,8.66,iron],
      [1.25,9.26,brass],[1.19,9.64,red],[1.11,11.3,amber],[.6,11.52,amber],[0,12.6]],12);
    for(let j=0;j<5;j++) {
      const z=2.94-j*3;
      crane.rod(copper,[0,6.36,z],[0,7.64,z-1.5],.17);
      crane.rod(copper,[0,6.36,z-3],[0,7.64,z-1.5],.17);
    }
    crane.box(iron,0,6.36,-4.55,1.12,.41,15.4);
    crane.box(brass,0,7.64,-4.55,.59,.31,15.4);
    crane.rod(iron,[0,11.32,0],[0,7.66,-12.11],.094);
    crane.rod(brass,[0,7.66,-12.22],[0,.41,-12.22],.053);
    crane.box(umber,0,5.62,2.01,2,1.73,1.96);
    crane.at(0,6.76,-12.18,0,0,half).ring(brass,.81,.33,.94,12);
    crane.box(red,0,.03,-12.19,2.3,2.01,2.34);
    for(const x of [-.76,.76])crane.box(gold,x,.03,-12.19,.21,2.12,2.44);
    // Dockside freight chests rest on the existing solid benches.
    const chest=m.at(7*s,0,-54);
    for(const z of [-1.41,0,1.41]){
      chest.box(red,0,.73,z,2.07,1.17,1.27);
      for(const x of [-.61,.61])chest.box(brass,x,.73,z,.21,1.24,1.33);
    }
    chest.at(0,.66,2.53,0,half).drum(brass,.47,.4,.18,8);
  }
}

function engines(scene,m,h,vents,metal) {
  const gear=new Relief();
  cog(gear.at(0,0,0,0,half),1.62,16,.42,6,brass);
  gear.at(0,0,.12,0,half).turn([[0,0,red],[.49,0,copper],[.45,.24,amber],[.24,.39,flame],[0,.41]],12);
  gear.at(0,1.12,.16,0,half).drum(iron,.21,.19,.22,8);
  const model=gear.geometry(), wheels=[];
  for(const x of [-6,0,6]){
    const drum=m.at(x,0,-56);
    const stack=h.at(x,0,-56);
    const height=x===0?24:18;
    stack.box(iron,0,1.05,0,3.2,2.1,3.7);
    stack.at(0,2.1,0).drum(red,1.54,1.54,7.1,12);
    drum.turn([[1.56,2.08,brass],[1.64,2.33,null],[1.58,4.94,copper],[1.7,5.21,iron],[1.72,5.54,gold],
      [1.61,5.68,null],[1.63,7.88,brass],[1.83,8.04,iron],[2.09,9.17]],12);
    louvers(drum,0,1,1.88,2.53,1.16,flame);
    drum.at(0,3.61,1.35,0,half).turn([[.01,0,iron],[1.88,0,copper],[2.02,.19,black],
      [1.94,.34,flame],[1.74,.38,iron],[.53,.39,brass],[.32,.72,copper],[0,.73]],24);
    drum.at(0,6.79,1.42,0,half).turn([[.82,0,brass],[.93,.21,copper],[.73,.34,amber],[.57,.38,iron],[0,.4]],16);
    drum.rod(black,[0,6.79,1.86],[.43*Math.cos(x*2.54),7.14,1.86],.09,.039);
    for(const s of [-1,1]){
      const a=s*1.76;
      pipe(drum,copper,[[s*.86,5.8,0],[a,5.8,0],[a*1.15,6.54,0],[a*1.15,9.23,0]],.36);
    }
    const wheel=new THREE.Mesh(model,metal);
    wheel.rotation.order='YXZ';
    wheel.rotation.y=half;
    wheel.name='Boiler flywheel';
    wheel.position.set(-53.97,3.61,-x);
    scene.add(wheel);
    wheels.push(wheel);
    // Flues continue through the roof as usable cover.
    stack.at(0,10,0).turn([[0,0,iron],[2.16,0,iron],[2.16,3,red],[1.58,4,red],
      [1.11,height-11,iron],[1.36,height-10,iron],[0,height-10]],12);
    for(const dy of [10.44,12.78,14.24,height-1.13]){
      drum.at(0,dy,0).ring(brass,dy<=13?2.16:dy<15?1.48:1.21,.29,.31,12);
    }
    drum.at(0,height,0).turn([[1.39,-.46,flame],[1.44,.09,brass],[1.29,.19,black],[0,.21]],12);
    for(let i=0;i<12;i++)drum.at(0,0,0,i*tau/12).box(flame,0,11.62,2.11,.33,1.6,.12);
    vents.push([-56,height,-x,.42]);
  }
  for(const s of [-1,1]){
    pipe(m,brass,[[s*1.9,14,-56],[s*2.63,15.25,-56],[s*3.21,15.25,-56],[s*4.5,14,-56]],.47);
    pipe(m,copper,[[s*1.25,7.31,-56],[s*4.78,7.31,-56]],.42);
  }
  return t=>{
    for(let i=0;i<wheels.length;i++)wheels[i].rotation.z=t*(i===1?-1.4:.86);
  };
}

function observatory(m,h) {
  // Sleeves on the lower refractor and its equatorial mount.
  const scope=m.at(0,3.3,-53,0,.42-half);
  for(const y of [-2.84,-2.4,-.8,.7,1.12,2.16,2.88]){
    scope.at(0,y,0).ring(y===.7?mint:brass,1.33,.12,.12,20);
  }
  for(const side of [-1,1]){
    const station=m.at(side*7,0,-51);
    louvers(station,0,1,1.51,1.84,1.31,mint);
    station.box(brass,0,1.92,0,2.11,.29,3.04);
    m.rod(copper,[side*1.16,.42,-53],[side*1.52,3.25,-53],.31,.24);
    const wheel=m.at(side*1.45,3.3,-53,0,0,-side*half);
    wheel.drum(brass,.85,.68,.41,12);
    wheel.at(0,.39,0).drum(mint,.39,.33,.13,12);
  }
  // A working astrolabe fills the open eastern roof.
  const base=h.at(0,10,-55);
  base.turn([[0,0,iron],[3.33,0,teal],[3.21,1.44,brass],[2.96,1.76,iron],[2.66,2.57,teal],
    [2.13,2.89,brass],[1.28,3.48,teal],[.88,6.93,brass],[0,6.93]],20);
  for(let i=0;i<12;i++){
    const marker=m.at(0,10,-55,i*tau/12);
    marker.box(i%3?gold:mint,0,.86,3.24,.24,.81,.12);
  }
  const astrolabe=m.at(0,17.27,-55,.39);
  astrolabe.turn([[0,-2.12,teal],[1.43,-1.47,mint],[1.49,-1.27,teal],[1.94,-.42,gold],
    [2,0,brass],[1.94,.42,teal],[1.34,1.47,mint],[0,2.1]],20);
  for(const [r,angle,color] of [[2.34,half,brass],[2.81,.81,mint],[3.57,-1.24,brass]]){
    const band=astrolabe.at(0,0,0,angle*.54,angle);
    band.ring(color,r,.23,.2,32);
    for(let j=0;j<16;j++)band.at(0,0,0,tau*j/16).box(amber,0,0,r,.17,.28,j%4?.37:.84);
  }
  h.at(0,17.25,-55).turn([[0,-2.1,teal],[1.28,-1.42,teal],[1.92,0,teal],[1.28,1.42,teal],[0,2.07]],12);
}

function archive(m,h) {
  for(const side of [-1,1]){
    const station=m.at(side*5,0,-49);
    louvers(station,0,.76,1.02,2.18,.88,sea);
    station.box(blue,0,1.7,0,2.13,.061,1.41);
    // Chart lamps and a gilt hood over each bookcase.
    const bank=m.at(0,0,0,-side*.18);
    bank.box(umber,0,5.33,-56.82,7.42,.33,1.89);
    bank.box(gold,0,5.12,-55.87,7.09,.15,.26);
    bank.slab(blue,[[-3.76,5.47],[0,6.97],[3.76,5.47]],-56.83,1.82,brass);
    bank.at(0,5.98,-55.9,0,half).drum(amber,.39,.29,.2,10);
    for(const x of [-3.43,3.43])bank.box(copper,x,2.75,-55.9,.16,5.31,.14);
  }
  h.at(0,0,-56.6).drum(blue,1.82,1.6,1.43,12);
  m.at(0,0,-56.6).turn([[1.85,.09,brass],[1.83,.31,null],[1.69,1.29,brass],[1.84,1.42,sea],[0,1.51]],16);
  const map=m.at(0,4.43,-56.61,.17,.62,-.23);
  map.ring(brass,2.81,.11,.23,24);
  map.at(0,0,0,.71,1.37).ring(mint,2.61,.1,.15,24);
  map.turn([[0,-1.97,blue],[1.36,-1.39,sea],[1.44,-1.26,teal],[1.84,-.45,brass],[1.85,.16,teal],
    [1.67,.83,blue],[1.28,1.41,mint],[0,1.96]],20);
  h.at(0,4.43,-56.61).turn([[0,-1.97,blue],[1.34,-1.31,blue],[1.82,0,blue],[1.33,1.32,blue],[0,1.95]],12);
}

export function workshops(scene,world,m,metal,collider,vents){
  machineHall(m);
  const shell=Relief.solids();
  let turn;
  for(let k=0;k<4;k++){
    const bay=m.at(0,0,0,-half*(k+1));
    const solid=shell.at(0,0,0,-half*(k+1));
    throat(bay,solid,k);
    if(k===1)landing(bay,solid);
    if(k===2)turn=engines(scene,bay,solid,vents,metal);
    if(k===0)observatory(bay,solid);
    if(k===3)archive(bay,solid);
  }
  const mesh=shell.mount(scene,'Workshop castings',metal,true);
  shell.collide(world,mesh,collider);
  return turn;
}

function machineHall(m) {
  for(let i=0;i<8;i++){
    const angle=(i+.5)*tau/8;
    const post=m.at(0,0,0,-angle).at(15.25,0,0);
    post.turn([[.98,.34,copper],[1.02,.58,brass],[.71,.88,iron],[.68,1.31,copper],[.68,1.56,null],
      [.73,5.71,gold],[.8,5.97,red],[.77,6.29,copper],[.77,8.33,brass],[1.16,8.71,iron],[1.28,8.91,null],
      [.91,10,gold],[.91,10.19,copper],[.66,10.53,null],[.69,12.52,brass],[.79,12.79,mint],
      [.79,13.32,iron],[.97,13.53,brass],[1.35,14.58]],10);
    for(let j=0;j<4;j++){
      const valve=post.at(0,0,0,j*half);
      valve.box(j%2?gold:mint,0,3.49,.62,.17,3.66,.089);
      valve.box(iron,0,7.2,.77,.37,1.52,.17);
    }
  }
  for(let k=0;k<4;k++){
    const bay=m.at(0,0,0,k*half);
    // Catwalk fascias and bearing blocks below the rotating switch.
    for(const z of [-15.98,k%2?-11.94:-9.94]){
      bay.box(iron,0,9.39,z,22,1.12,.17);
      for(const y of [8.94,9.82])bay.box(copper,0,y,z,22.23,.12,.25);
      for(let x=-10;x<=10;x+=2)bay.box(x%4?amber:brass,x,9.43,z,.97,.19,.24);
    }
    const brake=bay.at(0,0,0,Math.PI/4).at(0,0,-7);
    for(const s of [-1,1]){
      const wall=brake.at(0,0,0,s<0?Math.PI:0);
      wall.box(copper,0,.81,1.72,2.22,1.61,.19);
      wall.box(iron,0,.81,1.84,1.9,1.31,.13);
      wall.at(0,.85,1.92,0,half).turn([[.57,0,gold],[.66,.06,black],[.53,.17,teal],
        [.27,.21,amber],[0,.22]],12);
      const side=brake.at(0,0,0,s*half);
      louvers(side,0,.86,1.06,2.69,1.19,mint);
    }
    brake.box(copper,0,1.71,0,2.25,.26,3.57);
    brake.box(brass,0,1.83,0,2.09,.16,3.39);
  }
  m.turn([[2.71,.03,copper],[2.73,.23,brass],[2.68,.32,null],[2.66,.72,teal],
    [2.69,.88,amber],[2.72,1.04,copper],[2.86,1.19,gold],[2.79,1.41]],32);
  for(let i=0;i<24;i++){
    m.at(0,0,0,i*tau/24).box(i%3?brass:mint,0,.55,2.64,.29,.59,.22);
  }
  // Bind stair nosings to the slope so they read even at grazing angles.
  for(const sign of [-1,1]){
    const stair=m.at(10*sign,5,0,0,-Math.atan(10/18));
    for(let i=0;i<20;i++){
      const z=(i-9.5)*Math.hypot(10,18)/20;
      stair.box(iron,0,.018,z,3.9,.039,.146);
      stair.box(i%5?copper:mint,0,.037,z,3.86,.032,.049);
    }
    for(const s of [-1,1]){
      stair.box(brass,s*1.93,-.15,0,.15,.47,20.58);
      stair.box(mint,s*1.78,.039,0,.076,.054,20.58);
    }
  }
}
