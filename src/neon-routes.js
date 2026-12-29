import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';
import { Parts } from './toy-parts.js';
import { connectRail } from './grind.js';
import { citySurface } from './neon-boulevard.js';

const pi=Math.PI, cyan=0x29ecff, pink=0xff349b, mango=0xffb42a, plum=0xa445ff;
const steel=0x292451;
const lit=(color,strength=2.1)=>new THREE.Color(color).multiplyScalar(strength);
function trim(scene,parts,name){
  const m=new THREE.Mesh(parts.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  m.name=name;
  scene.add(m);
  return m;
}

// The wheel stands beyond the causeway. Its gondolas stay upright as the rim turns.
function pier(scene,world,x,z) {
  const dock=new Parts(), spokes=new Parts(), cabins=new Parts();
  const h=43,r=33,n=24;
  dock.box(0x161334,x,-3,z,37,12,89);
  dock.box(lit(cyan),x,3.08,z,37.18,.22,89.18);
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      dock.link(steel,[x+s*5,h,z],[x+s*10,3,z+t*18],1.12,1.9);
      dock.link(lit(pink),[x+s*6,h,z],[x+s*11,3,z+t*18],.18);
    }
    for(const [radius,width,c] of [[r+.4,.19,cyan],[r-2,.22,pink],[r*.4,.2,mango],[5,.43,pink]]){
      spokes.paint(new THREE.TorusGeometry(radius,width,4,72).rotateY(pi/2),lit(c,3),s*2.45,0,0);
    }
  }
  spokes.link(lit(mango),[-8,0,0],[8,0,0],2.3);
  const positions=[];
  for (let i=0;i<n;i++){
    const a=i*2*pi/n;
    const rim=(x,angle)=>[x,r*Math.sin(angle),r*Math.cos(angle)];
    spokes.link(i%2?lit(pink):lit(cyan),[0,0,0],rim(0,a),.115,.13,4);
    spokes.link(lit(0xffec8e),rim(-2.45,a),rim(2.45,a),.17);
    spokes.link(lit(plum),rim(2.45,a),rim(-2.45,a+pi/12),.13);
    for(const s of [-1,1]){
      spokes.link(lit(cyan,1),rim(s*2.45,a),[s*2.45,13*Math.sin(a+.48),13*Math.cos(a+.48)],.09,.09,4);
    }
    positions.push(a);
  }
  cabins.box(0x2c2058,0,-1.74,0,4.3,3.08,3.2);
  cabins.box(lit(mango),0,-1.53,0,4.47,1.3,3.3);
  cabins.box(lit(pink),0,-3.28,0,4.49,.27,3.41);
  const pods=new THREE.InstancedMesh(cabins.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}),n);
  pods.name='Bay gondolas';
  pods.frustumCulled=false;
  scene.add(pods);
  trim(scene,dock,'Pier');
  const wheel=trim(scene,spokes,'Sky wheel');
  wheel.position.set(x,h,z);
  const m=new THREE.Matrix4();
  const turn=(dt,t)=>{
    const angle=t*.118;
    wheel.rotation.x=-angle;
    positions.forEach((a,i)=>pods.setMatrixAt(i,m.makeTranslation(x,h+r*Math.sin(a+angle),z+r*Math.cos(a+angle))));
    pods.instanceMatrix.needsUpdate=true;
  };
  turn(0,0);
  world.anim.push(turn);
  (world.matchLights ||= []).push(wheel.material,pods.material);
}

function galleria(parts) {
  const gold=lit(0xffc060), glass=0x1b183b, peach=lit(0xff7559);
  parts.box(glass,-12,4.8,21.42,28,1.51,1.11);
  for(const [y,z,w,color] of [[4.16,20.8,28,gold],[4.41,20.8,28,peach],[5.43,20.8,28,gold]]) {
    parts.box(color,-12,y,z,w,.114,.15);
  }
  for(const x of [-18,-6]) {
    for(const s of [-1,1]) {
      parts.box(glass,x+s*2.22,2.01,21.86,.43,4.02,.28);
      parts.box(gold,x+s*2.1,2.01,21.68,.1,4,.11);
      for(let j=0;j<3;j++){
        const dx=s*(1.23-j*.36);
        parts.link(gold,[x+dx,5.17,20.78],[x+dx-s*.32,4.65,20.78],.072);
      }
    }
    for(const z of [22.08,23.3])parts.box(gold,x,3.97,z,3.99,.051,.096);
    for(let i=0;i<5;i++){
      parts.box(peach,x,.018,21.58+i*.64,3.95,.009,.088);
    }
  }
  parts.tube(glass,-12,5.97,21.08,2.17,2.17,.85,32);
  parts.paint(new THREE.TorusGeometry(2,.085,6,48),gold,-12,5.97,20.61);
  parts.paint(new THREE.CircleGeometry(1.1,24,0,pi),peach,-12,5.79,20.6);
  for(let i=0;i<13;i++) {
    const angle=i*pi/12;
    const at=r=>[-12+r*Math.cos(angle),5.79+r*Math.sin(angle),20.6];
    parts.link(gold,at(1.24),at(1.78),.046,.082,5);
  }
  for(let j=0;j<3;j++) parts.box(j?peach:gold,-12,5.55-j*.32,20.6,3.49-j*.5,.15,.071);
}

export function skyline(scene,world) {
  const batch=new EnvironmentBatch(scene);
  const windows=citySurface('rooms',{color:0x46365f});
  const details=new Parts(), blink=new Parts();
  const ink=0x171334;
  const tower=(x,z,w,h,d,accent,i)=>{
    batch.box(x,h/2-5,z,w,h+10,d,windows);
    for(const s of [-1,1]) {
      const dx=s*(w*.5+.09);
      details.box(ink,x+dx,h*.55,z,1.12,h*.96,d*.54);
      details.box(lit(accent),x+dx*1.07,h*.67,z,.62,h*.72,.87);
      details.box(ink,x,h*.5,z+s*(d*.5+.07),w*.35,h,.7);
      details.box(lit(accent),x,h*.65,z+s*(d*.5+.49),.49,h*.71,.36);
    }
    for(let j=0;j<3;j++){
      const scale=.97-j*.21;
      batch.box(x,h+1.7+j*3.4,z,w*scale,3.4,d*scale,windows);
      details.box(lit(accent),x,h+.14+j*3.4,z,w*scale+.35,.31,d*scale+.35);
    }
    const spire=6+i%5*4;
    details.box(ink,x,h+10+spire*.5,z,1.2,spire,1.2);
    blink.box(lit(0xff202e,4.5),x,h+10+spire,z,.95,1.16,.95);
    if(i%4===0)for(let j=0;j<3;j++){
      const rad=w*(.54-.16*j);
      details.paint(new THREE.TorusGeometry(rad,.38,5,24).rotateX(pi/2),lit(accent),x,h+11+j*1.5,z);
    }
  };
  for(let i=0;i<42;i++){
    const a=i*pi/21,r=186+i%4*13;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    // Preserve the sunset and the open water behind the wheel.
    if(x<-64 && z>-119 && z<68) continue;
    const height=31+(i*31%54)+(i%7===0?39:0);
    tower(x,z,14+i%3*4,height,21-i%3*2,[mango,cyan,plum,pink][i%4],i);
  }
  tower(-157,87,21,82,18,pink,2);
  tower(-184,103,22,93,17,cyan,3);
  for(const y of [53,55]){
    details.link(ink,[-157,y,87],[-184,y,103],1.6);
    details.link(lit(mango),[-155,y+1,86],[-182,y+1,102],.26);
  }
  batch.flush('Uptown towers');
  galleria(details);
  trim(scene,details,'Skyline trim');
  const red=trim(scene,blink,'Air beacons');
  world.anim.push((dt,t)=>red.material.color.setScalar(.16+Math.pow(.5+.5*Math.cos(t*3.1),4)));
  pier(scene,world,-178,-87);
}

export function roofLinks(scene,world,pk) {
  const lights=new Parts(),metal=new Parts();
  const route=(color,points)=>{
    const foot=([x,y,z])=>[x,y-1,z];
    const a=foot(points[0]), b=foot(points.at(-1));
    const rail=connectRail(world,points,a,b);
    const lower=(p,offset)=>[p.x,p.y-offset,p.z];
    for(const {a,b} of rail.segments) {
      metal.link(steel,lower(a,.26),lower(b,.26),.23);
      lights.link(lit(color),lower(a,.047),lower(b,.047),.091);
      lights.link(lit(color),lower(a,.5),lower(b,.5),.069);
    }
    for(const [x,y,z] of [a,b]){
      metal.box(steel,x,y+.34,z,.62,.67,.62);
      lights.box(lit(color),x,y+.41,z,.67,.19,.67);
      lights.paint(new THREE.TorusGeometry(1.14,.069,4,24).rotateX(pi/2),lit(color),x,y+.027,z);
    }
  };
  // Back-alley line. Three transfers climb from the hotel to Laser Palms.
  route(cyan,[[-61,13,-42],[-61,13,-48],[-58,14,-54],[-53,14,-57],[-48,13,-58],[-41,11,-58]]);
  route(pink,[[-34,11,-56],[-29,11,-56],[-22,12,-56],[-13,15,-57],[-4,16,-58],[9,15,-58]]);
  route(cyan,[[14,15,-56],[17,15,-56],[22,17,-56],[26,22,-56],[26,27,-54],[24,29,-51],[22,29,-46]]);
  // A high line jumps the moving train. Two shorter lines meet at the marina.
  route(mango,[[66,11,27],[66,11,23],[65,14,17],[62,19,10],[61,21,2],[61,21,-6],
    [63,20,-14],[63,18,-22],[61,17,-29]]);
  route(pink,[[-21,35,46],[-23,35,50],[-26,33,54],[-29,28,57],[-33,20,59],[-36,16,60],[-40,15,60]]);
  route(plum,[[-55,25,41],[-54,25,45],[-53,23,49],[-49,19,52],[-45,16,54],[-41,15,54]]);
  // Transfer the isolated jump platform onto Central's south concourse.
  route(cyan,[[-38,11,17.6],[-35,11.6,14],[-32,12.5,10],[-26,13,6],[-19,12,5.3],[-14,11,5.3],[-8,11,5.3]]);
  pk(world,'health',-37,10.2,-57);
  pk(world,'speed',12,14.2,-56);
  pk(world,'dual-blaster',-38,14.2,57);
  // Rooftop units, with illuminated vents readable from the approaches.
  for(const [x,y,z,color] of [[22,28,-43,cyan],[-20,34,30,pink]]){
    for(const s of [-1,1]){
      for(let i=0;i<6;i++){
        metal.box(0x090b23,x+s*1.52,y+.58+i*.31,z,.06,.19,2.21);
        metal.box(0x090b23,x,y+.58+i*.31,z+s*1.52,2.21,.19,.06);
      }
    }
    for(const h of [.18,2.78]){
      lights.box(lit(color),x,y+h,z,3.08,.066,3.08);
    }
    metal.paint(new THREE.CylinderGeometry(1.2,1.32,.21,12),steel,x,y+3.11,z);
    for(const r of [.42,.72,.97])lights.paint(new THREE.TorusGeometry(r,.04,4,24).rotateX(pi/2),lit(color),x,y+3.24,z);
  }
  for(const [x,y,z,w,d,color] of [[32,28,-35,26,26,cyan],[-58,24,33,22,22,plum],
    [32,18,34,22,22,pink],[-58,12,-35,26,26,mango],[62,16,-32,18,18,cyan],
    [-36,10,-60,14,14,pink],[-38,14,58,14,14,plum],[12,14,-58,12,12,cyan]]) {
    for(const s of [-1,1]){
      lights.box(lit(color),x+s*(w/2-.62),y+.012,z,.081,.016,d-1.1);
      lights.box(lit(color),x,y+.012,z+s*(d/2-.62),w-1.36,.016,.081);
      for(const t of [-1,1])for(const u of [0,1,2]){
        lights.box(lit(color,1.2),x+s*(w/2-1.2-u*.43),y+.012,z+t*(d/2-1.71),.17,.023,1.4);
      }
    }
  }
  trim(scene,metal,'Roof decks');
  const lanes=trim(scene,lights,'Roof lines');
  world.matchLights.push(lanes.material);
}
