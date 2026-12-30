import * as THREE from 'three';
import { addGrindRail, connectRail } from './grind.js';
import { Relief } from './relief.js';
import { carryPinionRider, orreryPose, orreryRideDelta, pinionAngle } from './orrery-motion.js';

const tau=Math.PI*2;
const polar=(r,a,y)=>[r*Math.cos(a),y,r*Math.sin(a)];
const gunmetal=0x172037, rim=0x39253a, brass=0xefa333, bronze=0x9b451a, gold=0xffdf82;
const enamel=0x076576, copper=0xd55c2b;
const glow=new THREE.Color(.098,2.42,2.18), coal=new THREE.Color(3.8,.57,.052);

// The pitch circle is halfway between the tooth roots and tips.
export function cog(m,r,teeth,depth,spokes=6,color=brass) {
  const pitch=tau*r/teeth, tip=pitch*.26, w=pitch*.26;
  const inner=.76*r, base=r-tip;
  m.ring(color,(inner+base)/2,base-inner,depth,teeth*2);
  m.ring(bronze,inner,.077*r,depth*1.13,teeth);
  m.at(0,-depth*.53,0).drum(color,r*.24,r*.24,depth*1.06,12);
  for(let i=0;i<teeth;i++){
    const tooth=m.at(0,0,0,tau*i/teeth,-Math.PI/2);
    tooth.slab(color,[[-w,base-pitch*.05],[w,base-pitch*.05],[w*.68,r+tip],[-w*.68,r+tip]],0,depth*.95,bronze);
  }
  for(let i=0;i<spokes;i++) {
    const spoke=m.at(0,0,0,tau*i/spokes);
    spoke.box(color,0,0,r*.483,r*.136,depth*.66,r*.616);
    spoke.box(bronze,0,0,r*.514,r*.052,depth*.76,r*.47);
  }
}

function pinion(m,tint,lamp) {
  cog(m.at(0,-.76,0),6,20,.87);
  m.turn([[5.92,-.43,gunmetal],[5.96,-.26,brass],[5.94,-.12,bronze],[5.83,0,tint],[5.39,0,gunmetal],
    [4.86,0,gold],[4.72,0,tint],[2.09,0,bronze],[1.8,0,gunmetal],[.94,0,brass],[0,0]],40);
  for(let j=0;j<20;j++){
    const spoke=m.at(0,0,0,tau*j/20);
    spoke.box(j%5?brass:lamp,0,.009,5.11,.1,.018,.41);
    spoke.face(j%2?rim:gunmetal,[-.32,.012,4.58],[0,.012,4.19],[.32,.012,4.58],[0,.012,2.14]);
    if(j%5===0) {
      spoke.face(lamp,[-.31,.03,3.36],[0,.03,3.62],[.39,.03,3.01],[0,.03,2.84]);
    }
  }
  m.at(0,.014,0).ring(lamp,1.43,.118,.021,24);
  m.at(0,-2.75,0).drum(bronze,1.23,1.03,2.36);
}

function trestle(world,frame,coords,start,end,steps) {
  const points=new THREE.CatmullRomCurve3(coords).getPoints(steps).map(p=>p.toArray());
  connectRail(world,points,start,end);
  const track=points.map(([x,y,z])=>[x,y-.26,z]);
  for(let j=0;j<steps;j++){
    const p=track[j],q=track[j+1];
    const joint=j%6===0;
    frame.rod(joint?brass:gunmetal,p,q,joint?.25:.216,undefined,joint?6:5);
    if(j>=steps*.23 && j<steps*.52){
      const [x,y,z]=p, [u,v,w]=q;
      frame.rod(bronze,[x,y-.81,z],[u,v-.81,w],.11,.11,5);
      const offset=j%2?.79:.07;
      frame.rod(brass,[x,y-offset,z],[u,v-.86+offset,w],.063,.063,4);
    }
  }
}

function flyovers(world,frame) {
  for(let i=0;i<4;i++){
    const a=i*tau/4;
    const local=frame.at(0,0,0,-a);
    // Straight approaches give a jump time to settle before the first bend.
    const marks=[
      [45.4,.122,11.05],[45.4,.222,11.11],[45.35,.306,12.16],[45,.437,10.69],
      [44.65,.562,6.51],[41.5,.69,4.35],[37.2,.794,3.32],[36.85,.932,3.14],
      [40.16,1.055,2.64],[44.3,1.113,1.08],[49.12,1.164,1.08],
    ];
    const coords=marks.map(([r,b,h])=>new THREE.Vector3(...polar(r,a+b,h)));
    trestle(world,frame,coords,polar(45.4,a+.122,10),polar(49.12,a+1.164,0),54);
    for(const [r,b,h] of [marks[0],marks[2],marks[4],marks[9],marks[10]]){
      const base=b<.35?10:0;
      const support=local.at(...polar(r,b,base));
      support.drum(bronze,.3,.19,h-base-.22,8);
      support.drum(brass,.43,.4,.23,8);
    }
    for(const sign of [-1,1]){
      const p=sign*3.32;
      const rot=x=>[x*Math.cos(a)-p*Math.sin(a),1.62,x*Math.sin(a)+p*Math.cos(a)];
      addGrindRail(world,[rot(17),rot(42)],{width:.82});
    }
  }
  const ring=Array.from({length:145},(_,i)=>polar(29.74,i*tau/144,11.16+.14*Math.cos(i*tau/12)));
  addGrindRail(world,ring,{width:.79,loop:true});
  for(let i=0;i<144;i++) {
    const a=ring[i],b=ring[i+1];
    frame.rod(i%12?gunmetal:gold,[a[0],a[1]-.21,a[2]],[b[0],b[1]-.21,b[2]],.165,.165,5);
    if(i%6===0){
      const strut=frame.at(a[0],10,a[2],-tau*i/144);
      strut.drum(brass,.21,.21,.18,8);
      strut.at(0,.18,0).drum(gunmetal,.127,.115,a[1]-10.31,6);
      strut.at(0,a[1]-10.37,0).drum(bronze,.19,.18,.16,8);
    }
  }
}

function mooringRails(world,frame) {
  for(const s of [-1,1]){
    const start=[s*24,0,48], end=[s*7.8,10,77];
    const coords=[[24,1.07,48],[24,1.07,51.8],[25.5,4.07,58],[23.8,7.9,63.5],
      [17.4,10.94,65.8],[12,12.23,69],[9.48,11.09,73.9],[7.8,11.07,77]]
      .map(([x,y,z])=>new THREE.Vector3(x*s,y,z));
    // Walk to the shoe from the cloister. Only the rail spans the gap.
    for(const p of [start,end])world.waypoints.push({pos:new THREE.Vector3(...p),links:[],manualLinksOnly:true});
    trestle(world,frame,coords,start,end,42);
    for(const [x,y,z] of [start,end,[24*s,0,51.8]]){
      const shoe=frame.at(x,y,z);
      shoe.drum(bronze,.48,.25,.72,8);
      shoe.drum(brass,.56,.52,.24,8);
    }
    world.manualLinks.push([...polar(46,Math.PI/2-s*3*tau/32,.04),...start],
      [...end,0,10,79]);
  }
}

function steamVents(scene,world,frame,pk) {
  const ring=Array.from({length:16},(_,i)=>polar(27.4,tau*i/16,10));
  for(const point of ring)world.waypoints.push({pos:new THREE.Vector3(...point),links:[],manualLinksOnly:true});
  for(let i=0;i<ring.length;i++)world.manualLinks.push([...ring[i],...ring[(i+1)%ring.length]]);
  const pads=[];
  // Ease in steering until the rider clears the edge of the moving deck.
  world.characterMoveScale=ch=>ch.isPlayer && ch._canalLaunch && ch.vel.y>0 ?
    (.23+.36*Math.max(0,1-ch.vel.y/9))/(ch.speedMult||1) : 1;
  const marker=new Relief();
  marker.ring(0xffffff,1.09,.21,.1,20);
  for(const s of [-1,1]){
    marker.at(-.08,0,s*.27,-s*.71).box(0xffffff,0,.02,0,.97,.09,.22);
  }
  const stamp=marker.geometry();
  for(let i=0;i<4;i++){
    const a=(i+.5)*tau/4, land=ring[4*i+2];
    const start=polar(38.5,a-.073,0), [x,y,z]=start;
    const [tx,,tz]=polar(29.74,a+.032,0);
    world.waypoints.push({pos:new THREE.Vector3(x,y,z),links:[],manualLinksOnly:true});
    world.manualLinks.push([...polar(37,a,0),...start],[...start,...land,'launch'],
      [...land,...polar(31,a,.06),'drop']);
    if(i%2===0)pk(world,'speed',land[0],10.25,land[2]);
    else pk(world,'shield',land[0],10.25,land[2]);
    const plinth=frame.at(x,0,z,-a);
    plinth.turn([[1.61,.015,brass],[1.43,.19,gunmetal],[0,.19]],20);
    const signal=new THREE.Mesh(stamp,new THREE.MeshBasicMaterial());
    signal.name='Steam valve';
    signal.position.set(x,.23,z);
    signal.rotation.y=-a;
    scene.add(signal);
    const pad={x,y,z,r:1.11,vy:23.5,onTrigger(ch){
      // Aim from the actual edge of the valve. Players retain air control.
      ch.vel.x=(tx-ch.pos.x)/1.23;
      ch.vel.z=(tz-ch.pos.z)/1.23;
      ch._canalLaunch=true;
      pad.burst=1;
    },burst:0};
    pads.push({pad,signal,angle:a-.04});
    world.jumpPads.push(pad);
  }
  return (dt,t)=>{
    const incoming=orreryPose(t+.53).angle;
    for(const {pad,signal,angle} of pads){
      // Close the valve just before the solid arm sweeps across the flight.
      pad.disabled=Math.abs(Math.sin(incoming-angle))<.214;
      pad.burst=Math.max(0,pad.burst-dt*2);
      signal.material.color.copy(pad.disabled?coal:glow);
      signal.position.y=.26+(pad.disabled?0:.12*Math.abs(Math.sin(t*4))+1.92*pad.burst);
    }
  };
}

export function lowerDrive(scene,world,solid,materials,collider,pk) {
  const wheels=[], frame=new Relief();
  const finish=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.38});
  const pair=[1,-1].map(direction=>{
    const wheel=new Relief();
    pinion(wheel,direction===1?enamel:0x8c3931,direction===1?glow:coal);
    if(direction===-1) return wheel.geometry().rotateY(tau/40);
    return wheel.geometry();
  });
  for(let i=0;i<4;i++){
    const a=(i+.5)*tau/4;
    const chassis=frame.at(0,0,0,-a);
    const stations=[16.9,19.2,25,31,37,43].map(r=>polar(r,a,r===19.2||r===31||r===43 ? .06 : 0));
    for(const pos of stations) world.waypoints.push({pos:new THREE.Vector3(...pos),links:[],manualLinksOnly:true});
    for(let j=1;j<stations.length;j++)world.manualLinks.push([...stations[j-1],...stations[j]]);
    const at=i*tau/4;
    for(const k of [at,at+tau/4])world.manualLinks.push([...stations[0],...polar(13,k,.05)]);
    world.manualLinks.push([...stations.at(-1),...polar(46,a,.04)]);
    for(const r of [19.2,31,43]) {
      const plate=new THREE.BoxGeometry(2.33,.6,5.2).translate(r,-.24,0).rotateY(-a);
      solid(plate,materials.dark,'orrery-coupler');
      for(const side of [-1,1]) {
        chassis.box(brass,r,.081,side*2.43,2.31,.052,.18);
        chassis.box(gold,r+side*.81,.081,0,.1,.06,4.63);
      }
    }
    for(const direction of [1,-1]){
      const [x,y,z]=polar(direction===1?25:37,a,0);
      const mesh=new THREE.Mesh(pair[direction>0?0:1],finish);
      mesh.name='Ridable pinion';
      mesh.position.set(x,y,z);
      mesh.receiveShadow=true;
      scene.add(mesh);
      const hull=new THREE.CylinderGeometry(5.94,5.94,1.23,40).translate(x,-.615,z);
      world.colliders.push(collider(new THREE.Mesh(hull,materials.dark),'orrery-pinion',true));
      wheels.push({x,z,cos:Math.cos(a),sin:Math.sin(a),direction,mesh});
    }
    chassis.box(gunmetal,31,-3,0,31,1.67,3.7);
    for(const s of [-1,1])chassis.box(brass,31,-2.77,s*1.85,30,.32,.18);
  }
  flyovers(world,frame);
  mooringRails(world,frame);
  const vents=steamVents(scene,world,frame,pk);
  frame.mount(scene,'Racetrack and drive bearings',finish);
  let previous=0;
  const update=(dt,t,pose,characters)=>{
    vents(dt,t);
    const turn=pinionAngle(t,pose);
    const delta=orreryRideDelta(previous,turn);
    for(const ch of characters)if(ch?.alive)carryPinionRider(ch,wheels,delta);
    for(const wheel of wheels)wheel.mesh.rotation.y=-turn*wheel.direction;
    previous=turn;
  };
  return {wheels,update};
}

// The structural track rotates below the fixed skate race.
export function deckMechanism(moving,metal) {
  const drive=new Relief();
  drive.turn([[24.26,9.52,brass],[24.26,8.5,bronze],[25.22,7.82,gunmetal],
    [25.86,7.82,glow],[26.02,7.84,gunmetal],[28.23,7.84,bronze],[28.38,7.91,brass],
    [28.47,8.13,gunmetal],[29.92,8.13,brass],[30.19,8.49,bronze],[30.19,9.5]],96);
  drive.at(0,9.69,0).ring(brass,31.02,.18,.37,96);
  drive.at(0,9.59,0).ring(glow,23.99,.12,.19,96);
  drive.at(0,8.03,0).ring(coal,28.54,.14,.22,96);
  for(let i=0;i<64;i++){
    const m=drive.at(0,0,0,i*tau/64);
    const tooth=m.at(0,8.72,0,0,Math.PI/2);
    tooth.slab(brass,[[-.91,29.95],[-.91,31.03],[-.61,32.18],[.61,32.18],[.91,31.03],[.91,29.95]],0,1.22,bronze);
    m.box(i%4?brass:glow,0,8.76,32.21,.78,.66,.08);
    m.box(enamel,0,7.85,26.82,.94,.31,1.49);
    m.box(i%4?gold:glow,0,7.69,26.82,.39,.12,.47);
    m.box(bronze,0,10.029,25.52,.21,.04,1.63);
    if(i%8===0){
      for(const s of [-1,1]){
        const tip=[s*1.21,10.055,27.48], k=s*.87;
        m.face(gold,[s*.19,10.055,27.48-k],[s*.19,10.055,27.48+k],tip);
      }
    }
  }
  for(const sign of [-1,1]){
    const m=drive.at(0,0,0,sign<0?Math.PI:0);
    for(const z of [-2.65,2.65]){
      m.box(gunmetal,37,9.19,z,11.92,.77,.43);
      m.box(brass,37,8.87,z,11.92,.21,.49);
      for(let i=0;i<8;i++) {
        const x=31.48+i*1.4;
        m.rod(copper,[x,8.67,z],[x+.68,9.48,z],.12);
        m.rod(copper,[x+1.36,8.67,z],[x+.68,9.48,z],.12);
      }
    }
    for(let i=0;i<10;i++){
      const x=31.81+i*1.13;
      m.box(bronze,x,9.964,0,.049,.023,5.15);
      for(const s of [-1,1])m.box(gunmetal,x+.21,9.963,s*1.6,.13,.026,.39);
    }
  }
  drive.mount(moving,'Bridge crown gear',metal);
}
