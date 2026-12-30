import * as THREE from 'three';
import { Relief } from './relief.js';
import { addGrindRail, connectRail } from './grind.js';
import { carriage, pi, sides } from './arena-kit.js';
import { mint, pink, ice, ink, sun, gold, cream, plum } from './after-hours-art.js';

export function escalators(park) {
  const {world,solid:m,lit:l,glass,material,scene,node,link}=park;
  const tread=new Relief(),steps=32;
  tread.box(0x494259,0,-.16,0,4.48,.31,.681);
  tread.box(0xfbb344,0,.004,.28,4.44,.018,.08);
  for(const s of sides)tread.box(0xc1883a,2.11*s,.011,-.03,.083,.03,.53);
  const moving=new THREE.InstancedMesh(tread.geometry(),material,steps*4);
  moving.name='Moving stairways';
  moving.frustumCulled=false;
  moving.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const unit=new THREE.Matrix4();
  const routes=[];
  for(const s of sides)for(const upper of [false,true]) {
    const x=(upper?20.97:12)*s, y=upper?7:0;
    const z0=upper?4*s:2*s,z1=upper?26*s:-20*s,dir=Math.sign(z1-z0);
    const minZ=Math.min(z0,z1),maxZ=Math.max(z0,z1);
    const axis={axis:'z',minX:x-2.4,maxX:x+2.4,minZ,maxZ,h0:dir>0?y:y+7,h1:dir>0?y+7:y,
      crestBlend0:dir<0?1.2:0,crestBlend1:dir>0?1.2:0};
    world.ramps.push(axis);
    routes.push({x,y,z0,dir});
    const length=Math.hypot(22,7),angle=-dir*Math.atan2(7,22);
    const center=[x,y+3.5,(z0+z1)/2,0,angle];
    const mm=m.at(...center),ll=l.at(...center);
    mm.box(cream,0,-.57,0,5.18,.74,length);
    mm.box(plum,0,-.96,0,4.93,.13,length-.2);
    ll.box(ice,0,-1.042,0,3.4,.055,length-.33);
    const a=[x,y,z0-dir*1.6],b=[x,y+7,z1+dir*1.6];
    const line=[a,...[.07,.36,.65,.93].map(t=>[x,y+t*7,z0+dir*t*22]),b];
    for(let i=1;i<line.length;i++)link(line[i-1],line[i]);
    for(const k of sides) {
      mm.box(ink,k*2.42,.015,0,.36,.59,length);
      ll.box(upper?pink:mint,2.61*k,.03,0,.045,.21,length-.18);
      glass.at(...center).box(0xa9fbff,2.43*k,.61,0,.14,.82,length);
      const rx=x+2.45*k;
      const path=[[rx,y+.97,z0-dir*1.52],[rx,y+.97,z0],[rx,y+7.97,z1],[rx,y+7.97,z1+dir*1.52]];
      for(let i=1;i<path.length;i++) {
        const u=path[i-1],v=path[i];
        m.rod(ink,u,v,.155,.155,10);
        l.rod(upper?mint:pink,[u[0],u[1]+.115,u[2]+dir*.04],[v[0],v[1]+.115,v[2]-dir*.04],.066);
      }
      for(const [xx,yy,zz] of [path[0],path[3]])m.rod(gold,[xx,yy-.95,zz],[xx,yy,zz],.112);
      if(k===-s)connectRail(world,path,[rx,y,a[2]],[rx,y+7,b[2]]);
      else addGrindRail(world,path);
    }
    node(x,y,z0-dir*3);
  }
  scene.add(moving);
  function animate(dt,t,chars) {
    let i=0;
    for(const {x,y,z0,dir} of routes) {
      for(let j=0;j<steps;j++) {
        const f=(j+(t*3.1%1))/steps;
        unit.makeTranslation(x,y+f*7,z0+dir*f*22);
        moving.setMatrixAt(i++,unit);
      }
      for(const ch of chars) {
        if(!ch.alive||!ch.grounded||!ch.vel||ch.remoteHuman||ch.grind)continue;
        const p=ch.pos,along=dir*(p.z-z0);
        if(along>0&&along<22&&Math.abs(p.x-x)<2.25&&Math.abs(p.y-y-along*7/22)<.3)
          p.z+=dir*dt*2.13;
      }
    }
    moving.instanceMatrix.needsUpdate=true;
  }
  animate(0,0,[]);
  world.anim.push(animate);
}

export function glassElevator(park,s) {
  const {solid,lit,scene,world,lamps,material,pane}=park;
  const car=new THREE.Group(),c=new Relief(),a=new Relief(),glass=new Relief();
  car.name='Panorama lift';
  const x=15.36*s,z=17.36*s;
  const color=s<0?pink:mint;
  c.box(ink,0,-.17,0,5.26,.41,5.26);
  c.box(0xb18294,0,-.029,0,4.78,.18,4.78);
  a.box(color,0,-.17,0,5.31,.124,5.31);
  for(const dx of sides)for(const dz of sides){
    const u=dx*2.45,v=dz*2.45;
    solid.at(x+u,0,z+v).drum(0x513654,.143,.143,21.6,8);
    lit.at(x+u,0,z+v).drum(color,.069,.069,21.55,6);
    c.at(u,0,v).drum(gold,.225,.225,3.78,8);
    for(const y of [.3,3.19])a.at(u,y,v).ring(sun,.23,.054,.26,8);
  }
  for(const dir of [0,pi/2,pi,-pi/2]) {
    const h=c.at(0,0,0,dir),g=glass.at(0,0,0,dir);
    for(const k of sides) {
      g.box(0x8ffffa,k*1.93,1.72,2.46,.85,3.4,.06);
      h.box(gold,1.5*k,1.72,2.47,.07,3.44,.1);
    }
    h.box(ink,0,3.63,2.5,5.27,.43,.25);
    a.at(0,0,0,dir).box(color,0,3.61,2.633,5.22,.15,.064);
  }
  c.mount(car,'Lift carriage',material);
  a.mount(car,'Floor indicators',lamps);
  glass.mount(car,'Lift windows',pane);
  function height(t) {
    const phase=(t+(s>0?10:0))%20,stage=Math.floor(phase/5);
    const f=THREE.MathUtils.clamp((phase%5-1.85)/3.15,0,1);
    const level=stage+f*f*(3-2*f);
    return (level<=2?level:4-level)*7;
  }
  car.position.set(x,height(0),z);
  scene.add(car);
  const move=carriage(park,car,5.26,5.26);
  world.anim.push((dt,t,chars)=>move(chars,x,height(t),z));
}

export function fountain(park) {
  const {solid:m,lit:l,pool,world,scene,body}=park;
  m.turn([[0,0,ink],[4.14,0,plum],[4.35,.2,cream],[4.42,.91,cream],[4.55,.96,gold],
    [4.55,1.08,cream],[4.17,1.08,mint],[4.17,.85,0x14889b],[0,.85]],48);
  l.at(0,.34,0).ring(mint,4.39,.09,.09,48);
  for(let i=0;i<32;i++) {
    const a=i*pi/16;
    m.at(Math.sin(a)*4.41,.6,Math.cos(a)*4.41,a).face(0x229698,[-.42,-.21,.018],[.42,-.21,.018],[0,.34,.018]);
  }
  pool(0,.03,0,14,14,0);
  pool(0,.039,0,12,12,0x118d9d);
  for(const [y,r] of [[.94,2.32],[2.15,1.39],[3.22,.68]]) {
    m.at(0,y,0).turn([[0,0,cream],[.46,0,0x8bcdd3],[.51,.57,cream],[r,.92,gold],[r,1.07,0x82c4cb],[0,1.07]],24);
    l.at(0,y+1.1,0).drum(0x5df4fc,r,r,.037,24);
  }
  body(0,.45,0,7.06,.9,7.06);
  const spray=new Relief();
  for(let i=0;i<44;i++) {
    const a=spray.at(0,0,0,i*pi/22);
    const inner=i%2===0;
    const point=t=>[0,(inner?3.3:2.09)+(inner?1.38:3)*t-(inner?3.66:4.15)*t*t,(inner?1.32:2.23)+(inner?1.14:1.46)*t];
    for(let j=0;j<7;j++) {
      const p=point(j/7),q=point((j+1)/7);
      const size=i%4===1?.044:.129;
      a.face(i%4===1?ice:mint,[-size,p[1],p[2]],[size,p[1],p[2]],[size*.7,q[1],q[2]],[-size*.7,q[1],q[2]]);
    }
  }
  const curtain=spray.mount(scene,'Falling water',new THREE.MeshBasicMaterial({vertexColors:true,
    side:THREE.DoubleSide,transparent:true,opacity:.68,depthWrite:false}));
  const drops=new THREE.BufferGeometry(),points=new Float32Array(3*608);
  drops.setAttribute('position',new THREE.BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage));
  const jet=new THREE.Points(drops,new THREE.PointsMaterial({size:.088,color:0xc6ffff,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
  jet.name='Fountain spray';
  jet.frustumCulled=false;scene.add(jet);
  world.anim.push((dt,t)=>{
    const surge=world.crowdEnergy.value;
    curtain.scale.y=1+.013*Math.sin(t*7);
    curtain.material.color.setRGB(1+surge*3,1-.39*surge,1+.34*surge);
    const pos=drops.attributes.position;
    for(let i=0;i<212;i++){
      const f=(i*.467+t*.77)%1,r=(i%6)*.16*f*(1+surge);
      pos.setXYZ(i,Math.cos(i*5)*r,4.32+f*(1-f)*(7+i%8+surge*21)-.6*f,Math.sin(i*5)*r);
    }
    for(let j=0;j<396;j++){
      const a=j*pi/22,f=(j*.347+t*(1.24+.048*(j%7)))%1;
      const inner=j%2===0;
      const r=(inner?1.32:2.23)+(inner?1.14:1.46)*f;
      const y=(inner?3.3:2.09)+(inner?1.38:3)*f-(inner?3.66:4.15)*f*f;
      pos.setXYZ(212+j,Math.sin(a)*r,y+.034*(j%4),Math.cos(a)*r);
    }
    pos.needsUpdate=true;
  });
  world.jumpPads.push({x:0,y:.91,z:0,r:3.67,vy:27.7,onTrigger(ch) {
    const speed=Math.hypot(ch.vel.x,ch.vel.z);
    if(speed>1) {
      const scale=Math.max(1,15/speed);
      ch.vel.x*=scale;ch.vel.z*=scale;
    } else ch.vel.x=15;
    ch._canalLaunch=true;
  }});
}
