import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';
import { Parts } from './toy-parts.js';
import { inRampFootprint, pointHitsWorld } from './engine.js';

const pi=Math.PI;
const screens = {
  arena:[[2,18,27.09,32,pi],[-24.05,15,0,24,pi/2],[29.05,15,0,24,-pi/2],
    [-51,16,1.15,21,0],[-51,16,-1.15,21,pi],[1,9.6,56.66,21,pi]],
  pinball:[0,1,2,3].map(i=>[-41.5*Math.sin(i*pi/2),23,-41.5*Math.cos(i*pi/2),30,i*pi/2]),
  city:[[-131.1,32,0,54,pi/2],[0,29,68,34,pi],[-40,28,-68,32,0]],
};

function ribbonBoard(game,placements) {
  const c=document.createElement('canvas');
  c.width=1024;c.height=192;
  const ctx=c.getContext('2d'), tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  const face=new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
  const casing=new THREE.MeshStandardMaterial({color:0x181533,metalness:.38});
  const batch=new EnvironmentBatch(game.scene);
  for(const [x,y,z,w,yaw] of placements) {
    const h=w*3/16;
    const dx=Math.sin(yaw), dz=Math.cos(yaw);
    batch.box(x,y,z,w+.59,h+.64,.53,casing,yaw);
    batch.add(new THREE.PlaneGeometry(w,h).rotateY(yaw).translate(x+dx*.31,y,z+dz*.31),face);
    if(game.mapDef.id==='city') for(const s of [-1,1]) {
      const base=x<-100 ? 2 : 21;
      batch.box(x+s*dz*w*.32,(y+base)/2,z-s*dx*w*.32,.8,y-base,.8,casing,yaw);
    }
  }
  batch.flush('League screens');
  let lastKey;
  return (clock,highlight)=>{
    const team=game.mode==='tdm';
    let first=game.characters[0];
    for(const ch of game.characters) if(ch.score>first.score ||
      (ch.score===first.score && ch.kills>first.kills)) first=ch;
    const [a,b]=[game.scores.blue,game.scores.red];
    const title=highlight?.name || (team ? 'BLUE   '+a : first.score>0 ? first.name.toUpperCase() : 'FREE FOR ALL');
    const value=highlight?.text || (team ? b+'   RED' : first.score>0 ? first.score+' PTS' : game.characters.length+' PLAYERS');
    const accent=highlight?.color || (team ? '#46c7ff' : first.score>0 ? first.color : '#33f7ff');
    const key=[title,value,accent,clock].join('/');
    if(key===lastKey)return;
    lastKey=key;
    const final=clock<=60;
    ctx.fillStyle='#080923';ctx.fillRect(0,0,1024,192);
    ctx.fillStyle=final?'#ff4821':'#ffdb20';
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(261,0);ctx.lineTo(204,192);ctx.lineTo(0,192);ctx.fill();
    ctx.fillStyle='#130e28';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='82px Russo,Arial';
    ctx.fillText(Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0'),113,94,197);
    ctx.font='italic 900 85px Kanit,Arial';
    ctx.fillStyle=team && !highlight ? '#5bcfff' : '#fffbe1';
    ctx.fillText(title,465,91,393);
    ctx.fillStyle=team && !highlight ? '#ff4766' : accent;
    ctx.fillText(value,841,91,338);
    ctx.fillStyle=final?'#ff4f2a':accent;
    for (const y of [5,179])ctx.fillRect(0,y,1024,8);
    for (let i=0;i<5;i++)ctx.fillRect(270+i*15,147,9,10);
    ctx.fillStyle='rgba(0,0,20,.11)';
    for(let i=0;i<192;i+=5)ctx.fillRect(0,i,1024,1);
    tex.needsUpdate=true;
  };
}

function pickupBeacons({scene,pickups}) {
  const stations=pickups.items.filter(it=>['gold','silver','shield','jetpack','grapple'].includes(it.def.kind));
  if(!stations.length)return;
  const ring=new THREE.InstancedMesh(new THREE.TorusGeometry(1,.045,4,30).rotateX(pi/2),
    new THREE.MeshBasicMaterial({transparent:true,opacity:.86,depthWrite:false,blending:THREE.AdditiveBlending}),stations.length*3);
  ring.name='Pickup recharge';
  ring.frustumCulled=false;
  ring.count=0;
  scene.add(ring);
  const dummy=new THREE.Object3D(), up=new THREE.Vector3(0,1,0), color=new THREE.Color();
  const colors={gold:0xffbb16,silver:0xdde3ff,shield:0x35bfff,jetpack:0xff6723,grapple:0x5bff8c};
  ring.setColorAt(0,color);
  return t=>{
    let n=0;
    for(const it of stations) {
      if(!it.active) it.recharging=true;
      else if(it.recharging){ it.recharging=false;it.relit=t; }
      const age=it.active ? t-(it.relit ?? -100) : -it.timer;
      if(age < -2 || age > .9)continue;
      const axis=it.def.up || up;
      dummy.quaternion.setFromUnitVectors(up,axis);
      color.set(colors[it.def.kind]).multiplyScalar(age<0?.58:2.6*(1-age/.9));
      for(let i=0;i<3;i++){
        const f=age<0 ? (age+2+i/3)%1 : age/.9;
        dummy.position.copy(it.def.pos).addScaledVector(axis,age<0?.16+f*.6:.12+f*(1+i*1.6));
        dummy.scale.setScalar(age<0?1.6-f:1+f*(1+i*.59));
        dummy.updateMatrix();
        ring.setColorAt(n,color);
        ring.setMatrixAt(n++,dummy.matrix);
      }
    }
    ring.count=n;
    if(n)ring.instanceMatrix.needsUpdate=ring.instanceColor.needsUpdate=true;
  };
}

// Stick a capped pool of spent foam rounds to stationary scenery.
function spentDarts(scene,world) {
  const p=new Parts();
  p.tube(0x2364ed,0,0,-.26,.074,.074,.41,7);
  p.tube(0xfff1ad,0,0,-.39,.076,.076,.065,7);
  p.tube(0xff4d10,0,0,-.058,.095,.113,.14,8);
  p.tube(0x131329,0,0,-.47,.047,.047,.015,7);
  const capacity=80;
  const rack=new THREE.InstancedMesh(p.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}),capacity);
  rack.frustumCulled=false;
  rack.name='Spent darts';
  rack.count=0;
  scene.add(rack);
  const probe=new THREE.Vector3(), forward=new THREE.Vector3(0,0,1);
  const dummy=new THREE.Object3D(), expiry=new Float64Array(capacity);
  const hidden=new THREE.Matrix4().makeScale(0,0,0);
  const movingRamps=world.ramps.filter(r=>r.dynamic);
  let index=0;
  world.stickDart=(prev,pos,velocity)=>{
    if(velocity.lengthSq()<4 || world.recursiveVisual)return;
    for(const r of movingRamps) {
      if(pos.y>=Math.min(r.h0,r.h1)-.5 && pos.y<=Math.max(r.h0,r.h1)+.5 &&
        inRampFootprint(r,pos.x,pos.z,.3))return;
    }
    for(const d of world.collisionIndex?.dynamic || []) {
      if(d.min && d.max && pos.x>d.min.x-.3 && pos.x<d.max.x+.3 &&
        pos.z>d.min.z-.3 && pos.z<d.max.z+.3 && pos.y>d.min.y-.3 && pos.y<d.max.y+.3)return;
      if(d.center && pos.distanceToSquared(d.center)<((d.radius || d.radii?.length() || 0)+.3)**2)return;
    }
    // Locate the surface within the projectile's final integration step.
    let lo=0,hi=1;
    for(let i=0;i<5;i++){
      const k=(lo+hi)/2;
      if(pointHitsWorld(probe.lerpVectors(prev,pos,k),.025,world))hi=k;
      else lo=k;
    }
    dummy.position.lerpVectors(prev,pos,hi).addScaledVector(probe.copy(velocity).normalize(),.045);
    dummy.quaternion.setFromUnitVectors(forward,probe);
    dummy.updateMatrix();
    rack.setMatrixAt(index,dummy.matrix);
    expiry[index]=(world._t||0)+16;
    index=(index+1)%capacity;
    rack.count=Math.min(rack.count+1,capacity);
    rack.instanceMatrix.needsUpdate=true;
  };
  return t=>{
    for(let i=0;i<rack.count;i++) if(expiry[i] && expiry[i]<=t){
      rack.setMatrixAt(i,hidden);
      expiry[i]=0;
      rack.instanceMatrix.needsUpdate=true;
    }
  };
}

export function matchPulse(game,cheer) {
  const {world,scene,mapDef}=game;
  const board=screens[mapDef.id] && ribbonBoard(game,screens[mapDef.id]);
  const beacon=pickupBeacons(game);
  const retire=spentDarts(scene,world);
  const hemi=scene.children.find(o=>o.isHemisphereLight);
  const base=hemi?.color.clone();
  const sunset=new THREE.Color(0xff6381);
  let highlight, start=-100, lastCheer=-100;
  const chains=new WeakMap();
  return {
    kill(killer,victim) {
      chains.delete(victim);
      if(!game.characters.includes(killer) || killer===victim)return;
      const t=world._t||0;
      const streak=(chains.get(killer)||0)+1;
      chains.set(killer,streak);
      if(streak===1 && t-start<1.75 && !killer.isPlayer)return;
      start=t;
      const text=streak>1 ? streak+' IN A ROW' : '▸ '+victim.name.toUpperCase();
      highlight={name:killer.name.toUpperCase(),text,color:killer.color,chain:streak>1};
      if(streak>1 && (killer.isPlayer || (board && t-lastCheer>5))) {
        cheer();
        lastCheer=t;
      }
    },
    update(){
      const t=world._t||0, remaining=Math.max(0,Math.ceil(game.timeLeft));
      const age=t-start;
      const surge=highlight?.chain ? Math.max(0,1-age/2.5) : .46*Math.max(0,1-age/.91);
      const last=remaining<=60 ? .5-.5*Math.cos(t*2.6) : 0;
      const strength=1+surge*.7+last*.31;
      if(world.crowdEnergy)world.crowdEnergy.value=surge+last*.23;
      for(const light of world.matchLights || [])light.color.setRGB(strength,strength-.23*last,strength-.35*last);
      if(hemi && remaining<=60)hemi.color.copy(base).lerp(sunset,.12+.09*last);
      board?.(remaining,age<(highlight?.chain ? 3 : 1.45) ? highlight : null);
      beacon?.(t);
      retire(t);
    },
  };
}
