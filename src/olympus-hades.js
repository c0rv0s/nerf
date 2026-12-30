import * as THREE from 'three';
import { Relief } from './relief.js';
import { rosette } from './olympus-legends.js';

const tau=2*Math.PI, half=tau/4;
const dark=0x1a1329, basalt=0x392434, iron=0x61313a, brass=0xf29936, gold=0xffcd66;
const copper=0xa34826, crimson=0x851b2d, bone=0xffe9b9;
const ember=new THREE.Color(4.76,.54,.045), fire=new THREE.Color(6.8,2.3,.16);
const cold=new THREE.Color(.22,2.48,4.72);

function hound(m,face) {
  // The mask narrows from a crested skull into a pair of jaws.
  face.slab(iron,[[-3.92,2.27],[-2.1,4.52],[2.1,4.52],[3.92,2.27],[3.54,-2.53],
    [1.67,-5.22],[-1.67,-5.22],[-3.54,-2.53]],.7,4.12,dark);
  m.slab(dark,[[-2.45,-1.32],[0,.21],[2.45,-1.32],[1.96,-4.83],[0,-5.72],[-1.96,-4.83]],3.23,2.14);
  face.slab(copper,[[-2.21,-4.72],[0,-4.14],[2.21,-4.72],[1.18,-5.81],[-1.18,-5.81]],4.31,3.22,brass);
  for(const s of [-1,1]){
    const side=(c,pts,z,d=.34,edge=iron)=>m.slab(c,pts.map(([x,y])=>[s*x,y]),z,d,edge);
    side(copper,[[1.14,3.81],[3.12,6.01],[5.14,7.06],[4,1.27]],.11,2.12,brass);
    side(crimson,[[1.96,3.47],[4.41,6.19],[3.65,2.03]],1.24,.21);
    for(let i=0;i<3;i++){
      const h=3.35-i*2.67;
      side(i%2?brass:iron,[[2.13,h],[4.04,h+.56],[5.88-i*.62,h-1.57],[2.78,h-1.12]],1.46-i*.37,.87,brass);
    }
    side(dark,[[.18,2.02],[3.69,2.4],[3.69,.34],[1.04,-1.48]],3.03);
    side(brass,[[0,1.12],[3.75,2.94],[3.11,1.32],[.53,.12]],3.47,.57,copper);
    side(fire,[[.66,.45],[2.98,1.12],[2.13,.03],[1.11,-.27]],3.42,.3,ember);
    side(copper,[[1.66,-.43],[4.04,.82],[3.12,-1.62],[1.61,-2.56]],3.13,.66);
    side(iron,[[.18,.41],[1.25,-.49],[2.28,-1.73],[1.82,-2.59],[0,-2.97]],4.41,2.27,brass);
    m.rod(bone,[s*1.58,-2.22,5.37],[s*1.38,-4.37,5.68],.49,.026,7);
    m.rod(bone,[s*1.23,-4.72,5.31],[s*1.02,-3.86,5.71],.24,.028,6);
    m.rod(ember,[s*1.13,-4.46,4.57],[0,-3.99,5.69],.46,.26);
    m.rod(brass,[s*2.58,-4.26,3.12],[s*4.21,-2.78,2.6],.56,.42,8);
  }
  m.slab(brass,[[0,4.89],[-1.29,2.67],[0,-.28],[1.29,2.67]],3.51,.75,copper);
  m.slab(ember,[[0,4.21],[-.65,2.65],[0,1.09],[.65,2.65]],3.98,.15);
  m.slab(dark,[[-1.58,-1.33],[-.96,-.32],[.96,-.32],[1.58,-1.33],[0,-2.23]],5.91,1.58,copper);
  for(const s of [-1,1])m.box(iron,s*.67,-1.19,6.74,.52,.28,.15);
}

function cerberus(trim,solid) {
  const m=trim.at(0,0,66.93,Math.PI);
  const gate=solid.at(0,0,66.93,Math.PI);
  const disc=m.at(0,27,.83,0,half);
  disc.turn([[0,-.86,iron],[17.7,-.86,copper],[18.37,.44,brass],[18.18,.78,dark],
    [16.81,.78,ember],[16.49,.89,dark],[14.81,.89,copper],[14.2,1.05,dark],[0,1.05]],48);
  // The three collars share a single chained breastplate.
  for(const [r,w,c] of [[13.42,.19,brass],[12.68,.34,copper],[10.81,.18,ember]]) {
    disc.at(0,1.16,0).ring(c,r,w,.41,36);
  }
  for(let j=-13;j<=13;j++){
    const ray=m.at(0,27,1.8,0,0,j*Math.PI/24);
    const h=j%3===0?25.43:22.12;
    ray.slab(j%3===0?brass:copper,[[-1.14,17.22],[0,h],[1.14,17.22]],0,1.12,iron);
    ray.slab(ember,[[-.17,17.53],[0,h-1.22],[.17,17.53]],.62,.09);
  }
  for(const s of [-1,1]){
    gate.box(basalt,s*4.75,9.9,.56,9.31,19.82,1.24);
    for(const x of [1.62,4.81,8.01]){
      const door=m.at(s*x,0,1.23);
      door.box(copper,0,9.49,.16,2.76,18.55,.39);
      door.box(dark,0,9.49,.42,2.25,17.96,.21);
      door.box(ember,0,9.49,.56,.069,17.13,.13);
    }
    for(const y of [1.34,14.9])m.box(brass,s*4.68,y,1.97,9.13,.91,.82);
    m.box(gold,s*.39,9.68,2.48,.43,19.49,.47);
    for(let i=0;i<4;i++){
      const a=i*2.14;
      const mane=m.at(s*a,24+a*.59,3.8-a*.09);
      mane.slab(i%2?iron:crimson,[[-3.04,5.22],[0,7.1],[2.74,3.29],[0,-9.14]],0,2.38,copper);
      mane.rod(brass,[0,-9.1,1.31],[s*2.54,2.65,1.31],.11,.27);
    }
    for(let j=0;j<7;j++){
      const chain=m.at(s*(.17+1.39*j),14.69+.14*j*j,4.32,0,half-.68*(j%2));
      chain.ring(j%2?brass:copper,1.14,.42,.49,8);
    }
    const snarl=[s*10.61,24.17,3.44,s*.25,.15,-s*.15,.85];
    hound(m.at(...snarl),gate.at(...snarl));
    rosette(m.at(s*5.36,6.73,1.92),2.27,ember);
  }
  rosette(m.at(0,14.7,5.1),2.19,fire);
  hound(m.at(0,29.2,5.38,0,.18,0,1.22),gate.at(0,29.2,5.38,0,.18,0,1.22));
  for(const s of [-1,1]){
    gate.at(s*11.54,0,2.1).turn([[0,0,copper],[2.46,0,copper],[2.46,1.4,gold],[2.18,2,basalt],
      [1.93,15.85,brass],[2.47,16.5,iron],[2.41,18.36,brass],[2.41,19,dark],[0,19]],10);
    m.box(ember,s*11.54,8.62,4.26,.19,11.21,.17);
  }
}

function arcade(m,wall,k){
  for(const x of [-52,-20,20,52]){
    const p=wall.at(x,0,-63);
    p.turn([[0,-.2,basalt],[3.54,-.2,basalt],[3.54,4.76,copper],[3.12,5.19,iron],
      [2.84,6.3,dark],[2.37,37.6,copper],[3.11,38.42,iron],[3.14,42.08,brass],
      [3.93,43.17,basalt],[3.93,59.96,iron],[0,59.96]],10);
    const pier=m.at(x,0,-63);
    for(let i=-2;i<=2;i++){
      const rib=pier.at(0,0,0,i*tau/10);
      rib.rod(iron,[0,5.4,2.96],[0,38,2.48],.33,.22,6);
      rib.rod(i%2?ember:brass,[0,5.4,3.27],[0,38,2.71],.108,.091,5);
    }
    for(const y of [4.91,38.2,41.72])pier.at(0,y,0).ring(brass,3.3,.42,.52,10);
    rosette(pier.at(0,40.13,3.54),1.83,k===0?cold:fire);
  }
  // Wide segmental arches carry the darkness into the corners.
  for(const [x,w] of [[-36,32],[0,40],[36,32]]){
    const arch=m.at(x,0,-63);
    const at=(a,r,z)=>[Math.cos(a)*w/2*r,40+16*r*Math.sin(a),z];
    const edge=[[-w/2,59.98],[w/2,59.98]];
    for(let j=0;j<=14;j++)edge.push(at(Math.PI*j/14,1,0).slice(0,2));
    wall.at(x,0,-63).slab(basalt,edge,0,5.62,iron);
    for(let j=0;j<14;j++){
      const a=Math.PI*j/14,b=Math.PI*(j+1)/14;
      arch.face(j%2?copper:iron,at(a,1,2.86),at(a,1.119,2.86),at(b,1.119,2.86),at(b,1,2.86));
      arch.rod(ember,at(a,1,2.88),at(b,1,2.88),.14,.14,5);
    }
  }
  if(k%2===1){
    const offset=k===1?13.4:-13.4;
    const spout=wall.at(offset,0,-60);
    spout.slab(iron,[[-3.17,37.5],[-3.17,42.13],[0,44.88],[3.17,42.13],[3.17,37.5]],0,11.24,copper);
    m.box(gold,offset,38.41,-60,6.87,.88,11.76);
    m.box(dark,offset,40.64,-54.18,4.82,3.63,.72);
    m.box(ember,offset,39.67,-53.65,3.81,1.85,.42);
    rosette(m.at(offset,43.37,-53.92),1.46,fire);
  }
}

function galleries(m) {
  for(const [cx,y,cz,w,d,light] of [[18,18,-8,24,18,ember],[-8,40,0,28,22,cold]]){
    const deck=m.at(cx,y,cz);
    for(const s of [-1,1]){
      for(const [axis,extent,span] of [[0,d/2,w],[half,w/2,d]]){
        const side=deck.at(0,0,0,axis+(s>0?0:Math.PI)).at(0,0,extent);
        side.box(iron,0,-.85,0,span,.96,.47);
        side.box(brass,0,-.28,0,span+.33,.32,.61);
        side.box(light,0,-.86,.25,span,.15,.19);
        side.box(copper,0,-1.46,-.19,span+.18,.44,.83);
        side.box(brass,0,.037,-.31,span,.071,.41);
        for(let u=-span/2+2;u<span/2;u+=4)side.box(gold,u,-.89,.42,.41,1.24,.34);
      }
      for(const end of [-1,1]){
        const x=s*(w/2-.72),z=end*(d/2-.82);
        const hanger=deck.at(x,0,z);
        hanger.turn([[0,-2.71,gold],[.79,-2.21,copper],[.78,-1.17,iron],[.79,.41,brass],
          [.71,.66,dark],[.16,.81,iron],[.16,59-y,copper],[.9,60-y,brass],[0,60-y]],8);
        for(let h=1.58;h<59-y;h+=1.76){
          const link=hanger.at(0,h,0,Math.PI*.32+h*half/1.76);
          for(const a of [-1,1]){
            link.rod(brass,[0,a*.91,0],[.38,a*.39,0],.09,.09,4);
            link.rod(brass,[0,a*.91,0],[-.38,a*.39,0],.09,.09,4);
            link.box(copper,a*.38,0,0,.17,.87,.17);
          }
        }
      }
    }
    deck.box(dark,0,-.89,0,w-.25,.82,d-.29);
    const roof=deck.at(0,-1.31,0,0,half);
    rosette(roof,5.39,light);
    for(const s of [-1,1]){
      deck.rod(brass,[s*(w/2-.84),-1.61,-d/2+.81],[-s*(w/2-.84),-1.61,d/2-.81],.27,.27);
    }
  }
  for(const sign of [-1,1]){
    for(const [angle,span,r] of [[0,17,16],[half,32,8]]){
      const edge=m.at(0,59.4,0,angle+(sign>0?0:Math.PI)).at(0,0,r+1.31);
      edge.box(copper,0,0,0,span+2.66,1.14,2.46);
      edge.box(brass,0,-.61,0,span+2.69,.21,2.53);
      edge.box(cold,0,-.72,0,span+2,.17,.31);
      for(let n=-span/2+1;n<span/2;n+=2.28)edge.box(iron,n,-.26,-1.25,.73,1.21,.77);
    }
  }
}

function causeway(scene,world){
  const c=document.createElement('canvas');
  c.width=c.height=1024;
  const g=c.getContext('2d');
  g.translate(512,512);
  g.scale(1024/136,1024/136);
  g.fillStyle='#1c1324';
  g.fillRect(-68,-68,136,136);
  for(let j=-23;j<23;j++)for(let i=-15;i<15;i++){
    const x=4.9*i+2.45*(j&1),z=3*j;
    const v=41+Math.floor(6*Math.sin(i*29+j*25));
    g.fillStyle='rgb('+(v+13)+','+(v-7)+','+(v+4)+')';
    g.fillRect(x+.04,z+.04,4.81,2.91);
    g.fillStyle='#51323a';
    g.fillRect(x+.14,z+.07,4.59,.09);
  }
  function band(paint,width,points) {
    g.beginPath();
    for(const point of points)g.lineTo(...point);
    g.lineWidth=width;g.strokeStyle=paint;g.stroke();
  }
  function lane(x1,z1,x2,z2,width){
    g.save();g.translate(x1,z1);g.rotate(Math.atan2(z2-z1,x2-x1));
    const len=Math.hypot(x2-x1,z2-z1);
    g.fillStyle='#301931';
    g.fillRect(0,-width/2,len,width);
    for(const s of [-1,1]){
      const edge=width*s/2;
      for(const v of [0,1.1])band('#b05b30',.13,[[0,edge-s*v],[len,edge-s*v]]);
      for(let j=0;j<len-2;j+=2){
        band('#efa044',.22,[[j,edge-.8*s],[j+.92,edge-.29*s],[j+1.84,edge-.8*s]]);
      }
    }
    for(let j=4;j<len-1;j+=4)band('#e9933c',.29,[[j,-1.77],[j+1.23,0],[j,1.77]]);
    g.restore();
  }
  lane(0,-68,0,-26,8.8);
  lane(0,-26,-30,-26,5.9);lane(-30,-26,-30,-54,5.9);
  lane(-30,-26,-30,-4,5.9);lane(0,-26,30,-26,5.9);lane(30,-26,30,-10,5.9);
  lane(0,5,0,20,6);
  for(const pad of world.jumpPads) {
    if(pad.y>.1 || Math.max(Math.abs(pad.x),Math.abs(pad.z))>68)continue;
    g.save();g.translate(pad.x,pad.z);
    for(const [r,paint] of [[5.48,'#c56832'],[5.32,'#160d1b'],[4.96,'#f39643'],[4.77,'#531328']]){
      g.fillStyle=paint;
      g.beginPath();g.arc(0,0,r,0,tau);g.fill();
    }
    for(let i=0;i<16;i++){
      g.rotate(tau/16);
      band('#ffa040',.34,[[-.48,2.32],[0,4.31],[.48,2.32]]);
    }
    g.restore();
  }
  g.lineJoin='round';
  for(const lake of world.lavaZones)if(lake.hades){
    const edge=lake.points.concat([lake.points[0]]);
    for(const [size,paint] of [[9,'#ff390622'],[5,'#ff57162e'],[2,'#ff4c124d'],[.43,'#ff7424']])band(paint,size,edge);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const path=new THREE.Mesh(new THREE.PlaneGeometry(136,136).rotateX(-half),
    new THREE.MeshBasicMaterial({map}));
  path.name='Obsidian causeway';
  path.position.y=.033;
  scene.add(path);
}

export function underworld(scene,world,collider) {
  causeway(scene,world);
  const trim=new Relief(), wall=Relief.solids();
  for(let i=0;i<4;i++)arcade(trim.at(0,0,0,i*half),wall.at(0,0,0,i*half),i);
  cerberus(trim,wall);
  galleries(trim);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.19,roughness:.49,
    emissive:0x170518});
  const shell=wall.mount(scene,'The gates of Hades',mat);
  wall.collide(world,shell,collider);
  trim.mount(scene,'Galleries of the underworld',mat);
}
