import * as THREE from 'three';
import { Parts } from './toy-parts.js';

const bark=0x482234, ink=0x2a1634, honey=0xffbb51, ivory=0xffecd2;
const houses=[0xff7629,0x25dbff,0xfb517c,0xabea28];
const pi=Math.PI;

// Cut-paper animal faces mark the four houses on both ends of every approach.
function crest(parts,lights,id,point,yaw,size) {
  const color=houses[id];
  const cut=(paint,depth,outline,light=false)=>{
    const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(size*x,size*y)));
    const geo=new THREE.ShapeGeometry(shape).rotateY(yaw);
    (light?lights:parts).paint(geo,paint,...point(0,0,depth*size));
  };
  const diamond=(color,d,x,y,w,h,lit)=>cut(color,d,[[x-w,y],[x,y+h],[x+w,y],[x,y-h]],lit);
  for(const s of [-1,1]){
    const wing=(c,d,xy)=>cut(c,d,xy.map(([x,y])=>[x*s,y]));
    if(id===0 || id===2) { // owl, fox
      wing(ink,0,[[0,1],[1.8,1.9],[1.46,-.48],[0,-1.76]]);
      wing(color,.04,[[0,.83],[1.55,1.57],[1.28,-.37],[0,-1.54]]);
    } else if(id===1) { // moth
      wing(bark,0,[[0,-.14],[1.13,1.23],[2.8,1.74],[2.43,.12],[1.5,-1.41],[.5,-1.13]]);
      wing(color,.03,[[0,.07],[1.37,1.17],[2.47,1.46],[2.16,.14],[1.41,-1.19],[.61,-.87]]);
      diamond(ink,.07,s*1.78,.46,.38,.51);
      diamond(ivory,.09,s*1.78,.46,.19,.25,true);
    } else { // frog
      wing(ink,0,[[0,1],[1.14,1.64],[2.01,.06],[1.37,-1.07],[0,-1.44]]);
      wing(color,.04,[[0,.8],[1.14,1.4],[1.78,.06],[1.21,-.91],[0,-1.25]]);
    }
    const u=(id===3?.94:id===1?.51:.67)*s, y=id===3?.59:.06;
    const eye=(c,d,r,isLight)=>{
      const geo=new THREE.CircleGeometry(r*size,10).rotateY(yaw);
      (isLight?lights:parts).paint(geo,c,...point(u*size,y*size,d*size));
    };
    const r=id===0?.69:id===1?.38:.51;
    if(id===2)wing(ivory,.07,[[0,-.59],[1.55,-.04],[1.26,-.69],[0,-1.45]]);
    eye(ink,.11,r,false);
    eye(honey,.15,r*.76,true);
    eye(ink,.19,r*.48,false);
    eye(ivory,.23,r*.18,true);
  }
  if(id===3)cut(ink,.12,[[-1,-.3],[0,-.51],[1,-.3],[.48,-.68],[0,-.77],[-.48,-.68]]);
  else diamond(id===2?ink:honey,.24,0,-.7,.31,id===1?.83:.35);
}

function lantern(p,lights,color,x,y,z,scale) {
  const a=scale;
  p.link(bark,[x,y-.93*a,z],[x,y+1.12*a,z],a*.22,a*.22,6);
  for(const s of [-1,1]){
    p.link(honey,[x,y+.54*a*s,z],[x,y+.63*a*s,z],a*.52,a*.5,8);
  }
  lights.oval(color,x,y,z,.65*a,.81*a,.65*a,8);
  lights.oval(ivory,x,y,z,.68*a,.2*a,.68*a,8);
}

function flutter(scene,w) {
  const geometry=new THREE.OctahedronGeometry(.22).scale(.64,.19,1);
  const petals=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({vertexColors:false}),96);
  petals.name='Shaken leaves';
  petals.frustumCulled=false;
  petals.count=0;
  const motion=[], seen=new WeakMap(), leaf=new THREE.Object3D(), color=new THREE.Color();
  petals.setColorAt(0,color);
  scene.add(petals);
  w.anim.push((dt,t,characters)=>{
    for(const ch of characters){
      const p=ch.grappleAttached && ch.alive && ch.grappleAnchor;
      if(!p) { seen.delete(ch); continue; }
      if(seen.get(ch)?.distanceToSquared(p)<.5) continue;
      seen.set(ch,p.clone());
      motion.push({start:t,point:p.clone()});
      if(motion.length>8) motion.shift();
    }
    while(motion.length && t-motion[0].start>1.65)motion.shift();
    let n=0;
    for(const {start,point} of motion){
      const age=t-start, f=Math.min(1,age*8,Math.max(0,1.65-age)*2);
      for(let i=0;i<12;i++){
        const a=2.4*i+age*.6;
        const r=.1+age*(2+Math.cos(i*3.12)*1.6);
        leaf.position.copy(point);
        leaf.position.x+=r*Math.sin(a);
        leaf.position.y+=age*(1+i%5)-4*age*age;
        leaf.position.z+=r*Math.cos(a);
        leaf.scale.setScalar(f*(1+.06*i));
        leaf.rotation.set(a*2,4*age+a,age*9);
        leaf.updateMatrix();
        petals.setMatrixAt(n,leaf.matrix);
        petals.setColorAt(n++,color.set([0xffb52d,0xcafe31,0x9bce36,0x59c447][i%4]));
      }
    }
    petals.count=n;
    if(n)petals.instanceMatrix.needsUpdate=petals.instanceColor.needsUpdate=true;
  });
}

export function canopyLodges(scene,w,collider) {
  const parts=new Parts(), lights=new Parts();
  // The paired arrowheads mark safe drops to a lower path.
  for(const [x,y,z,a,,b,kind] of w.manualLinks){
    if(kind!=='drop')continue;
    const length=Math.hypot(x-a,z-b),u=(a-x)/length,v=(b-z)/length;
    const lip=y===30 ? (x*z===0?5.35:6.35) : y===20?.72:1.12;
    for(const d of [lip-.62,lip]){
      const end=[x+u*d,y+.046,z+v*d];
      for(const s of [-1,1]){
        const tail=[end[0]-u*.46+s*v*.7,end[1],end[2]-v*.46-s*u*.7];
        lights.link(d===lip?honey:ivory,tail,end,.075,.075,5);
      }
    }
  }
  for(const [i,paint] of houses.entries()){
    const sx=i%2?1:-1,sz=i<2?-1:1, tx=45*sx,tz=45*sz;
    const crossing=39*sz;
    for(let n=0;n<19;n++){
      const x=(47.38+n*.735)*sx;
      parts.box([0xb46a3b,0xc58951,0xaf6039,0xe39e59][n%4],x,.126,crossing,.698,.034,4.75);
    }
    for(const dir of [-1,1]){
      const edge=crossing+dir*2.22;
      parts.box(paint,54*sx,.158,edge,13.96,.023,.17);
      for(const d of [49,59]){
        if(d===59 && dir===sz)continue;
        const x=d*sx;
        parts.link(bark,[x,-.42,edge],[x,.68,edge],.115);
        lantern(parts,lights,paint,x,.8,edge,.31);
      }
    }
    const yaw=Math.atan2(-sx,-sz), x=36*sx,z=36*sz;
    const pos=(u,v,d)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*d,30+v,z-Math.sin(yaw)*u+Math.cos(yaw)*d];
    const beam=(c,u,v,d,a,b,h)=>parts.paint(new THREE.BoxGeometry(a,b,h).rotateY(yaw),c,...pos(u,v,d));
    const frame=new Parts();
    for(const s of [-1,1]){
      frame.box(bark,4*s,3.35,0,.51,6.7,.56);
      for(const [h,height,c] of [[.55,1.1,paint],[1.18,.18,honey],[4.91,1.12,paint],[4.41,.19,honey],[6.76,.24,honey]]){
        beam(c,s*4,h,0,.58,height,.65);
      }
      parts.link(honey,pos(s*4,4.2,0),pos(s*2.12,6.19,0),.16);
      frame.link(ink,[4*s,6.48,0],[5.77*s,7.1,0],.33,.15);
      parts.link(ink,pos(s*5.15,6.69,0),pos(s*5.15,5.52,0),.058);
      lantern(parts,lights,paint,...pos(s*5.15,5.22,0),.75);
      crest(parts,lights,i,(u,v,d)=>pos(s*u,6.91+v,s*(.46+d)),yaw+(s<0?pi:0),1.16);
      // Repeated colors mark the same tree from the creek and the middle spans.
      for(const h of [9.5,19.5,29.5]){
        const edge=h>25?13:7;
        parts.box(paint,tx+s*(edge+.025),h,tz,.062,.36,edge*1.94);
        parts.box(paint,tx,h,tz+s*(edge+.025),edge*1.94,.36,.062);
      }
      // Doors keep their full three-meter opening.
      const door=tx+s*4.072, dz=tz+sz*8.6;
      parts.box(ink,door,33.87,dz,.17,.89,6.73);
      parts.box(paint,door+s*.11,34.18,dz,.14,.19,6.86);
      for(const k of [-1,1]){
        parts.box(ink,door,31.7,dz+k*1.78,.15,3.4,.49);
        parts.box(paint,door+s*.102,31.7,dz+k*1.78,.12,3.33,.24);
        for(const h of [.28,1,2.32,3.11])parts.box(honey,door+s*.14,30+h,dz+k*1.78,.22,.13,.47);
      }
      crest(parts,lights,i,(u,v,d)=>[door+s*(.19+d),33.92+v,dz-s*u],s*pi/2,.43);
      const ptr=(u,v,d)=>[tx+u*s,27+v,tz-s*(13.36+d)];
      if(s===sz)crest(parts,lights,i,ptr,s>0?pi:0,1.21);
    }
    frame.box(ink,0,6.24,0,9.32,.67,.79);
    const gate=new THREE.Mesh(frame.geometry(),new THREE.MeshLambertMaterial({vertexColors:true}));
    gate.position.set(x,30,z);
    gate.rotation.y=yaw;
    gate.name='Canopy gate';
    gate.castShadow=gate.receiveShadow=true;
    scene.add(gate);
    w.colliders.push(collider(gate,gate.name,true));
    beam(paint,0,6.28,0,9.4,.29,.85);
    for(const s of [-1,1]){
      for(const t of [.08,.25,.42,.58,.75,.92]){
        const v=8+26.5*t;
        const height=31.16-.8*Math.sin(t*pi);
        lantern(parts,lights,paint,sx*v-sz*s*1.89,height,sz*v+sx*s*1.89,.34);
      }
    }
    for(const r of [9.33,9.62,10.21])parts.paint(new THREE.RingGeometry(r,r+.137,64).rotateX(-pi/2),
      r===9.62?honey:paint,tx,30.019,tz);
    for(const s of [-1,1]){
      const postX=tx+s*10.8;
      for(const u of [-1,1]){
        parts.link(bark,[postX,28.9,tz+10.8*u],[postX,29.5,tz+10.8*u],.08);
        lantern(parts,lights,paint,postX,28.54,tz+10.8*u,.55);
      }
    }
  }
  const wood=new THREE.Mesh(parts.geometry(),new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true}));
  wood.name='Village crests';
  wood.receiveShadow=true;
  const lamps=new THREE.Mesh(lights.geometry(),new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true}));
  lamps.name='Canopy lanterns';
  scene.add(wood,lamps);
  w.anim.push((dt,t)=>lamps.material.color.setScalar(1.66+.2*Math.cos(t*3)+(w.storm?.mix||0)*1.82));
  flutter(scene,w);
}
