import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Parts } from './toy-parts.js';
import { rangeSurface } from './red-rock-art.js';

const timber=0x6e3722, oak=0xa86435, cream=0xffdc95, red=0xca3b28, steel=0x363338;
const gates=[[-145,-45,0],[-32,20,0],[143,-56,Math.PI/2],[67,96,0]];
const stones=[
  [-174,-58,10,12,21],[-165,-63,6,7,10],[-125,-33,12,9,24],[-118,-36,6,5,14],
  [-111,16,8,6,9],[-91,15,6,8,13],[-87,12,5,5,6],
  [118,-89,9,10,18],[123,-97,6,6,11],[163,-77,9,9,22],[171,-76,7,5,13],
  [128,-17,12,8,19],[139,-20,7,6,11],[175,-13,11,9,26],[180,-8,7,8,15],
  [57,-127,11,8,19],[65,-122,8,5,12],[-25,-139,7,8,13],
  [-17,-16,8,8,20],[-22,-14,6,8,10],[12,20,9,8,18],[18,20,7,6,11],
  [-11,-34,11,10,25],[-5,-26,7,11,31],[5,3,9,8,18],[12,11,10,9,31],
  [32,9,8,7,21],[40,4,6,8,13],[81,-18,9,7,12],[92,-27,9,7,7],
  [4,-49,7,7,21],[-6,-42,7,8,15],[55,-78,9,8,11],[68,-86,7,6,8],
  [52,82,6,7,10],[49,77,5,5,6],[88,94,7,9,14],
];

// Red stores the worn trail, green the ruts and blue the contact darkening.
function trailMask() {
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=1600;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='black';ctx.fillRect(0,0,2048,1600);
  ctx.translate(1024,800);ctx.scale(4,4);
  ctx.globalCompositeOperation='lighter';
  for(const [x,z,w,d] of [...stones,[-67,62,9,9],[-145,-45,17,8],[-32,61,64,17],[21,-9,49,42]]) {
    ctx.save();
    ctx.translate(x,z);ctx.scale(w*1.43,d*1.43);
    const shade=ctx.createRadialGradient(0,0,.25,0,0,1);
    shade.addColorStop(0,'#0000ec');shade.addColorStop(.65,'#000079');shade.addColorStop(1,'#000000');
    ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  const routes=[
    [[-192,-111],[-151,-76],[-145,-45],[-143,-17],[-124,5],[-102,13],[-85,43],[-72,74],[-65,100],[-51,149]],
    [[-179,108],[-120,61],[-90,31],[-52,27],[-32,20],[-29,-7],[-36,-43],[-16,-88],[26,-111],[87,-104],[108,-68],[143,-56],[192,-70]],
    [[-180,-6],[-138,-21],[-92,-55],[-72,-49],[-28,-19],[-32,20],[-32,44]],
    [[-67,105],[-35,93],[3,91],[34,105],[67,96],[71,66],[97,24],[126,-3],[152,-42],[168,-49],[197,5]],
    [[-85,27],[-44,23],[-24,27],[4,29],[47,20],[92,22],[135,23],[175,10]],
    [[-4,-9],[27,-27],[52,-40],[75,-54],[102,-70],[126,-68],[143,-56],[161,-42],[184,-26]],
    [[-6,-122],[5,-91],[17,-68],[37,-32.56],[57,2.44],[63,21],[70,47]],
    [[-65,102],[-83,128],[-74,151],[-20,162],[36,154],[66,126],[67,96]],
  ];
  ctx.lineCap=ctx.lineJoin='round';
  for(const points of routes){
    const path=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
    for(const [offset,w,col] of [[0,12,'#2b0000'],[0,9,'#590000'],[0,6.2,'#450000'],[-1.62,.52,'#00ac00'],[1.62,.52,'#00ac00']]){
      ctx.beginPath();ctx.strokeStyle=col;ctx.lineWidth=w;
      for(let i=0;i<=120;i++){
        const p=path.getPoint(i/120),d=path.getTangent(i/120);
        ctx.lineTo(p.x+offset*d.z,p.z-offset*d.x);
      }
      ctx.stroke();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.flipY=false;tex.anisotropy=4;
  return tex;
}

// Closed, terraced fins. The collision surface uses the exact same triangles.
function fin(i,w,d,h) {
  const layers=[[0,1,0xa64d2d],[.14,.88,0xc95f38],[.24,.71,0xb4452c],[.31,.69,0xdc8050],
    [.34,.56,0xee9950],[.56,.52,0xbc5732],[.61,.48,0x8f3028],[.81,.44,0xbd5033],
    [.86,.49,0xee9257],[.975,.46,0xc86339],[1,.34,0xffad68]];
  const points=[],colors=[];
  const n=11;
  const ring=(j,k)=>{
    const a=k*Math.PI*2/n, [y,r]=layers[j];
    const s=r*(1+.09*Math.sin(5*a+i*2.35)+.11*Math.cos(a*3+i+y));
    return [Math.cos(a)*s*w,(y-.008)*(h+.38*Math.sin(3*a+i)),Math.sin(a)*s*d];
  };
  const tri=(j,a,b,c)=>{
    points.push(...a,...b,...c);
    const col=new THREE.Color(layers[j][2]);
    for(let k=0;k<3;k++)colors.push(col.r,col.g,col.b);
  };
  for(let k=0;k<n;k++){
    const top=layers.length-1;
    tri(0,ring(0,k),ring(0,k+1),[0,-.08,0]);
    tri(top,ring(top,k+1),ring(top,k),[0,h,0]);
    for(let j=1;j<=top;j++){
      const a=ring(j-1,k),b=ring(j-1,k+1),c=ring(j,k),d=ring(j,k+1);
      tri(j,a,c,b);tri(j,b,c,d);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

function tank(frame,world,scene,addBox,x,z) {
  const upright=(r1,r2,y,h,color)=>frame.paint(new THREE.CylinderGeometry(r1,r2,h,24),color,x,y,z);
  for(const a of [-1,1]) for(const b of [-1,1]){
    addBox(scene,world,x+a*3.3,5,z+b*3.3,.62,10,.62,timber);
    frame.link(oak,[x+a*3.3,2,z+b*3.3],[x-a*3.3,9.7,z+b*3.3],.19);
    frame.link(oak,[x+a*3.3,2,z+b*3.3],[x+a*3.3,9.7,z-b*3.3],.19);
  }
  addBox(scene,world,x,10,z,9,.85,9,timber);
  upright(4,4,13.88,6.97,oak);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    frame.paint(new THREE.BoxGeometry(.74,6.9,.12).rotateY(a),[0xbe7143,0xa1542c,0x9a4e33][i%3],
      x+Math.sin(a)*4,13.9,z+Math.cos(a)*4);
  }
  for(const y of [10.72,12.2,15.3,17.13]) upright(4.13,4.13,y,.22,steel);
  upright(4.11,4.11,13.75,1.8,0x236978);
  upright(.54,4.64,18.71,2.86,red);
  upright(.4,.4,20.36,.85,steel);
  world.colliders.push({type:'box',min:new THREE.Vector3(x-3.7,10.42,z-3.7),max:new THREE.Vector3(x+3.7,18.1,z+3.7)});
}

function windmill(frame,scene,world,x,z) {
  for(const a of [-1,1])for(const b of [-1,1]){
    frame.link(steel,[x+a*2.27,0,z+b*2.27],[x+a*.42,16,z+b*.42],.25,.15);
    frame.link(oak,[x+a*1.97,2,z+b*1.97],[x-a*.76,13,z+b*.76],.15,.1);
  }
  for(let i=1;i<=4;i++)frame.box(timber,x,i*3.6,z,5.35-i*.87,.23,5.35-i*.87);
  frame.box(oak,x,1.85,z,4.36,3.7,4.36);
  for(const y of [.45,3.6])frame.box(timber,x,y,z,4.55,.29,4.55);
  frame.tube(steel,x,16,z,.46,.46,4);
  const wheel=new Parts();
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const blade=new THREE.BoxGeometry(1.12,3.4,.15).rotateY(.4).rotateZ(-a);
    wheel.paint(blade,i%4===0?red:cream,Math.sin(a)*4.8,Math.cos(a)*4.8,0);
    wheel.link(steel,[0,0,0],[Math.sin(a)*4,Math.cos(a)*4,0],.085);
  }
  wheel.tube(oak,0,0,0,.83,.83,1.13);
  wheel.paint(new THREE.TorusGeometry(5.72,.1,4,32),steel,0,0,.31);
  const rotor=new THREE.Mesh(wheel.geometry(),new THREE.MeshStandardMaterial({vertexColors:true}));
  rotor.position.set(x,16,z-2);scene.add(rotor);
  world.anim.push((dt,t)=>{rotor.rotation.z=t*.84;});
  world.colliders.push({type:'box',min:new THREE.Vector3(x-2.25,0,z-2.25),max:new THREE.Vector3(x+2.25,4,z+2.25)});
}

function relay(scene,world,frame,addBox,x,z,yaw,arch) {
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const loc=(u,v,w)=>[x+u*cos+w*sin,v,z-u*sin+w*cos];
  const emblem=new Parts();
  const post=arch?6.2:7.8;
  for(const s of [-1,1]){
    addBox(scene,world,...loc(s*post,4,0),.6,8,.6,timber);
    frame.link(oak,loc(s*post,4.8,0),loc(s*(post-2.6),7.3,0),.31);
    for(const y of [1.4,4.5,7.8]){
      frame.box(red,...loc(s*post,y,0),.82,.99,.82);
      frame.box(cream,...loc(s*post,y+.5,0),.87,.19,.87);
    }
    emblem.box(0x23eddd,...loc(s*post,3.07,0),.64,1.86,.64);
    for(const y of [1,2,3]){
      const v=y*.85;
      emblem.link(0xffc325,loc(s*(post-1-v),7.37,.37*s),loc(s*(post-1.5-v),7.37,.37*s),.11);
    }
  }
  frame.paint(new THREE.BoxGeometry(2*post+1.8,1.04,.61).rotateY(yaw),oak,...loc(0,7.23,0));
  for (const s of [-1,1]){
    const plate=new THREE.CylinderGeometry(1.92,1.92,.26,12).rotateX(Math.PI/2).rotateY(yaw);
    frame.paint(plate,0x164344,...loc(0,7.42,s*.4));
    emblem.paint(new THREE.TorusGeometry(1.69,.085,5,24).rotateY(yaw),cream,...loc(0,7.42,s*.56));
    const shoe=new THREE.TorusGeometry(.93,.22,5,24,Math.PI*1.55).rotateZ(Math.PI*.725).rotateY(yaw);
    emblem.paint(shoe,0x34ffdb,...loc(0,7.42,s*.61));
    for(const t of [-1,1]){
      frame.box(cream,...loc(t*.69,8.1,s*.61),.49,.24,.49);
    }
  }
  const lamp=new THREE.Mesh(emblem.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  lamp.name='Horseshoe relay';
  scene.add(lamp);
  const riding=new WeakSet();
  let glow=0;
  world.anim.push((dt,t,characters)=>{
    for(const rider of characters){
      const dx=rider.pos.x-x,dz=rider.pos.z-z;
      if(!rider.alive || rider.pos.y>5.5 || Math.abs(dx*cos-dz*sin)>post-.3 || Math.abs(dx*sin+dz*cos)>1.65){
        riding.delete(rider);
      } else if(!riding.has(rider)){
        riding.add(rider);
        if (rider.gallopStamina!=null) {
          rider.gallopStamina=world.horseGallopDuration;
          rider.gallopExhausted=false;
        }
        glow=1;
      }
    }
    glow=Math.max(0,glow-dt*1.5);
    lamp.material.color.setScalar(1.35+glow*4);
  });
}

export function rangeTrails(scene,world,{addBox,pk,wp,triangleMeshColliderFromMesh}) {
  const tracks=trailMask(), frame=new Parts();
  const rock=rangeSurface('cliff',0xffffff,tracks);
  const geos=stones.map(([x,z,w,d,h],i)=>{
    const g=fin(i,w,d,h);
    const m=new THREE.Mesh(g,rock);
    m.position.set(x,0,z);
    world.colliders.push(triangleMeshColliderFromMesh(m,'range-fin',true));
    return g.translate(x,0,z);
  });
  const bluffs=new THREE.Mesh(mergeGeometries(geos,false),rock);
  bluffs.name='Red Rock fins';
  bluffs.castShadow=bluffs.receiveShadow=true;scene.add(bluffs);
  for(const g of geos)g.dispose();
  tank(frame,world,scene,addBox,-67,62);
  windmill(frame,scene,world,-122,-80);
  world.relays=gates;
  for(const [i,[x,z,yaw]] of gates.entries()){
    relay(scene,world,frame,addBox,x,z,yaw,!i);
    wp(world,x,0,z);
  }
  for(const [x,z] of [[-145,-76],[-145,-22],[-101,10],[-32,5],[-32,30],[113,-66],[176,-45],[67,65],[67,130],[126,4]])wp(world,x,0,z);
  pk(world,'speed',143,.7,-56);
  pk(world,'shield',67,.7,96);
  pk(world,'health',-145,.7,-69);
  pk(world,'silver',69,.7,141);
  const structure=new THREE.Mesh(frame.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78}));
  structure.name='Frontier relay stations';
  structure.castShadow=structure.receiveShadow=true;
  scene.add(structure);
  return tracks;
}

export function mineGallery(scene,world,toWorld,yaw,center,width,length,roof,wp,pk) {
  const frame=new Parts(),lamps=new Parts(),half=length/2,side=width/2;
  const at=(x,y,z)=>toWorld(center+x,y,z).toArray();
  const box=(c,x,y,z,w,h,d)=>frame.paint(new THREE.BoxGeometry(w,h,d).rotateY(-yaw),c,...at(x,y,z));
  box(0x432229,0,roof+.15,0,width,.3,length);
  for(const s of [-1,1]){
    box(0x5e3024,s*(side+.23),roof/2,0,.48,roof,length);
    box(steel,s*1.48,.108,0,.17,.18,length+10);
    for(const y of [.9,3.5,6.74]){
      box(oak,s*(side-.05),y,0,.24,.29,length);
    }
    for(let j=0;j<13;j++){
      box(j%3===0?0x622c26:timber,s*(side+.04),roof/2,-30+j*5,.13,roof,4.87);
    }
  }
  for(let z=-37;z<=37;z+=2.5) box(timber,0,.045,z,4.8,.092,.42);
  for(let i=-4;i<=4;i++){
    const z=i*half/4, entry=Math.abs(i)===4;
    box(timber,0,roof-.34,z,width+1,.68,.65);
    box(oak,0,roof-.13,z,width+2,.24,.81);
    for(const s of [-1,1]){
      box(entry?oak:timber,s*(side-.12),roof/2,z,.54,roof,.59);
      frame.link(oak,at(s*(side-.1),roof-2.5,z),at(s*(side-2.82),roof-.35,z),.31);
      box(steel,s*(side-.12),roof-1.2,z,.63,.3,.64);
      lamps.box(new THREE.Color(0xffae27).multiplyScalar(3.6),...at(s*(side-.54),4.8,z),.33,.82,.36);
    }
    if(!entry)continue;
    const dir=Math.sign(i);
    box(0x633025,0,roof+1,z+dir*.47,12,2.9,.58);
    for(const y of [roof-.41,roof+2.42]) box(cream,0,y,z+dir*.76,12.24,.17,.23);
    for(const s of [-1,1]) {
      box(oak,s*(side+.91),roof*.64,z+dir*.49,1.04,roof*1.28,1.1);
      box(timber,s*(side+1),roof+2.27,z+dir*.74,3.1,.72,.72);
    }
  }
  const sign=document.createElement('canvas');
  sign.width=768;sign.height=160;
  const ctx=sign.getContext('2d');
  ctx.fillStyle='#562727';ctx.fillRect(0,0,768,160);
  ctx.textAlign='center';ctx.font='118px Russo, Arial';ctx.fillStyle='#ffcf75';
  ctx.fillText('GOLD MINE',384,122,667);
  const map=new THREE.CanvasTexture(sign);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const paint=new THREE.MeshBasicMaterial({map});
  for(const s of [-1,1]){
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(11.8,2.48),paint);
    panel.position.set(...at(0,roof+1,s*(half+.78)));
    panel.rotation.y=-yaw+(s<0?Math.PI:0);
    scene.add(panel);
  }
  const timbering=new THREE.Mesh(frame.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83}));
  timbering.castShadow=timbering.receiveShadow=true;
  const lights=new THREE.Mesh(lamps.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  scene.add(timbering,lights);
  const mid=toWorld(center,0,0), torch=new THREE.PointLight(0xff901f,40,20);
  torch.position.copy(mid).setY(6.7);
  scene.add(torch);
  world.anim.push((dt,t,characters)=>{
    const active=characters.some(ch=>ch.alive&&ch.pos.distanceToSquared(mid)<14*14);
    lights.material.color.setScalar(active?1.45:1);
    torch.intensity=42+(active?66:0)+Math.sin(t*8)*3;
  });
  world.mine={entry:toWorld(center,0,-43),exit:toWorld(center,0,43),roof};
  const route=[-43,-25,0,25,43].map(z=>at(0,0,z));
  for(const p of route) wp(world,...p);
  for(let i=1;i<route.length;i++)world.manualLinks.push([...route[i-1],...route[i]]);
  pk(world,'gold',...at(0,.7,0));
}
