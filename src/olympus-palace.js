import { courtOfThunder, rosette, wings, chalice, riverGate, aegis } from './olympus-legends.js';
import * as THREE from 'three';
import { palaceMosaic } from './olympus-mosaic.js';
import { relics } from './olympus-relics.js';
import { spring } from './olympus-spring.js';
import { underworld } from './olympus-hades.js';
import { Relief } from './relief.js';

const pi = Math.PI, half = pi/2;
const ivory=0xffefd6, marble=0xe2d2c3, umber=0x996e5d, gold=0xffbd43, gilt=0xffe08b;
const bronze=0xb56224, dark=0x23182d, basalt=0x443048, wine=0x991935, blue=0x16517d;
const ember = new THREE.Color(5,1.05,.08), ice = new THREE.Color(.25,2.3,4);

function cutStone({polygonOffset, polygonOffsetFactor, polygonOffsetUnits}) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors:true, polygonOffset, polygonOffsetFactor, polygonOffsetUnits, roughness:.67,
  });
  material.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vBlock; varying vec3 vFace;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBlock=position; vFace=normal;');
    s.fragmentShader = 'varying vec3 vBlock; varying vec3 vFace;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      bool flatStone=abs(vFace.y)>.95;
      vec2 plan=flatStone ? vBlock.xz : vec2(abs(vFace.x)>.9 ? vBlock.z : vBlock.x, vBlock.y-.5);
      vec2 dims=flatStone ? vec2(3.,3.) : vec2(3.6,1.6);
      vec2 p=plan/dims;
      if (!flatStone) p.x+=mod(floor(p.y),2.)*.5;
      vec2 id=floor(p), st=fract(p);
      vec2 seam=min(st,1.-st)*dims;
      float tile=fract(52.982*fract(dot(id,vec2(.06711,.005837))));
      float ramp=sin(dot(plan,vec2(.67,.41))+sin(plan.y*.79)*.43);
      float vein=sin(7.*ramp+plan.y*.43+sin(plan.x*2.+plan.y*3.)*.3);
      float fleck=sin(6.*plan.x+plan.y*2.)*.34+sin(plan.y*13.+plan.x*6.)*.18;
      float shade=.94+tile*.1+.023*ramp-.07*smoothstep(.7,.99,vein+fleck*.28);
      float dist=min(seam.x,seam.y);
      float aa=max(.003,fwidth(plan.x)+fwidth(plan.y));
      shade*=mix(1.,.58+.42*smoothstep(.012,.027+aa*.5,dist)+.08*(1.-smoothstep(.033,.054,dist)),1.-smoothstep(.03,.23,aa));
      vec3 mineral=diffuseColor.rgb;
      bool trim=mineral.r>mineral.b*3.7;
      if (!trim) {
        float wing=smoothstep(20.,32.,abs(vBlock.x))*(1.-smoothstep(22.,32.,abs(vBlock.z)));
        vec3 stone=mix(vec3(.64,.55,.52),vec3(.66,.66,.76),smoothstep(74.,93.,vBlock.y));
        vec3 wall=mix(vec3(.34,.25,.28), vBlock.x>0. ? vec3(.109,.151,.25):vec3(.255,.093,.11),wing);
        wall=mix(wall,vec3(.51,.45,.45),smoothstep(79.,90.,vBlock.y));
        if(flatStone && abs(vBlock.y-60.5)<.04 && wing>.05) {
          vec2 local=vec2(abs(vBlock.x)-44.,vBlock.z);
          vec3 tint=vBlock.x>0. ? vec3(.08,.55,1.):vec3(1.,.23,.052);
          float pool=1.-smoothstep(3.,15.,length(local));
          float rays=1.-smoothstep(.6,5.4,abs(abs(local.x)-11.8));
          float pane=rays*smoothstep(2.,22.,abs(local.y));
          stone*=vec3(.76,.69,.78)+vec3(.3,.26,.31)*pool;
          stone+=tint*(pool*.42+pane*.78);
        }
        if (vBlock.y<58.) stone=vec3(.15,.075,.115);
        mineral=flatStone ? stone : wall;
        if (vFace.y<-.5 && flatStone) mineral=vec3(.14,.075,.11);
      }
      diffuseColor.rgb=mineral*shade;
    `);
  };
  return material;
}

export function palaceColumn(world,x,z,base,height,width=1) {
  (world.palaceColumns ||= []).push([x,z,base,height,width]);
  const r=.95*width;
  world.colliders.push({type:'box', min:new THREE.Vector3(x-r,base,z-r), max:new THREE.Vector3(x+r,base+height,z+r)});
}

function colonnade(scene,world,material) {
  const shaft = new Relief();
  shaft.box(dark,0,.21,0,2,.42,2);
  shaft.box(gold,0,.5,0,1.97,.17,1.97);
  shaft.turn([[1,.58,marble],[.86,.82,bronze],[.88,.88,gold],[.9,1.18,gilt],[.79,1.28]],10);
  const groove = (i,r,y) => {
    const a=i*pi/18;
    const width=i%3 === 1 ? r*.875 : r;
    return [Math.cos(a)*width,y,Math.sin(a)*width];
  };
  for(let i=0;i<36;i++) {
    shaft.face([0xcdbcb3,0xeedbd0,ivory][i%3],
      groove(i,.806,1.27),groove(i,.7,10.42),groove(i+1,.7,10.42),groove(i+1,.806,1.27));
  }
  shaft.turn([[.71,10.39,gold],[.8,10.52,bronze],[.8,10.66,dark],[.78,10.92,gold],
    [1.06,11.29,gilt],[1.08,11.42]],10);
  shaft.box(marble,0,11.61,0,2.27,.39,2.27);
  shaft.box(gold,0,11.9,0,2.45,.2,2.45);
  const instances=world.palaceColumns;
  const mesh=new THREE.InstancedMesh(shaft.geometry(),material,instances.length);
  const matrix=new THREE.Matrix4();
  // Seat each capital just inside the lintel, clear of the arch's top face.
  instances.forEach(([x,z,base,h,width],i)=>mesh.setMatrixAt(i,matrix.makeScale(width,(h+.04)/12,width).setPosition(x,base,z)));
  mesh.name='Fluted marble colonnades';
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  scene.add(mesh);
  delete world.palaceColumns;
}

// One moulding spans the face of each lintel, with dark reveals below the lip.
function cornice(m,w,d=1,scale=1) {
  for(const [color,y,h,p] of [[bronze,-.72,.22,0],[ivory,-.42,.38,.1],[dark,-.105,.25,.22],
      [gold,.12,.21,.3],[marble,.39,.35,.46],[gilt,.61,.13,.57]]) {
    m.box(color,0,y*scale,0,w+p*scale,h*scale,d+p*scale);
  }
}

function vault(hall,x,top,z,w,rise,d,yaw=0) {
  const {trim,solid}=hall;
  const m=trim.at(x,top,z,yaw);
  const n=w>=22?16:10;
  const curve=(i,r=0)=> {
    const a=(i/n-.5)*pi;
    return [(w*.5-.78+r)*Math.sin(a), (rise+r)*Math.cos(a)-rise-1.12];
  };
  const arch=[[-w/2,-rise-1.12]];
  for(let i=0;i<=n;i++) arch.push(curve(i));
  arch.push([w/2,-rise-1.12],[w/2,0],[-w/2,0]);
  solid.at(x,top,z,yaw).slab(marble,arch,0,d,umber);
  for(const sign of [-1,1]) {
    const face=m.at(0,0,sign*d*.5,sign===1?0:pi);
    for(let i=0;i<n;i++){
      const band=(r0,r1,c,depth)=>face.face(c,
        [...curve(i,r0),.02],[...curve(i+1,r0),.02],[...curve(i+1,r1),depth],[...curve(i,r1),depth]);
      band(0,.22,gold,.13);
      band(.22,.65,i%2===0?dark:basalt,.08);
      band(.65,.78,bronze,.04);
    }
    face.slab(gold,[[-.57,-.09],[.57,-.09],[.34,-1.57],[0,-1.82],[-.34,-1.57]],.15,.36,bronze);
    // Fit a strip to each face. The stone owns the top of the arch.
    face.box(gold,0,-.13,.075,w,.18,.15);
  }
}

function templeRoof(hall,x,y,z,w,d,h,accent) {
  const shell=hall.solid.at(x,y,z);
  shell.box(dark,0,.91,0,w,1.82,d);
  shell.slab(wine,[[-w/2,1.82],[w/2,1.82],[0,h+1.82]],0,d,0x8a2530);
  const edge=hall.trim.at(x,y,z);
  cornice(edge.at(0,1.56,0),w+.5,d+.5,.78);
  const angle=Math.atan2(h,w/2);
  const len=Math.hypot(w/2,h);
  for(const s of [-1,1]) {
    // The gilded eave frames the soffit without duplicating its underside.
    edge.box(gold,0,.06,s*(d/2-.08),w+.22,.22,.38);
    edge.box(gold,s*(w/2-.08),.06,0,.38,.22,d-.54);
    const face=edge.at(0,1.85,s*d/2,s===1?0:pi);
    face.slab(accent,[[-w*.465,.06],[w*.465,.06],[0,h-.08]],.22,.46,bronze);
    face.box(bronze,0,.18,.34,w+.8,.18,.48);
    const crest=face.at(0,h*.4,.56);
    wings(crest,h*.41);
    rosette(crest.at(0,0,.66),h*.31);
    const rafter=edge.at(s*w/4,h/2+1.89,0,0,0,-s*angle);
    rafter.box(dark,0,.08,0,len+1,.36,d+1.4);
    shell.at(s*w/4,h/2+1.89,0,0,0,-s*angle).box(0xc0402c,0,.41,0,len+1.2,.38,d+1.6);
    for(const side of [-1,1]) {
      rafter.box(gold,0,.42,(d/2+.84)*side,len+1.48,.63,.31);
      rafter.box(gilt,0,.77,(d/2+.89)*side,len+1.65,.11,.34);
    }
    for(let i=-Math.floor(d/3);i<=d/3;i++) rafter.box(0xed6837,0,.61,i*1.5,len+1.1,.16,.15);
    const count=Math.floor(w/2.15);
    for(let i=0;i<count;i++) {
      const u=w*((i+.5)/count-.5);
      face.box(i%3===0?gold:marble,u,-1.21,.07,.68,.87,.26);
    }
    const studs=Math.ceil(d/2);
    for(let i=0;i<studs;i++)edge.box(gold,s*(w*.5+.04),.65,d*((i+.5)/studs-.5),.24,.81,.48);
  }
  edge.box(gilt,0,h+2.41,0,.66,.64,d+2.5);
}

function stairs(hall,position,w,len,dh,cool=false) {
  const m=hall.trim.at(...position);
  const count=Math.round(dh/.29);
  const depth=len/count, rise=dh/count;
  const angle=Math.atan2(dh,len);
  const incline=m.at(0,dh/2,len/2,0,-angle);
  const span=Math.hypot(len,dh);
  incline.box(basalt,0,-.68,0,w-.12,1.04,span-.12);
  for(const side of [-1,1]){
    incline.box(gold,side*w/2,-1.04,0,.19,.18,span-.2);
    incline.box(marble,side*(w/2-.31),-.24,0,.75,.62,span);
    incline.box(gold,side*(w/2-.31),.09,0,.22,.07,span-.08);
  }
  // Inlay the runner between the stone edges, flush around each nosing.
  const width=w*.58;
  hall.runners.push({frame:m.frame,count,rise,depth,width,cool});
  for(const [l,r] of [[-w/2,-width/2],[width/2,w/2]])for(let i=0;i<count;i++){
    const y=rise*(i+.5),z=i*depth;
    m.face(i%2===0?ivory:marble,[l,y,z],[l,y,z+depth],[r,y,z+depth],[r,y,z]);
    m.face(umber,[r,y-rise,z],[l,y-rise,z],[l,y,z],[r,y,z]);
  }
}

function coffers(m,w,d,cols,rows,paint) {
  const dx=w/cols, dz=d/rows;
  for(let col=0;col<cols;col++)for(let row=0;row<rows;row++) {
    const cell=m.at(dx*(col+.5)-w/2,0,dz*(row+.5)-d/2);
    const rim=(a,y)=>{
      const x=dx/2-a, z=dz/2-a;
      return [[-x,y,-z],[x,y,-z],[x,y,z],[-x,y,z]];
    };
    let edge=rim(.016,-.066);
    for(const [inset,height,color] of [[.11,-.25,bronze],[.24,-.25,gilt],[.46,-.091,umber],[.54,-.085,gold]]){
      const inner=rim(inset,height);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        cell.face(color,edge[j],edge[k],inner[k],inner[j]);
      }
      edge=inner;
    }
    cell.face(paint,...edge);
    if(cols===1 && rows===1)continue;
    const star=cell.at(0,-.135,0,0,0,0,Math.min(dx,dz)*.19);
    const point=(i,r)=>[r*Math.cos(i*pi/4),0,r*Math.sin(i*pi/4)];
    const hub=Array.from({length:8},(_,j)=>point(j-.5,.46));
    star.face(gilt,...hub);
    for(let j=0;j<8;j++)star.face(j%2?bronze:gold,hub[j],point(j,j%2?.86:1.29),hub[(j+1)%8]);
  }
}

function terraces(hall) {
  const {trim:m,solid,world}=hall;
  const column=(x,z,y,h,r)=>palaceColumn(world,x,z,y,h,r);
  for(const s of [-1,1]) {
    stairs(hall,[17*s,74.5,-16],10,24,16);
    stairs(hall,[15*s,74.5,-24,pi],12,4.5,4,s>0);
    stairs(hall,[54*s,60.5,-18],8,36,14,s>0);
    coffers(m.at(13.1*s,77.5,-46),14,29,2,4,0x34213a);
    coffers(m.at(20*s,102.5,24),22,32,4,5,0x233055);
    coffers(m.at(6*s,102.5,30),5.96,19.96,1,3,0x34213a);
    coffers(m.at(20.5*s,89.5,24),23,32,3,4,0x34213a);
    coffers(m.at(17.55*s,120,29.4),15.84,20.96,3,4,0x4a1533);
    // The two flights frame the central drop into Hades.
    for(const x of [10.8,23.4])column(s*x,10,90.5,12,1.06);
    for(const x of [10.8,23.4])column(s*x,10,60.5,29,1.11);
    vault(hall,17.1*s,102.5,10,12.6,4.7,1.92);
    vault(hall,17.1*s,89.5,10,12.6,7.8,1.92);
    vault(hall,10.8*s,89.5,24,28,11.5,1.88,half);
    column(s*10.8,38,60.5,29,1.25);
    vault(hall,s*29,89.5,31,10,6,1.62,half);
    for(const [z,d] of [[20,12],[31,10]])vault(hall,s*29,102.5,z,d,3.7,1.57,half);
    // Northern stoa and the arch at each armory entrance.
    vault(hall,s*9,77.5,-50,16,6.4,1.5,half);
    vault(hall,s*22.7,73.5,0,12,4.3,1.7,half);
    vault(hall,s*62,73.5,0,11,4.4,2.9,half);
    vault(hall,s*32,73.5,52,16,6.8,4);
    vault(hall,s*48,73.5,52,16,6.8,4);
    vault(hall,s*44,73.5,36.25,21.5,5.5,4,half);
    vault(hall,s*14,89.5,71,14,7.5,2.2,half);
    column(s*14,52,74.5,15,1.07);
  }
  for(const z of [52,64,78])vault(hall,0,89.5,z,28,z===52?8:14,2.5);
  vault(hall,0,73.5,52,48,7.6,5.7);
  vault(hall,0,74,62,22,6.6,2.8);
  vault(hall,0,73.5,-20,44,7.1,4.35);
  vault(hall,0,89.5,38,21.6,9.8,2.22);
  for(const z of [39,50,59])vault(hall,0,102.5,z,z===39?20:17,4.2,1.15);
  // The upper entablature ties the split roof together over the sky slit.
  for(const [z,w,d] of [[10,18,2.5],[24,6,7],[38,6,4]])solid.box(marble,0,102.9,z,w,.8,d);
  vault(hall,0,102.5,10,21.6,6.2,2.16);
  cornice(m.at(0,103,8.45),63,1.5,1.49);
  cornice(m.at(0,90,39.7),64,.94,.93);
  cornice(m.at(0,74,47.2),120.16,.75,.7);
  cornice(m.at(0,73.94,-16.2),49,.78,.74);
  // Upper aqueduct. The arch over each lane clears the two vine exits.
  for(const [x,w] of [[-26.35,7.3],[-14.35,16.7],[-.5,11]])vault(hall,x,90.5,-26,w,5,3.7);
  solid.box(marble,4.5,90.8,-26,3,.6,6);
  column(-38,-26,60.5,30,1.08);
  vault(hall,-34,90.5,-26,8,4.2,3.7);
  for(const [z,y] of [[52,74.5],[71,60]])column(-38,z,y,90.5-y,1.12);
  for(const [a,b] of [[-26,-20],[-20,20],[20,26],[36,52],[52,71]]) {
    vault(hall,-38,90.5,(a+b)/2,b-a,b-a===40?8:4,3.25,half);
  }
  vault(hall,-26,90.5,71,24,9,3.6);
  // The highest sanctuary straddles the two halves of the Crown.
  for(const s of [-1,1]){
    for(const x of [5.45,14.15,22.6]){
      for(const z of [21.8,37])column(x*s,z,103.3,16.7,1.52);
    }
    column(22.6*s,29.4,103.3,16.7,1.52);
  }
  templeRoof(hall,0,120,29.4,51,21,8.9,0x3a1938);
  coffers(m.at(0,120,29.4),19.2,20.96,1,1,0x151b37);
  coffers(m.at(0,89.5,30),17.96,19.96,1,1,0x151b37);
}

function dome(hall,x,y,z,r,tint,glow) {
  const roof=hall.solid.at(x,y,z,0,0,0,r);
  const cap=hall.trim.at(x,y,z,0,0,0,r);
  const profile=[[0,0,dark],[1,0,gold],[1,.076,ivory],[.93,.115,basalt],[.93,.22,gold],
    [.88,.26,tint],[.81,.51,tint],[.66,.73,tint],[.4,.91,tint],[.14,1,gold],[.135,1.09,gilt],[0,1.12]];
  roof.turn(profile,16);
  for(let i=0;i<16;i++){
    const rib=cap.at(0,0,0,i*pi/8);
    rib.box(gold,0,.168,.916,.09,.1,.035);
    for(let j=6;j<10;j++){
      const [a,b]=profile[j-1], [c,d]=profile[j];
      rib.face(gold,[-.014,b,a+.007],[.014,b,a+.007],[.012,d,c+.007],[-.012,d,c+.007]);
    }
  }
  cap.turn([[.067,1.1,gold],[.044,1.23,glow],[.082,1.3,glow],[0,1.54]],8);
}

function sanctums(hall) {
  const {world,solid,trim:m}=hall;
  for(const s of [-1,1]) {
    const tint=s<0?wine:blue;
    const glow=s<0?ember:ice;
    const x=s*38;
    // Roof courts keep a clear aisle to both the ramps and the vines.
    for(const offset of [-10,10]){
      for(const z of [-22,-11,0,14,22])palaceColumn(world,x+offset,z,74.5,11.5);
      solid.box(ivory,x+offset,86.55,0,2.15,1.1,46);
      // Return the bronze moulding under the beam where it meets each roof.
      cornice(m.at(x+offset,86.68,0,half),46.4,2.34,.92);
    }
    for(const z of [-20,20]) {
      templeRoof(hall,x,86,z,24,6,2.14,tint);
      vault(hall,x,86,z,20,4.9,2);
    }
    if(s>0) {
      solid.box(basalt,x,86.6,-4,22,1.2,16);
      solid.box(basalt,40.1,86.6,8,17.8,1.2,8);
      dome(hall,39,87.2,-1.5,10,0x17527d,ice);
      solid.box(basalt,29.8,82,8.85,2.96,15,1.7);
      for(const offset of [-1.25,1.25])m.box(gold,29.8+offset,82,7.94,.25,15,.14);
      for(const z of [-10,11])vault(hall,x,86,z,20,5.5,2);
    }
    // An open stoa over the north channel.
    for(const z of [-62,-54.65])for(const px of [7.8,15.3,22.25])palaceColumn(world,s*px,z,78.5,12.5,1.1);
    palaceColumn(world,4.75*s,-81.6,60,16.4,1.26);
    vault(hall,4.75*s,76.4,-72.55,18.1,8.6,2.14,half);
    // Gate towers and their signal braziers.
    const t=m.at(s*56,60.5,-55);
    for(const a of [0,1,2,3]) {
      const face=t.at(0,0,0,a*half);
      face.box(dark,0,8.35,4.52,8.97,16.7,.09);
      face.box(tint,0,9.12,4.59,5.5,14.1,.12);
      face.box(bronze,0,9.1,4.68,3.54,14.22,.07);
      face.box(tint,0,9.1,4.75,3.25,13.97,.09);
      for(const post of [-3.6,3.6]){
        face.box(ivory,post,9.2,4.59,1.29,18.4,.46);
        face.box(gold,post,9.4,4.86,.38,14.6,.12);
      }
      rosette(face.at(0,10,4.85),1.93,glow);
      face.box(gold,0,17.7,4.63,9.2,1.1,.43);
    }
    cornice(t.at(0,18.73,0),11,11,1.4);
    cornice(t.at(0,21.04,0),11,11);
    solid.at(56*s,81.62,-55).turn([[3.75,0,basalt],[4,4,bronze],[4.89,5,dark],[4.74,6.75,gold],[5.7,7.23,gilt],[5.8,7.78,glow],[0,7.8]],12);
    for(let i=0;i<12;i++) {
      const cup=t.at(0,0,0,i*pi/6);
      cup.slab(gold,[[-1.1,27],[0,32.5],[1.1,27]],4.7,.57,bronze);
    }
    world.firepots.push({x:s*56,y:89.45,z:-55,color:s>0?0x4bdfff:0xff5809,scale:7});
    // Side aisles support the projecting balconies.
    palaceColumn(world,s*41.5,29,74.5,15,1.09);
    vault(hall,s*35.25,89.5,29,12.5,5,2);
    vault(hall,s*35.25,89.5,36,12.5,5,2);
    palaceColumn(world,s*41.5,36,74.5,15,1.09);
    palaceColumn(world,s*44,46.3,60.5,13);
    // Stone and bronze back the three hanging door plaques.
    solid.box(tint,s*26.62,69.9,0,.51,4.14,11.1);
    cornice(m.at(s*26.4,71.27,0,half),12,1,.93);
  }
  solid.box(basalt,0,97.44,37.72,19.9,3.89,.4);
  cornice(m.at(0,99.71,37.68),21,1,.84);
  for(const x of [-7.94,7.94])palaceColumn(world,x,37.72,90.5,5.1,.77);
  templeRoof(hall,0,91,-58.32,51.5,11,7.6,0x1f4766);
  coffers(m.at(0,91,-58.32),45.6,10.2,6,1,0x233055);
  templeRoof(hall,0,75.8,62,27.4,4,4.8,0x61182f);
  vault(hall,0,76.4,-81.6,9.5,4.1,2.15);
  for(const z of [-62,-54.65])vault(hall,0,91,z,15.6,5,1.88);
}

function shrines(hall) {
  const {solid,trim:m,world}=hall;
  for (const s of [-1,1]) {
    const tint=s<0?wine:blue, glow=s<0?ember:ice;
    // Triglyphs and recessed panels carry the same order around the outside.
    for(const [z,len,y] of [[-46,35,77.5],[0,51,73.5]]) {
      const side=m.at(s*25.55,y,z,s*half);
      if(z===-46){
        cornice(side,len,1.25,.89);
        for(const u of [-15,0,15])palaceColumn(world,s*25.62,z+u,60.5,17,.79);
        for(const u of [-7.5,7.5]) {
          side.box(basalt,u,-8.5,.04,12.1,15.6,.19);
          side.box(tint,u,-8.5,.13,10,14,.19);
        }
      }else{
        cornice(m.at(s*63.41,74,0,half),len,1.05,.78);
        for(const u of [-21,-6,6,21])palaceColumn(world,s*63.54,u,60.5,13,.83);
      }
    }
    for(const z of [-25.5,25.5]){
      const outside=m.at(44*s,60.5,z,z<0?pi:0);
      cornice(outside.at(0,13.36,0),39,1.04,.81);
      for(const u of [-16,-4.5,4.5,16]){
        outside.box(marble,u,6.5,.12,1.46,13,.51);
        outside.box(gold,u,6.5,.43,.49,10.6,.15);
      }
      outside.box(dark,0,.45,.24,33,.91,.58);
      outside.box(gold,0,.95,.31,33.14,.13,.65);
    }
    for (const z of [-1,1]) {
      const north=m.at(15*s,60.5,z<0?-63.5:-28.5,z<0?pi:0);
      north.box(basalt,0,.67,.07,17.8,1.35,.22);
      north.box(gold,0,1.35,.11,18.14,.23,.26);
      if(z<0)for(const u of [-8.25,0,8.25]) {
        north.box(ivory,u,8.5,.07,1,17,.47);
        north.box(gold,u,7.25,.38,.18,12,.29);
      }
    }
    // Crossed spears and aegides on the upper ends of each gallery.
    for(const [x,z,sz,dir] of [[s*44,-22.18,1.4,0],[s*44,22.38,1.62,pi],
      [s*15,-60.28,1.29,0],[s*15,-31.61,1.6,pi]]) {
      const bay=m.at(x,67.4,z,dir);
      const big=Math.abs(x)>20;
      const w=big?15.65:13.6;
      solid.at(x,67.4,z,dir).box(bronze,0,0,.01,w,8.6,.28);
      bay.box(dark,0,0,.17,w-.33,8.23,.14);
      bay.box(big?tint:blue,0,0,.24,w-.93,7.68,.12);
      for(const k of [-1,1]) {
        bay.rod(gold,[-k*5.6,-3.18,.42],[k*5,2.83,.42],.126);
        bay.slab(gilt,[[k*5.93,3.59],[k*4.64,3.23],[k*5.14,2.38]],.42,.31);
        bay.at(k*(w/2-.67),0,.41).box(ivory,0,0,0,.9,9.4,.89);
        rayLamp(bay.at(k*(w/2-.67),.6,.78),glow);
      }
      aegis(bay.at(0,0,.5,0,0,0,sz),big?tint:blue,glow);
    }
    // Hung shield racks retain their original cover volumes.
    for(const z of [-12,0,12]){
      const rack=m.at(59.86*s,65.4,z,-s*half);
      for(const u of [-1.81,1.81]){
        rack.rod(gold,[u,-2.6,0],[u,2.63,0],.1);
        rack.rod(bronze,[u,2.58,-.29],[u,8.15,-.29],.071);
      }
      aegis(rack.at(0,0,.03,0,0,0,.87),tint,glow);
    }
    for(const z of [-16,-7,7,16]) {
      const block=m.at(s*27.48,66.97,z,s*half);
      block.box(marble,0,0,0,.67,13,.52);
      block.box(gold,0,0,.25,.17,11,.17);
    }
    for(const u of [-7.7,7.7]){
      const side=solid.at(s*44+u,60.5,21.45);
      side.turn([[0,0,dark],[.85,0,dark],[.75,1,ivory],[.56,10.74,gold],[1.01,11.72,dark],[1.12,13,dark],[0,13]],9);
    }
    for(const u of [-3,3]){
      const rack=m.at(60.41*s,70.27,u,-s*half);
      rack.rod(gold,[0,-.38,0],[0,3,0],.1);
    }
    for(const z of [43.8,50,56.2]){
      const post=m.at(s*8.45,90.5,z,-s*half);
      post.box(dark,0,6,.17,1.23,12,.47);
      post.box(gold,0,6,.45,.52,12,.17);
      rayLamp(post.at(0,4.68,.63),ember);
    }
    for(const x of [12.6,27.67]){
      const post=m.at(x*s,96.4,37.91,pi);
      post.box(ivory,0,0,0,1.04,12,.54);
      rayLamp(post.at(0,0,.4),glow);
    }
    // A deep frieze wraps the exterior parapet of each Crown balcony.
    const sill=m.at(44.08*s,94,28,s*half);
    sill.box(dark,0,0,0,15.93,6.84,.19);
    sill.box(tint,0,0,.11,14.61,5.71,.19);
    cornice(sill.at(0,3.32,-.9),16.76,2.52,.77);
    cornice(sill.at(0,-3.85,-.96),16.67,2.22,.93);
    wings(sill.at(0,-.36,.28),.82);
    rosette(sill.at(0,0,.52),1.32,glow);
    for(const u of [-7.47,7.47])sill.box(gilt,u,0,.08,.74,6.62,.59);
    for(const z of [20,31]){
      const flank=m.at(s*32.04,94.5,z,s*half);
      flank.box(dark,0,0,.04,5.68,7.76,.14);
      flank.box(tint,0,0,.11,4.94,7.4,.17);
      for(const b of [-1,1])flank.box(ivory,b*2.65,0,.22,.51,7.67,.26);
      rayLamp(flank.at(0,.37,.26),glow);
    }
    cornice(m.at(s*31.21,102.77,24,half),32.24,1.66,.96);
    // The gods' balcony light court opens onto the champion below.
    cornice(m.at(20.5*s,89.65,8.2),23,1.22,.74);
    const altar=m.at(0,91.15,27,s<0?pi:0);
    altar.box(dark,0,0,5.05,13.84,.81,.14);
    altar.box(gold,0,.59,5.03,14.12,.3,.22);
    for(const x of [-5.5,5.5])rosette(altar.at(x,0,5.15),.36,glow);
  }
  // Tie the long eastern approach into the flanking basalt.
  const bridge=m.at(74.5,73.25,54,0,0,-Math.atan2(2.5,29));
  // A shallow arched landing meets the last floating crown.
  const span=Math.hypot(29,2.5);
  bridge.box(basalt,0,-.8,0,span-.16,1.2,9.94);
  bridge.box(marble,0,-.19,0,span,.38,10);
  solid.box(marble,90,71.82,54,2.02,.36,7.63);
  m.box(bronze,90,72.024,54,2.08,.064,7.74);
  for(let j=0;j<14;j++){
    const x=span*((j+.5)/14-.5);
    bridge.box(j%2?blue:0x123665,x,.024,0,span/14,.04,5.76);
    for(const s of [-1,1]){
      bridge.box(j%2?ivory:marble,x,.019,s*4,span/14-.042,.042,1.9);
      const tip=bridge.at(x,.073,s*3.32,-half);
      tip.face(gold,[-.24,0,-.42],[0,0,.42],[.24,0,-.42]);
    }
  }
  for(const z of [-4.92,-3.67,-2.97,-2.76,2.76,2.97,3.67,4.92])
    bridge.box(gold,0,.051,z,span-.14,.044,.114);
  for(const s of [-1,1]){
    bridge.box(gold,0,-.42,s*5,29.1,.5,.2);
    bridge.box(bronze,0,-1.35,s*4.81,29.1,.22,.46);
  }
  palaceColumn(world,63,54,60.5,11.98,1.59);
  palaceColumn(world,85,54,60,10.72,1.8);
  vault(hall,74,70.86,54,22,7.11,4);
  solid.box(marble,63,72.62,54,4,.38,8);
}

function rayLamp(m,color) {
  m.box(bronze,0,0,.05,.6,2.86,.61);
  m.box(color,0,0,.21,.41,2.34,.53);
  for(const k of [-1,1])m.box(gold,0,k*1.17,.26,.81,.25,.7);
}

function sanctuary(hall,wp,pk) {
  const {world,solid,trim}=hall;
  // Rise behind the Crown. The spring hall roof is the shared landing.
  for(const side of [-1,1]) {
    const west=side<0;
    // Leave the east launch a clear approach beside the landing.
    solid.box(marble,west?-37:35.8,90,41.5,west?10:7.6,1,11);
    world.ramps.push({
      axis:'x', minX:west?-32:10, maxX:west?-10:32, minZ:40, maxZ:47,
      h0:west?90.5:103.3, h1:west?103.3:90.5, crestBlend0:.85,crestBlend1:.85,
    });
    stairs(hall,[side*32,90.5,43.5,-side*half],7,22,12.8);
    const cut=p=>p.map(([x,y])=>[x*side,y]);
    solid.slab(basalt,cut([[10,89.51],[32,89.51],[10,102.29]]),43.5,6.93,umber);
    const cheek=trim.at(0,0,46.99);
    cheek.slab(gold,cut([[10.3,89.83],[30.31,89.83],[10.3,101.44]]),0,.31,bronze);
    cheek.slab(west?wine:blue,cut([[10.64,90.22],[28.86,90.22],[10.64,100.81]]),.21,.32);
    for(const [x,y,r] of [[14.44,94,1.96],[20.2,92.1,1.05],[24.1,91.12,.54]])
      rosette(cheek.at(x*side,y,.45),r,west?ember:ice);
    cornice(trim.at(21*side,89.37,46.29),22,1.69,.8);
    // The wall behind the stairs carries a matching field above each flight.
    for(const x of [12,17,22,27,31]){
      const height=.55+.55*(x-10);
      const post=trim.at(side*x,102.46,40.08);
      post.box(x===31?gold:ivory,0,-height/2,0,.57,height,.42);
      post.box(gold,0,-.28,0,1.02,.59,.54);
    }
    const path=[[38*side,west?91.1:90.5,28],[38*side,west?91.1:90.5,43.5],
      [33*side,90.5,43.5],[8*side,103.3,43.5],[0,103.3,43.5]];
    for(const node of path.slice(1,-1)) wp(world,...node);
    for(let i=1;i<path.length;i++)world.manualLinks.push([...path[i-1],...path[i]]);
    for(const [x,z] of [[10,32],[10,18],[22,14]])wp(world,x*side,103.3,z);
    world.manualLinks.push([8*side,103.3,43.5,10*side,103.3,32],
      [10*side,103.3,32,10*side,103.3,18],[10*side,103.3,18,22*side,103.3,14],
      [10*side,103.3,32,0,103.3,32]);
  }
  // Walk out of the water in either direction without jumping the lip.
  world.ramps.push({axis:'x',minX:-35,maxX:-32,minZ:20.55,maxZ:47,h0:91.1,h1:90.5,crestBlend0:.5});
  const apron=trim.at(-33.5,90.8,33.775,0,0,-Math.atan(.2));
  apron.box(marble,0,-.13,0,Math.hypot(3,.6),.29,26.34);
  for (const x of [-1.35,1.3])apron.box(gold,x,.035,0,.14,.045,26.2);
  for(const z of [32,43.5])wp(world,0,103.3,z);
  world.manualLinks.push([0,103.3,32,0,103.3,43.5]);
  pk(world,'weapon',0,103.65,32,{weapon:'thunderbolt'});
  pk(world,'health',0,103.65,43.5);
  for(const node of world.waypoints)if(node.pos.y>101)node.manualLinksOnly=true;
  solid.box(ivory,0,102.9,32,6,.8,5);
  const altar=solid.at(0,103.3,24,pi);
  altar.turn([[0,0,dark],[3.4,0,bronze],[3.4,.32,gilt],[2.8,.58,dark],[2.5,1.24,gold],[2.5,1.49,basalt],[0,1.49]],12);
  chalice(altar.at(0,1.48,0,0,0,0,1.82),trim.at(0,104.78,24,pi,0,0,1.82));
  world.firepots.push({x:0,y:113.65,z:24,color:0xff7508,scale:3.6});
  // The support arch leaves the sunlit side courts open.
  for(const s of [-1,1]) {
    palaceColumn(world,s*34,44,60.5,29,1.2);
    vault(hall,s*34,89.5,39.8,8.4,4,2.2,half);
  }
}

export function olympusPalace(scene,world,collider,wp,pk) {
  underworld(scene,world,collider);
  const hall={scene,world,trim:new Relief(),solid:Relief.solids(),runners:[]};
  spring(hall,collider);
  terraces(hall);
  sanctuary(hall,wp,pk);
  sanctums(hall);
  shrines(hall);
  courtOfThunder(hall);
  riverGate(hall);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.19,roughness:.44});
  relics(hall,material);
  colonnade(scene,world,material);
  palaceMosaic(scene,world,hall.runners);
  const stone=hall.solid.mount(scene,'Olympian vaults',material,true);
  hall.solid.collide(world,stone,collider);
  hall.trim.mount(scene,'Olympian sculpture',material);
  return {'olympus-aether':cutStone,'olympus-palace':cutStone,checker:cutStone};
}
