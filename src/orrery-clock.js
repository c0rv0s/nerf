import * as THREE from 'three';
import { Relief } from './relief.js';
import { cog } from './orrery-drive.js';
import { ORRERY_QUARTER, pinionAngle } from './orrery-motion.js';

const tau=Math.PI*2, half=tau/4;
const dark=0x111931, enamel=0x175369, copper=0xc5622b, brass=0xffb141, gold=0xffdf8a;
const amber=new THREE.Color(4.8,1.56,.16), cyan=new THREE.Color(.21,3.9,3.3);

// The face is enamel. The three hands, gear train and pendulum are separate solids.
function chapterRing() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const g=canvas.getContext('2d');
  g.translate(512,512);
  const radius=(r,c,w=1)=>{
    g.strokeStyle=c;
    g.lineWidth=w;
    g.beginPath();
    g.arc(0,0,r,0,tau);
    g.stroke();
  };
  const disc=g.createRadialGradient(-110,-230,20,0,0,540);
  disc.addColorStop(0,'#246073');
  disc.addColorStop(.64,'#0c233b');
  disc.addColorStop(.67,'#60281c');
  disc.addColorStop(.99,'#1a1128');
  g.fillStyle=disc;
  g.fillRect(-512,-512,1024,1024);
  const cream='#ffe8ac', gilt='#f6ac51', turquoise='#74fff1';
  radius(416,'#ffe09e',107);
  radius(416,'#fff3ce',88);
  for(const r of [93,116,231,302,315,349,358,365,464,472,506])radius(r,gilt,r===349||r===472?7:2.6);
  const digits=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  g.textAlign='center';
  g.textBaseline='middle';
  g.font='bold 82px Georgia,serif';
  for(let i=0;i<60;i++){
    g.save();
    g.rotate(i*tau/60);
    g.fillStyle=i%5?cream:turquoise;
    g.fillRect(i%5?-3:-8,-504,i%5?6:16,i%5?17:30);
    g.fillStyle=i%5?gilt:turquoise;
    g.fillRect(i%5?-2:-8,-340,i%5?4:16,i%5?12:21);
    if(i%5===0) {
      g.fillStyle=i%15?'#342038':'#842d19';
      g.fillText(digits[i/5],0,-411,166);
      // Engraved compass star and the overlapping circles of a rosette.
      g.strokeStyle='#3f9a99';
      g.lineWidth=2.5;
      g.beginPath();
      g.arc(0,-196,105,0,tau);
      g.stroke();
      g.beginPath();
      g.moveTo(-49,-83);
      g.lineTo(0,i%15?-220:-291);
      g.lineTo(49,-83);
      g.lineTo(0,-112);
      g.closePath();
      g.fillStyle=i%15?'#173146':'#673019';
      g.fill();
      g.strokeStyle=i%15?'#94ac90':gilt;
      g.lineWidth=i%15?2:5;
      g.stroke();
    }
    g.restore();
  }
  for(const [r,w,c] of [[69,21,'#152038'],[54,4,gilt],[260,3,'#83baa4']])radius(r,c,w);
  const map=new THREE.CanvasTexture(canvas);
  map.anisotropy=8;
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map});
}

// Each train shares one geometry and one draw across all four faces.
function repeats(scene, name, geometry, material, stations) {
  const mesh=new THREE.InstancedMesh(geometry,material,stations.length);
  mesh.name=name;
  scene.add(mesh);
  const basis=stations.map(([x,y,z,yaw])=>new THREE.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
  const rot=new THREE.Matrix4(), step=new THREE.Matrix4();
  const spin=angle=>{
    rot.makeRotationZ(angle);
    for(let j=0;j<basis.length;j++)mesh.setMatrixAt(j,step.multiplyMatrices(basis[j],rot));
    mesh.instanceMatrix.needsUpdate=true;
  };
  spin(0);
  return spin;
}

function clockFaces(scene,frame,metal) {
  const centers=[], flank=[];
  const height=22.3, radial=14.88;
  for(let i=0;i<4;i++){
    const a=i*half, c=Math.cos(a), s=Math.sin(a);
    const m=frame.at(c*radial,height,s*radial,half-a);
    centers.push([c*radial,height,s*radial,half-a]);
    // Bearing, reeded bezel and stepped shadow gap behind the teeth.
    m.at(0,0,0,0,half).turn([[0,-3.6,dark],[5.7,-3.6,copper],[6.28,-2.76,enamel],
      [6.4,-1.17,gold],[6.74,-.91,dark],[6.6,-.57,copper],[6.36,-.39,gold],
      [6.3,-.33,amber],[6.23,-.22,dark],[6.18,-.12,brass],[6.05,.06,gold],
      [5.96,.12,dark],[5.88,-.09,dark],[0,-.09]],48);
    m.at(0,0,.39,0,half).turn([[0,0,brass],[.69,0,copper],[.64,.16,gold],
      [.41,.28,cyan],[.34,.45,amber],[0,.55]],16);
    for(const side of [-1,1]){
      const u=side*10.5;
      flank.push([c*radial+s*u,height,s*radial-c*u,half-a]);
      m.at(u,0,-3.75,0,half).turn([[0,0,enamel],[1.67,0,brass],[1.48,2.22,dark],
        [.63,2.22,copper],[.63,3.54,gold],[.57,3.68,amber],[.37,3.9,dark],[0,3.9]],12);
      for(const y of [-5.6,5.6]) {
        const x=side*6.7;
        m.rod(copper,[u,0,-2.27],[x,y,-2.27],.53,.77,8);
        m.rod(brass,[u,0,-1.86],[x,y,-1.86],.21,.31,6);
        m.box(dark,x,y,-2.64,1.6,1.5,2.3);
        m.at(x,y,-1.52,0,half).drum(amber,.51,.44,.18,8);
      }
      for(const k of [-1,1]){
        const x=k*2.75;
        m.rod(brass,[x,6*side,-3],[x,8.8*side,-3],.25,.24);
      }
    }
    m.box(enamel,0,-7.67,-3.48,13.3,.69,3);
    m.box(brass,0,-7.86,-2.03,13.5,.24,.24);
    for(let n=-4;n<=4;n++)m.box(n%2?amber:gold,1.4*n,-7.56,-1.92,.63,.19,.22);
  }
  repeats(scene,'Enamel clock faces',new THREE.CircleGeometry(5.965,64),chapterRing(),centers);
  const gear=(r,teeth,color)=>{
    const m=new Relief();
    cog(m.at(0,0,-1.03,0,half),r,teeth,.83,teeth===40?10:8,color);
    return m.geometry();
  };
  const main=repeats(scene,'Great wheels',gear(7.5,40,brass),metal,centers);
  const satellites=repeats(scene,'Escape wheels',gear(3,16,copper),metal,flank);
  const hour=new Relief(),minute=new Relief(),index=new Relief();
  // The mint double pointer shows the current bridge axis on every face.
  for(const s of [-1,1]){
    const needle=index.at(0,0,.12,0,0,s<0?Math.PI:0);
    needle.slab(dark,[[-.27,0],[-.19,2.53],[-.53,2.65],[0,3.69],[.53,2.65],[.19,2.53],[.27,0]],0,.11);
    needle.slab(cyan,[[-.11,0],[-.1,2.73],[-.31,2.76],[0,3.42],[.31,2.76],[.1,2.73],[.11,0]],.065,.035);
  }
  hour.slab(0x84391c,[[-.26,-.93],[-.26,1.74],[-.49,2.27],[0,3.23],[.49,2.27],[.26,1.74],[.26,-.93]],.23,.12);
  hour.slab(gold,[[-.13,-.72],[-.13,1.91],[-.3,2.22],[0,2.99],[.3,2.22],[.13,1.91],[.13,-.72]],.31,.04);
  minute.slab(dark,[[-.1,-1.71],[-.13,4.3],[-.32,4.3],[0,5.39],[.32,4.3],[.13,4.3],[.1,-1.71]],.4,.07);
  minute.box(amber,0,1.42,.46,.11,5.94,.05);
  minute.at(0,-1.45,.43,0,half).ring(brass,.28,.13,.13,12);
  const small=repeats(scene,'Hour hands',hour.geometry(),metal,centers);
  const sweep=repeats(scene,'Minute hands',minute.geometry(),metal,centers);
  const pointer=repeats(scene,'Bridge pointers',index.geometry(),metal,centers);
  return (t,pose)=>{
    const turn=pinionAngle(t,pose);
    main(-turn*.4);
    satellites(turn+Math.PI/16);
    small(.93-t*tau/(12*ORRERY_QUARTER));
    sweep(-t*tau/ORRERY_QUARTER);
    pointer(half-pose.angle);
  };
}

function regulator(scene,frame,metal) {
  // A suspended escapement leaves the full floor and both ramps open.
  const shaft=new Relief();
  shaft.at(0,-7.36,0).turn([[0,-2.3,amber],[.81,-2.14,copper],[1.55,-1.69,gold],[2.04,-1,enamel],
    [2.19,-.61,brass],[2.28,-.33,dark],[2.28,-.12,cyan],[2.28,.12,dark],[2.28,.33,brass],
    [2.19,.61,enamel],[2.04,1,gold],[1.55,1.69,copper],[.81,2.14,brass],[.37,2.36,dark],[.26,7.36]],24);
  for(const side of [-1,1]){
    shaft.at(0,-7.36,1.27*side,0,half*side).turn([[1.73,0,brass],[1.75,.32,dark],[1.54,.37,enamel],
      [1.31,.65,gold],[.86,.88,amber],[.66,1.11,gold],[.42,1.17,dark],[0,1.17]],24);
    shaft.rod(brass,[.67*side,-5.56,0],[.39*side,0,0],.1);
  }
  const bob=shaft.mount(scene,'Regulator pendulum',metal);
  bob.position.y=15.46;
  frame.turn([[0,14.4,dark],[3.71,14.4,brass],[4,14.7,enamel],[4.16,15.5,dark],[3.85,16.32,gold],
    [3.96,17.33,amber],[3.86,18,dark],[3.42,18.72,brass],[3.42,22.1,enamel],
    [4.25,22.3,enamel],[4.25,28.2,brass],[5.42,28.5,dark],[6.6,31.55,brass],[5.77,32.1,gold],[0,32.1]],32);
  const drive=new Relief();
  for(const [y,r,n] of [[15.78,5.52,28],[27.93,7.5,36]]){
    cog(drive.at(0,y,0),r,n,1.04,8,brass);
    drive.at(0,y-.54,0).ring(cyan,r*.84,.1,.13,36);
  }
  const axle=drive.mount(scene,'Crown escapement',metal);
  frame.at(0,32.09,0).turn([[4.56,0,enamel],[4.11,.74,brass],[3.01,1.01,dark],[2.76,2.82,cyan],
    [2.74,3.14,brass],[3.91,3.85,enamel],[3.62,4.48,gold],[2.6,5.43,amber],[2.19,6.93,cyan],[0,7.12]],24);
  for(let i=0;i<8;i++){
    const m=frame.at(0,0,0,i*tau/8);
    m.rod(copper,[0,28,9.6],[0,31.16,5.34],.57,.41);
    m.rod(copper,[0,22,4],[0,21,11],.75,.75,8);
    m.rod(brass,[0,25,4],[0,27.8,10.6],.22,.28);
    m.rod(cyan,[0,18,3.65],[0,24,4.4],.235,.25);
  }
  return (t,pose)=>{
    bob.rotation.z=Math.sin(t*Math.PI*.75)*.558;
    axle.rotation.y=pinionAngle(t,pose);
  };
}

export function buildClock(scene,frame,metal) {
  const dials=clockFaces(scene,frame,metal);
  const pendulum=regulator(scene,frame,metal);
  return (t,pose)=>{
    dials(t,pose);
    pendulum(t,pose);
  };
}
