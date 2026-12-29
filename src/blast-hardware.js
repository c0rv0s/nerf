import * as THREE from 'three';
import { Parts } from './toy-parts.js';
import { EnvironmentBatch } from './environment-design.js';

const ink=0x11102e, violet=0x34305c, steel=0x716f9a;
const cyan=0x22eaff, lime=0xbaff29, orange=0xff5712, pink=0xff319f, lilac=0xaf6aff;
const lit = color => new THREE.Color(color).multiplyScalar(2.3);
const rooms=[
  ['THE CORE',0xff9012],['PULSE RANGE',pink],['COOLANT RUN',cyan],
  ['VECTOR BAY',lime],['FURNACE',orange],['LAUNCH LAB',lilac],
];

function directory() {
  const c=document.createElement('canvas');
  c.width=1024;c.height=192*rooms.length;
  const g=c.getContext('2d');
  for(const [i,[name,color]] of rooms.entries()){
    const paint='#'+color.toString(16).padStart(6,'0');
    g.fillStyle='#0d0b28';g.fillRect(0,0,1024,192);
    g.save();g.transform(1,0,-.28,1,0,0);
    g.fillStyle=paint;g.fillRect(-5,0,267,192);
    for(let j=0;j<5;j++) g.fillRect(954+j*32,0,10+j*4,192);
    g.restore();
    g.fillStyle='#100d30';g.textAlign='center';g.textBaseline='middle';
    g.font='138px Russo,Arial';g.fillText('0'+(i+1),116,91,174);
    g.font='italic 900 111px Kanit,Arial';g.fillStyle='#fff9e3';g.fillText(name,577,88,618);
    g.fillStyle=paint;g.fillRect(0,4,1024,8);g.fillRect(0,175,1024,12);
    for(let j=0;j<8;j++)g.fillRect(684+j*21,148,15,6);
    g.translate(0,192);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  return new THREE.MeshBasicMaterial({map,toneMapped:false});
}

// Chunky angled jambs attach to the outside of the existing passage.
function gates(batch,metal,lights) {
  const signs=directory();
  const sign=(i,width,yaw,x,y,z)=>{
    const panel=new THREE.PlaneGeometry(width,width*192/1024);
    const uv=panel.attributes.uv;
    for(let n=0;n<uv.count;n++)uv.setY(n,1-(i+.01+.98*(1-uv.getY(n)))/rooms.length);
    batch.add(panel.rotateY(yaw).translate(x,y,z),signs);
  };
  for(const [x,y,z,yaw,i,width,height] of [
    [-24.16,0,-26,Math.PI/2,1,8,10],[-24.16,0,26,Math.PI/2,3,8,10],
    [29.16,0,0,-Math.PI/2,2,8,10],
    [29.16,0,-26,-Math.PI/2,2,8,10],[29.16,0,26,-Math.PI/2,2,8,10],
    [-8,0,-27.16,0,4,8,8],[16,0,-27.16,0,4,8,8],
    [-8,0,27.16,Math.PI,5,8,8],[16,0,27.16,Math.PI,5,8,8],
    [-50,0,-.86,Math.PI,3,8,10],[-50,0,.86,0,1,8,10],
    [30.86,0,0,Math.PI/2,0,8,10],
    [-25.86,0,26,-Math.PI/2,0,8,10],[-25.86,0,-26,-Math.PI/2,0,8,10],
    [-24.16,0,-37,Math.PI/2,1,8,6],[-25.86,0,-37,-Math.PI/2,4,8,6],
    [-8,0,28.86,0,0,8,8],[-8,0,-28.86,Math.PI,0,8,8],
  ]) {
    const color=rooms[i][1];
    const tr = (u,v,w) => [x+u*Math.cos(yaw)+w*Math.sin(yaw),y+v,z-u*Math.sin(yaw)+w*Math.cos(yaw)];
    const box=(part,c,u,v,w,a,b,d) => part.paint(new THREE.BoxGeometry(a,b,d).rotateY(yaw),c,...tr(u,v,w));
    // The side doors meet the cross walls. Keep their signs on the central gate.
    const signed=x!==29.16 || z===0;
    const h=height+1.37;
    if(signed) {
      box(metal,ink,0,h,.03,12.3,2.76,.58);
      box(metal,violet,0,h+1.49,.03,10,.22,.5);
      box(lights,lit(color),0,h-1.18,.35,10.9,.11,.1);
      sign(i,11.4,yaw,...tr(0,h,.355));
    }
    for(const s of [-1,1]) {
      const a=s*(width/2+.52);
      box(metal,ink,a,height/2,.08,.98,height,.48);
      box(metal,steel,a,height*.48,.34,.47,height*.95,.06);
      box(lights,lit(color),a-s*.3,height*.48,.4,.11,height*.94,.1);
      for(const t of [1.2,height-1.2]){
        box(metal,violet,a+s*.3,t,.38,1.36,2.35,.39);
        for(let j=-1;j<=1;j++)box(lights,lit(color),a+s*.3,t+j*.31,.6,.78,.103,.07);
      }
      metal.link(steel,tr(a, height-2.6,.25),tr(a+s*1.73,height,.22),.26,.22);
    }
  }
  // Crossline. Direction signs sit on the approach walls, clear of the rider.
  for(const s of [-1,1]) {
    const i=s<0 ? 4 : 5, color=lit(rooms[i][1]);
    for(const [x,dir] of [[-12.4,1],[15,-1]]) {
      metal.box(ink,x,-2.83,s*4.04,7.4,1.54,.19);
      sign(i,6.88,s<0?0:Math.PI,x,-2.83,s*3.93);
      for(const offset of [4.18,4.92]) for(const dy of [-.59,.59]) {
        const a=x+dir*offset;
        lights.link(color,[a,-2.83+dy,s*3.94],[a+dir*.56,-2.83,s*3.94],.084,.084,5);
      }
    }
    for(const dir of [-1,1]){
      const x=-2.5+dir*3.29;
      lights.box(color,x,-2.9,s*4.14,.14,3.58,.13);
      for(let k=0;k<4;k++) {
        const z=s*(8.5+k*6.8);
        lights.link(color,[x-dir*.1,-2.42,z],[x-dir*1.29,-1.23,z],.063);
        lights.box(color,x-dir*2.29,-1.23,z,2.02,.078,.19);
        lights.box(color,x-dir*2.29,-4.977,z,.19,.035,2.06);
      }
    }
  }
}

function turbine(scene,world,metal,lights,x,y,z,r,color,yaw){
  const axis=(u,v,w)=>[x+u*Math.cos(yaw)+w*Math.sin(yaw),y+v,z-u*Math.sin(yaw)+w*Math.cos(yaw)];
  const face=g=>g.rotateY(yaw);
  metal.paint(face(new THREE.CylinderGeometry(r,r*1.08,.46,16).rotateX(Math.PI/2)),ink,...axis(0,0,.23));
  for(const [size,tube,depth,c] of [[1,.2,.45,steel],[.9,.12,.47,violet],[.35,.16,.58,steel]]) {
    metal.paint(face(new THREE.TorusGeometry(size*r,tube,6,32)),c,...axis(0,0,depth));
  }
  lights.paint(face(new THREE.TorusGeometry(r*.82,.08,5,40)),lit(color),...axis(0,0,.54));
  const fan=new Parts();
  for(let j=0;j<12;j++){
    const a=Math.PI*j/6;
    const x0=Math.cos(a), y0=Math.sin(a);
    const blade = new THREE.BoxGeometry(r*.56,r*.135,.12).rotateX(.31).rotateZ(a+.35);
    fan.paint(blade,0x666289,x0*r*.54,y0*r*.54,0);
    fan.box(color,x0*r*.67,y0*r*.67,.09,.17,.17,.14);
    const g=new THREE.BoxGeometry(r*.093,.54,.27).rotateZ(a);
    metal.paint(face(g),violet,...axis(x0*r*.965,y0*r*.965,.68));
  }
  const rotor=new THREE.Mesh(fan.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,metalness:.3,roughness:.38}));
  rotor.position.set(...axis(0,0,.74));rotor.rotation.order='YXZ';rotor.rotation.y=yaw;
  scene.add(rotor);
  world.anim.push((dt,t)=>{rotor.rotation.z=t*(x<0?-.57:.57);});
  lights.paint(face(new THREE.CircleGeometry(r*.22,24)),lit(color),...axis(0,0,.89));
  metal.paint(face(new THREE.CircleGeometry(r*.16,24)),ink,...axis(0,0,.92));
}

// Each bullseye breaks into nine painted foam tiles. The synchronized target
// cooldown drives both the fracture and the final reassembly.
function targetBank(scene,world,metal,lights,addScoreTarget) {
  const size=4.7;
  for (const x of [-65,-52,-39]) {
    const y=3.58, z=-56.58;
    const screen=addScoreTarget(scene,world,x,y,z,size);
    if (!screen) continue;
    const target=world.scoreTargets.at(-1);
    target.points=100;
    screen.removeFromParent();
    screen.geometry.dispose();
    const g=new THREE.PlaneGeometry(size,size,3,3).toNonIndexed();
    const tile=new THREE.Mesh(g,screen.material);
    tile.position.set(x,y,z);
    scene.add(tile);
    target.mesh=tile;
    metal.box(ink,x,y,z-.23,5.27,5.27,.39);
    for(const side of [-1,1]) {
      metal.box(steel,x+side*2.79,y,z-.19,.31,6,.47);
      lights.box(lit(pink),x+side*2.78,y,z+.07,.17,4.7,.07);
    }
    const pos=g.attributes.position, original=pos.array.slice();
    pos.setUsage(THREE.DynamicDrawUsage);
    tile.frustumCulled=false;
    let prev=-1;
    world.anim.push(()=>{
      const age=target.cooldownDuration-target.cooldown;
      const u=target.active ? 0 : Math.min(1,age/.56,target.cooldown/.62);
      if(u===prev) return;
      tile.visible=u<1;
      prev=u;
      for(let i=0;i<9;i++){
        const tx=(i%3-1)*size/3,ty=(1-Math.floor(i/3))*size/3;
        const a=u*(i%2?4:-4),scale=1-u*u;
        for(let j=i*6;j<(i+1)*6;j++){
          const dx=original[j*3]-tx,dy=original[j*3+1]-ty;
          pos.setXYZ(j,tx*(1+u*.6)+scale*(dx*Math.cos(a)-dy*Math.sin(a)),
            ty*(1+u*.38)+1.45*u-3*u*u+scale*(dy*Math.cos(a)+dx*Math.sin(a)),
            u*(3+.8*Math.cos(i*3.7)));
        }
      }
      pos.needsUpdate=true;
    });
  }
}

export function fitTrainingRooms(scene,world,addScoreTarget) {
  const batch=new EnvironmentBatch(scene), metal=new Parts(), lights=new Parts();
  gates(batch,metal,lights);
  targetBank(scene,world,metal,lights,addScoreTarget);
  const pi=Math.PI;
  // Turbine intakes above the two furnaces. Three open trusses cross the flue.
  for(const x of [-12,16]) turbine(scene,world,metal,lights,x,9,-56.9,4.31,orange,0);
  for(const x of [-16,1,18]) {
    for(const z of [-51,-34]){
      metal.link(steel,[x,9,z< -42 ? -56.7 : -28.9],[x,13.4,z],.42,.29);
      metal.link(violet,[x-.91,9,z< -42 ? -56.7 : -28.9],[x-.91,13.4,z],.31);
    }
    metal.box(ink,x,13.46,-42.65,1.6,.9,26);
    for(const dx of [-.53,.53])lights.box(lit(orange),x+dx,12.94,-42.65,.17,.14,24);
  }
  // A spinning aim dial hangs around the upper prize. The center stays open.
  const dial=new Parts();
  for(let i=0;i<32;i++){
    const a=i*pi/16;
    const r=10.34;
    dial.paint(new THREE.BoxGeometry(.57,.22,i%4===0?1.88:.51).rotateY(a),
      i%4===0?lit(orange):lit(cyan),Math.sin(a)*r,0,Math.cos(a)*r);
  }
  const rotor=new THREE.Mesh(dial.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  rotor.position.set(2,20.82,-7);
  scene.add(rotor);
  world.anim.push((dt,t)=>{rotor.rotation.y=t*.21;});
  for(const [r,y,t] of [[9.17,21.1,.32],[11.42,21.1,.26],[10.27,22.12,.61]]) {
    metal.paint(new THREE.TorusGeometry(r,t,8,64).rotateX(pi/2),violet,2,y,-7);
    lights.paint(new THREE.TorusGeometry(r,.079,6,64).rotateX(pi/2),lit(r>10?cyan:orange),2,y-t,-7);
  }
  // Hoop gantries distinguish the rail workshop from the target slalom.
  for(const z of [7,17,27]) {
    metal.link(violet,[-66,22,z],[-63,9,z],.52,.42);
    metal.link(violet,[-34,22,z],[-37,9,z],.52,.42);
    metal.link(ink,[-63,9,z],[-59,14,z],.55);
    metal.link(ink,[-37,9,z],[-41,14,z],.55);
    metal.box(violet,-50,14,z,19,.96,.96);
    for(const side of [-1,1]){
      lights.link(lit(lime),[-50+side*12.5,8.9,z],[-50+side*8.6,13.5,z],.16);
      lights.box(lit(lime),-50+side*5.18,13.48,z,7.1,.18,.21);
    }
    for(const x of [-63,-37]){
      metal.box(ink,x,7.8,z,2.3,3,2);
      for(let j=0;j<3;j++)lights.box(lit(lime),x,7+j*.58,z,2.34,.19,2.04);
    }
  }
  // Coolant columns and animated impellers.
  for(const z of [-37,37]){
    turbine(scene,world,metal,lights,30.9,15.7,z,5.5,cyan,pi/2);
  }
  for(const x of [41,62])for(const z of [-13,13]) {
    for (const y of [9,18,22]) {
      metal.paint(new THREE.CylinderGeometry(1.38,1.53,1,12),steel,x,y,z);
      lights.paint(new THREE.CylinderGeometry(1.35,1.35,.22,12),lit(cyan),x,y-.61,z);
    }
    metal.paint(new THREE.CylinderGeometry(1.1,1.1,15.44,12),violet,x,16.28,z);
    for (let i=0;i<6;i++) {
      const a=i*pi/3;
      lights.box(lit(cyan),x+1.08*Math.cos(a),16,z+1.08*Math.sin(a),.094,14,.094);
    }
  }
  for(const side of [-1,1]) {
    metal.box(ink,-67.5,3.74,side*.83,18.96,.48,.31);
    lights.box(lit(cyan),-67.5,3.73,side*1.01,18.42,.14,.12);
    for(let i=0;i<4;i++){
      const x=-62.5-2.84*i, z=side*.84;
      lights.link(lit(cyan),[x-.68,5.85,z],[x,5.05,z],.12);
      lights.link(lit(cyan),[x+.68,5.85,z],[x,5.05,z],.12);
    }
  }
  // Power tunnel and launch chamber.
  for(const x of [-54,-48,-42,-36,-30,-24,-18,6,9,21,27]) for(const side of [-1,1]){
    if((x===-30 && side<0) || (x===6 && side>0))continue;
    metal.box(violet,x,-3,side*3.92,.41,3.95,.32);
    metal.link(steel,[x,-2.59,side*3.85],[x,-1.19,side*2.38],.23);
    lights.link(lit(cyan),[x,-2.73,side*3.68],[x,-1.35,side*2.26],.07);
    lights.box(lit(cyan),x,-1.2,side*1.19,.15,.09,2.38);
  }
  for(const x of [-12,4,20]){
    for(let i=0;i<3;i++){
      const r=3.42+i*.86;
      const ring=new THREE.TorusGeometry(r,.13,6,36).rotateX(pi/2);
      lights.paint(ring,lit(i===1?pink:lilac),x,10.85+i*1.18,42);
      metal.paint(new THREE.TorusGeometry(r,.24,6,36).rotateX(pi/2),ink,x,11.13+i*1.18,42);
    }
  }
  const structure=new THREE.Mesh(metal.geometry(),new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.45,metalness:.32,
  }));
  structure.name='Zone hardware';
  structure.castShadow=structure.receiveShadow=true;
  const trim=new THREE.Mesh(lights.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  trim.name='Facility running lights';
  scene.add(structure,trim);
  world.matchLights=[trim.material,rotor.material];
  batch.flush('Facility directory');
}
