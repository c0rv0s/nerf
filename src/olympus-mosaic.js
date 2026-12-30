import * as THREE from 'three';

const tau=2*Math.PI;
const gold='#efad39', shine='#ffdd88', ink='#150f2c', lapis='#123466', red='#951637';
const sun=[0,0,1024,1024], victory=[1024,0,512,1024], lightning=[1536,0,512,1024];
const carpet=[0,1024,512,1024], river=[512,1024,512,1024];
const border=[1024,1024,1024,128], stripe=[1024,1152,1024,128];
const glass=[1024,1280,512,768], forge=[1536,1280,512,768];

// One atlas for the tesserae, woven standards and enamel window bays.
function mosaic() {
  const c=document.createElement('canvas');
  c.width=c.height=2048;
  const g=c.getContext('2d');
  const rect=(paint,x,y,w,h)=>{g.fillStyle=paint;g.fillRect(x,y,w,h);};
  const poly=(paint,...p)=>{
    g.fillStyle=paint;
    g.beginPath();g.moveTo(...p[0]);
    for(let i=1;i<p.length;i++)g.lineTo(...p[i]);
    g.closePath();g.fill();
  };
  const disk=(r,paint)=>{
    g.fillStyle=paint;
    g.beginPath();g.arc(0,0,r,0,tau);g.fill();
  };
  const stroke=(paint,width,...p)=>{
    g.strokeStyle=paint;g.lineWidth=width;
    g.beginPath();g.moveTo(...p[0]);
    for(let i=1;i<p.length;i++)g.lineTo(...p[i]);
    g.stroke();
  };
  function key(paint) {
    for(let i=0;i<8;i++) {
      const x=i*128;
      stroke(paint,15,[x,36],[x+90,36],[x+90,69],[x+43,69],[x+43,96],[x+122,96],[x+122,36],[x+128,36]);
    }
  }
  function leaf(x,y,angle) {
    g.save();g.translate(x,y);g.rotate(angle);
    g.beginPath();g.moveTo(0,0);
    g.quadraticCurveTo(-32,-62,0,-103);
    g.quadraticCurveTo(32,-62,0,0);
    g.fillStyle=gold;g.fill();
    stroke(shine,3,[0,-6],[0,-86]);
    g.restore();
  }
  function laurel(r) {
    for(const s of [-1,1]){
      g.save();g.scale(s,1);
      for(let i=0;i<11;i++){
        const a=.094+.209*i;
        const x=r*Math.sin(a),y=r*Math.cos(a);
        leaf(x,y,1.09-a);
        leaf(x,y,1.96-a);
      }
      g.restore();
    }
  }
  function star(size) {
    g.save();g.scale(size/300,size/300);
    for(let i=0;i<16;i++){
      const h=i%2===0?300:218;
      poly(gold,[0,-h],[-48,-60],[0,-88]);
      poly(shine,[0,-h],[0,-88],[48,-60]);
      g.rotate(tau/16);
    }
    disk(111,ink);disk(96,gold);disk(82,ink);disk(70,shine);
    g.restore();
  }
  const bolt=()=>poly(shine,[91,-244],[-144,52],[-29,41],[-97,245],[140,-52],[30,-33]);
  g.save();
  g.translate(512,512);
  for(const [r,p] of [[511,ink],[497,gold],[486,ink],[445,gold],[433,lapis],[423,ink],[283,gold],[272,red]])disk(r,p);
  for(let i=0;i<64;i++){
    poly(i%2?gold:shine,[0,-481],[16,-462],[0,-451],[-16,-462]);
    g.rotate(tau/64);
  }
  laurel(348);star(267);
  g.restore();
  for(const [area,paint,edge] of [[victory,red,'#451026'],[lightning,lapis,'#0b153d']]) {
    g.save();g.translate(area[0],0);
    for(const [d,p] of [[0,ink],[7,gold],[22,edge],[35,shine],[40,paint]]) {
      poly(p,[d,0],[512-d,0],[512-d,875-d*.75],[256,1024-d],[d,875-d*.75]);
    }
    g.translate(256,418);
    for(const s of [-1,1]){
      g.save();g.scale(s,1);
      for(let i=0;i<5;i++)poly(i%2?gold:shine,[11,-138+i*24],[206-i*9,-274+i*34],[190-i*9,-228+i*34],[36,-72+i*20]);
      g.restore();
    }
    disk(140,gold);disk(125,ink);
    if(paint===red)star(121);
    else {g.save();g.scale(.59,.59);bolt();g.restore();}
    g.save();g.scale(.51,.51);laurel(348);g.restore();
    poly(shine,[-15,225],[0,191],[15,225],[0,491]);
    for(let i=0;i<4;i++)stroke(gold,8,[-184,198+i*28],[0,306+i*28],[184,198+i*28]);
    g.restore();
  }
  for(const [area,paint,rim] of [[carpet,'#851634','#650e31'],[river,'#114259','#0e2b47']]){
    g.save();
    g.translate(area[0],area[1]);
    rect(paint,0,0,512,1024);
    for(let i=0;i<8;i++)poly(rim,[256,i*128],[415,64+i*128],[256,(i+1)*128],[97,64+i*128]);
    for(const s of [0,1]){
      g.save();g.translate(512*s,0);g.scale(1-2*s,1);
      rect(ink,0,0,89,1024);rect(gold,5,0,8,1024);rect(gold,82,0,4,1024);rect(shine,95,0,2,1024);
      g.rotate(tau/4);g.scale(1,-.69);key(gold);
      g.restore();
    }
    g.restore();
  }
  for(const area of [border,stripe]){
    g.save();g.translate(area[0],area[1]);
    rect(area===border?ink:red,0,0,1024,128);rect(shine,0,5,1024,8);rect(gold,0,116,1024,8);
    key(gold);
    g.restore();
  }
  for (const area of [glass,forge]) {
    const cool=area===glass;
    g.save();g.translate(area[0]+256,area[1]);
    for(const [r,paint] of [[254,ink],[246,gold],[236,ink],[214,shine],[208,ink]]){
      g.beginPath();g.arc(0,257,r,Math.PI,tau);
      g.lineTo(r,766);g.lineTo(-r,766);g.closePath();
      g.fillStyle=paint;g.fill();
    }
    g.save();g.clip();
    g.translate(0,288);
    const colors=cool?['#278dc2','#115ad7','#a3f6ff','#154d92']:['#db380a','#ffad17','#ff7621','#aa290d'];
    for(let i=0;i<24;i++){
      g.save();g.rotate(i*tau/24);
      poly(colors[i%4],[0,0],[-69,581],[73,581]);
      g.restore();
    }
    disk(161,ink);disk(151,gold);disk(141,cool?'#062770':'#7e1509');
    if(cool) { g.save();g.scale(.62,.62);bolt();g.restore(); }
    else star(135);
    for(let i=0;i<6;i++)stroke(ink,10,[-212,222+51*i],[0,332+51*i],[212,222+51*i]);
    g.restore();g.restore();
  }
  let seed=418;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  g.globalCompositeOperation='source-atop';
  for(let i=0;i<29000;i++){
    rect(i%2?'#2f0c2124':'#ffe7a71a',rnd()*2048,rnd()*2048,1+rnd()*12,1+rnd()*7);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

export function palaceMosaic(scene,world,runners) {
  const points=[],uv=[],index=[],waves=[];
  const p=new THREE.Vector3();
  for(const {frame,count,rise,depth,width,cool} of runners){
    const [a,b,w,h]=cool?river:carpet;
    const period=Math.max(1,Math.round(width*2/(rise+depth)));
    const band=(y,z,t)=>{
      for(const s of [0,1]){
        p.set(width*(s-.5),y,z).applyMatrix4(frame);
        points.push(p.x,p.y,p.z);
        uv.push((a+2+s*(w-4))/2048,1-(b+2+t*(h-4))/2048);
        waves.push(0);
      }
    };
    for(let i=0;i<count;i++){
      const y=(i+.5)*rise,z=i*depth,k=points.length/3;
      const start=(i%period)/period, fold=start+rise/((rise+depth)*period);
      // Split the normals at each fold but keep the weave continuous.
      band(y-rise,z,start);
      band(y,z,fold);
      band(y,z,fold);
      band(y,z+depth,start+1/period);
      for(const j of [k,k+4])index.push(j,j+2,j+3,j,j+3,j+1);
    }
  }
  const panel=(area,x,y,z,w,h,yaw=0,pitch=0,roll=0,cloth=false)=>{
    const [a,b,width,height]=area;
    const rot=new THREE.Euler(pitch,yaw,roll,'YXZ');
    const n=cloth?8:1;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const s=i/n,t=j/n;
      const k=points.length/3;
      p.set(w*(s-.5),h*(.5-t),cloth ? .084*Math.cos(s*15.7):0).applyEuler(rot);
      points.push(x+p.x,y+p.y,z+p.z);
      uv.push((a+2+s*(width-4))/2048,1-(b+2+t*(height-4))/2048);
      waves.push(cloth?t:0);
      if(i*j>0)index.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
    }
  };
  const floor=(area,x,y,z,w,h,yaw=0)=>panel(area,x,y+.045,z,w,h,yaw,-tau/4);
  for(const s of [-1,1]){
    const style=s>0?river:carpet, flag=s>0?lightning:victory;
    for(const z of [-58,-46,-34])floor(style,15*s,78.5,z,8.4,12);
    floor(sun,15*s,78.53,-44,7.6,7.6);
    for(const z of [-10.5,10.5])floor(style,s*44,60.5,z,9.6,21);
    for(const x of [27.05,35.15])floor(style,s*x,60.5,0,7.5,8.1,tau/4);
    floor(sun,s*44,60.55,0,13,13);
    floor(sun,s*38,74.5,1,15.5,15.5);
    floor(style,s*44,74.5,36,6.5,22);
    floor(sun,s*44,74.52,52,9.2,9.2);
    floor(carpet,17*s,90.5,22,7.6,28);
    floor(sun,17*s,90.52,26,10,10);
    floor(style,14*s,60.5,38,6.5,26);
    floor(river,s*15,60.5,-46,12,27);
    floor(sun,s*15,60.53,-47,9.4,9.4);
    floor(carpet,10.2*s,103.3,30,5.6,19.95);
    floor(border,43.92*s,60.5,35,21,1.56,tau/4);
    floor(sun,44*s,60.53,42,9.1,9.1);
    for(const x of [13,28,43,58])floor(border,s*x,60.5,58.3,15,1.64);
    floor(river,36.37*s,74.5,-20,6.88,23.6,tau/4);
    for(const z of [-12,0,12]) {
      floor(stripe,10.15*s,60.5,z,12,1.07,tau/4);
      floor(border,14*s,60.5,z,12,1.2,tau/4);
    }
    // Aether silk under the central lion crest. No sightline crosses fabric.
    panel(flag,s*20.9,96.5,37.61,6.28,11.9,Math.PI,0,0,true);
    for(const x of [10.8,23.4])panel(flag,s*x,85.4,8.09,3.44,8.68,Math.PI,0,0,true);
    for(const z of [45.5,54.5])panel(victory,8.08*s,96.57,z,4.72,10.71,-s*tau/4,0,0,true);
    for(const x of [11.3,18.75])panel(flag,s*x,69.5,-63.97,5.23,12.51,Math.PI,0,0,true);
    for(const z of [-53.5,-38.5])panel(flag,s*26.12,68.8,z,5.5,11.8,s*tau/4,0,0,true);
    for(const z of [-14,14])panel(flag,s*63.99,67.42,z+(z*s>0?4.6:0),4.4,9.78,s*tau/4,0,0,true);
    for(const z of [-1,1]) {
      const bay=s>0?glass:forge;
      for(const x of [31.5,56.5])panel(bay,x*s,66.75,z*22.42,6.98,10.61,z>0?Math.PI:0);
      for(const x of [35,44,53])panel(bay,x*s,67,z*25.61,7.01,10.85,z<0?Math.PI:0);
      for(const x of [35,51])panel(border,x*s,72.49,z*25.64,16,1.43,z<0?Math.PI:0);
      if(z>0)for(const u of [-12,-4,4,12])panel(border,s*25.9,76.24,-46+u,8,1.16,s*tau/4);
    }
    panel(flag,s*15,67.96,-28.14,7.4,13.19,0,0,0,true);
    panel(flag,s*26.09,99.04,40.27,5.42,6.62,0,0,0,true);
    panel(border,s*15,77,-63.58,18,1.48,Math.PI);
    panel(border,s*21,101.05,37.9,22,1.47,Math.PI);
    for(const z of [-11.5,11.5])panel(flag,s*27.94,67,z,3.2,8.66,s*tau/4,0,0,true);
  }
  for(const x of [-48,-24,0,24,48])floor(river,x,74.5,52,6.8,24,tau/4);
  panel(sun,0,89.33,30,16.3,16.3,0,tau/4);
  for(const x of [-4.9,4.9])for(const z of [-38,-54])
    panel(border,x,76.34,z,16,1.8,tau/4,tau/4);
  floor(carpet,0,74.5,-20,6.8,49,tau/4);
  floor(sun,0,74.53,-20,7.65,7.65);
  floor(carpet,0,60.5,25,8.08,14);
  floor(carpet,0,60.5,55,8.08,18);
  floor(sun,0,60.53,25,11.1,11.1);
  floor(sun,0,60.53,52,11.1,11.1);
  floor(carpet,0,90.5,46,8.4,28);
  floor(sun,0,91.9,27,9.55,9.55);
  floor(sun,0,103.3,32,4.88,4.88);
  panel(sun,0,119.83,29.4,17.8,17.8,0,tau/4);
  floor(carpet,0,103.3,50,7.5,19.93);
  floor(sun,0,103.34,51,9.27,9.27);
  floor(carpet,18,18,-8,6.6,22,tau/4);
  floor(sun,22,18.03,-8,8,8);
  floor(river,-8,40,0,7,26,tau/4);
  floor(sun,-4,40.03,0,8,8);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('sway',new THREE.Float32BufferAttribute(waves,1));
  geometry.setIndex(index);geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({map:mosaic(),roughness:.64,metalness:.14,
    alphaTest:.46,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const time={value:0};
  material.onBeforeCompile=s=>{
    s.uniforms.wind=time;
    s.vertexShader='attribute float sway; uniform float wind;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float air=sin(wind*2.1+position.y*.94+.6*position.z+.52*position.x);
      transformed+=normal*sway*(.21+.17*air);
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(vMapUv.x>.5 && vMapUv.y<.375)totalEmissiveRadiance+=diffuseColor.rgb*1.29;`);
  };
  world.anim.push((dt,t)=>{time.value=t;});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.name='Laurel mosaics and victory standards';
  scene.add(mesh);
}
