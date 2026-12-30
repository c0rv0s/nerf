import * as THREE from 'three';

const pi = Math.PI, half = pi/2;
const ivory=0xffefd6, marble=0xe2d2c3, umber=0x996e5d, gold=0xffbd43, gilt=0xffe08b;
const bronze=0xb56224, dark=0x23182d, basalt=0x443048, wine=0x991935, blue=0x16517d;
const ember = new THREE.Color(5,1.05,.08), ice = new THREE.Color(.25,2.3,4);

export function rosette(m,r,center=ember) {
  const med=m.at(0,0,0,0,half,0,r);
  med.turn([[1,0,bronze],[1,.15,gilt],[.82,.22,dark],[.6,.21,gold],[.48,.27,center],[0,.56]],12);
  for(let i=0;i<12;i++) {
    m.at(0,0,0,0,0,i*pi/6,r).face(i%2?gold:gilt,[-.15,.96,.07],[.15,.96,.07],[0,i%2?1.27:1.74,.04]);
  }
}

export function wings(m,scale) {
  for(const side of [-1,1]) {
    for(let j=0;j<7;j++) {
      const q=m.at(0,0,.05*j,0,0,-side*.076*j,scale);
      const a=[side*.18,-.5,.3], b=[side*1.06,.85,.22], c=[side*(6.2-j*.35),2.7-j*.265,0];
      const d=[side*(4.8-j*.3),1.25-j*.22,.15], ridge=[side*2.38,1.02-j*.11,.8];
      const face=(paint,...p)=>q.face(paint,...(side>0?p:p.reverse()));
      face(j%2?bronze:gold,a,d,ridge);
      face(umber,d,c,ridge);
      face(gilt,c,b,ridge);
      face(gold,b,a,ridge);
      face(bronze,b,c,d,a);
    }
  }
}


// Elliptical cross sections of a hammered bronze casting.
function cast(m,rows,n=12) {
  m.data.bodies?.push(m.data.indices.length);
  let prev;
  for (const [y,rx,rz,x,z,color] of rows) {
    const p=[];
    for (let i=0;i<n;i++) {
      const a=i*2*pi/n;
      p.push([x+rx*Math.sin(a),y,z+rz*Math.cos(a)]);
    }
    if (prev) for(let i=0;i<n;i++){
      const j=(i+1)%n;
      m.face(color,prev[i],prev[j],p[j],p[i]);
    }
    else m.face(color,...p.slice().reverse());
    prev=p;
  }
  m.face(rows[rows.length-1][5],...prev);
}

function helm(m,plume,glow,solid) {
  cast(solid,[
    [-1.16,.6,.79,0,.21,dark],[-.95,.92,1.02,0,.1,basalt],
    [.38,1.14,1.13,0,0,dark],[.45,1.24,1.36,0,.04,gilt],
    [.89,1.13,1.21,0,0,gold],[1.37,.72,.81,0,-.08,bronze],[1.49,.36,.51,0,-.11,gold],
  ]);
  for(const s of [1,-1]) {
    const cheek=m.at(s*.8,0,.71,.75*s);
    cheek.slab(gold,[[-.56*s,-.36],[-.48*s,-1.36],[.76*s,-.84],[.8*s,.54],[.32*s,.47],[.17*s,-.12]],.14,.23,bronze);
    cheek.slab(gilt,[[-.51*s,-.35],[.14*s,-.2],[.07*s,-.39],[-.31*s,-.56]],.28,.06);
    const eye=m.at(0,0,1.17,s*.48);
    eye.slab(glow,[[.19*s,-.08],[.94*s,.21],[.71*s,-.08],[.24*s,-.16]],-.005,.05);
    eye.slab(gold,[[0,.03],[1.16*s,.35],[1.12*s,.58],[0,.45]],.08,.29,bronze);
    m.at(1.17*s,.04,-.04,s*half,half).drum(gold,.43,.38,.21);
  }
  m.slab(gold,[[0,-.94],[.19,-.72],[.15,.12],[.31,.55],[0,.91],[-.31,.55],[-.15,.12],[-.19,-.72]],1.26,.32,bronze);
  m.slab(gilt,[[0,.18],[.17,.5],[0,.78],[-.17,.5]],1.45,.12);
  const mane=m.at(0,.16,-.22,half);
  const fan=(r,a)=>[r*Math.sin(a),r*Math.cos(a)];
  for(let i=0;i<14;i++){
    const a=-.72+i*.17, b=a+.17;
    mane.slab(i%3===0?0x771534:plume, [fan(1.64,a),fan(2.71,a),fan(2.69,b-.015),fan(1.64,b)],0,.61,0x63152b);
  }
  const arch=[];
  for(let k=0;k<=14;k++)arch.push(fan(1.64,-.72+k*.17));
  for(let k=14;k>=0;k--)arch.push(fan(1.2,-.72+k*.17));
  mane.slab(gold,arch,0,.76,bronze);
}

function cuirass(m,metal,plume,glow,solid) {
  cast(solid,[[5,1.84,1.12,0,0,dark],[6.01,1.68,1.08,0,.04,basalt],[6.37,1.79,1.2,0,.08,gold],
    [6.61,1.82,1.23,0,.11,bronze],[7.91,1.97,1.28,0,.11,metal],[9.46,2.5,1.49,0,.03,metal],
    [10.31,2.52,1.36,0,0,metal],[10.91,1.06,.88,0,0,gold],[11.39,.81,.86,0,0,dark]]);
  const insignia=m.at(0,9.05,1.51);
  wings(insignia,.365);
  rosette(insignia.at(0,0,.23),.78,glow);
  rosette(m.at(0,6.37,1.37),.54,glow);
  for(const s of [1,-1]){
    const shoulder=m.at(s*2.73,9.06,0,0,0,-s*.26);
    solid.at(s*2.73,9.06,0,0,0,-s*.26).turn([[0,0,bronze],[1.35,0,gold],[1.39,.26,metal],[1.19,.88,gold],[.83,1.38,gilt],[.3,1.48,gold],[0,1.49]],10);
    rosette(shoulder.at(0,.56,1.21),.47,glow);
    for(let i=0;i<3;i++)m.rod(gold,[0,7+i*.46,1.34],[1.52*s,7.48+i*.46,.91],.09);
  }
  const head=[0,12.12,.13,-.13,.09,0,1.13];
  helm(m.at(...head),plume,glow,solid.at(...head));
}

function greave(m,solid) {
  cast(solid,[[0,.91,1.42,0,.59,bronze],[.35,.91,1.42,0,.59,gold],[.69,.78,1.23,0,.5,basalt],
    [1,.61,.68,0,0,bronze],[1.21,.64,.66,0,0,gold],[3.28,.83,.8,0,-.21,ivory],[3.61,.91,.93,0,-.23,gold],
    [4.3,.77,.78,0,-.25,bronze]]);
  m.slab(gold,[[0,.68],[.43,2.91],[.64,3.42],[0,3.21],[-.64,3.42],[-.43,2.91]],.65,.21);
  rosette(m.at(0,3.94,.66),.62);
}

export function chalice(bowl,m=bowl) {
  bowl.turn([[0,0,dark],[1.4,0,bronze],[1.4,.32,gold],[.83,.63,gilt],[.47,.75,bronze],
    [.42,1.65,gold],[.68,1.84,gilt],[.62,2.08,gold],[1.38,2.55,bronze],[1.69,3.08,gold],
    [1.94,4.38,dark],[1.99,4.67,gilt],[2.09,4.75,gold],[2.11,4.93,gilt],[1.87,4.94,ember],[0,4.82]],24);
  for (const s of [-1,1]) {
    const points=[[1.54,4.19],[2.8,4.83],[3.06,4.16],[2.54,3.21],[1.32,2.51]];
    for(let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], [u,v]=points[i];
      m.rod(gold,[s*x,y,0],[s*u,v,0],.21,.21,8);
    }
    wings(m.at(0,3.35,0,s<0?pi:0),.81);
    rosette(m.at(0,3.71,1.86*s,s<0?pi:0),.7);
  }
}

// A seated champion overlooks the court. His dais, chair and armor stop shots.
export function courtOfThunder({solid,trim,world}) {
  const seat=solid.at(0,64.8,40,pi);
  const m=trim.at(0,64.8,40,pi);
  seat.box(dark,0,2.23,-.9,10.6,4.46,7.72);
  seat.box(wine,0,4.71,-.9,10.8,.5,7.77);
  seat.slab(basalt,[[-5.2,4],[5.2,4],[5.2,13.3],[3.4,16.2],[0,17.4],[-3.4,16.2],[-5.2,13.3]],-4.1,1.52,gold);
  const halo=m.at(0,12.96,-2.78,0,half);
  halo.ring(gold,4.6,.46,.55,32);
  halo.ring(ember,4.09,.13,.22,32);
  for(let i=-7;i<=7;i++){
    const spike=m.at(0,12.96,-2.92,0,0,i*pi/14);
    spike.slab(i%2?gold:gilt,[[-.46,4.55],[0,i%2?5.6:6.89],[.46,4.55]],0,.31,bronze);
  }
  m.box(bronze,0,-1.54,1,16.36,.35,14.5);
  m.box(dark,0,-2.58,1,16.19,1.9,14.21);
  m.box(gold,0,-3.79,1,16.62,.47,14.52);
  for(let i=-3;i<=3;i++)rosette(m.at(i*2.12,-2.59,8.11),.54);
  for(const s of [-1,1]) {
    m.at(s*5.46,0,-3.84).turn([[1,0,gold],[.89,2,marble],[.66,14,gold],[1.03,14.77,bronze],[1.03,15.1,gilt],[0,17.35]],8);
    seat.box(basalt,s*4.68,5.62,-.3,1.75,3.21,6.39);
    m.box(gold,s*4.68,7.12,-.3,1.87,.4,6.63);
    rosette(m.at(s*4.68,5.85,2.92),.93);
    seat.rod(marble,[s*1.74,5.7,.08],[2.22*s,5.27,4.6],1.31,1.15,10);
    m.rod(gold,[2.17*s,5.28,3.93],[2.22*s,5.18,4.27],1.24,1.21,10);
    const leg=[2.23*s,0,5.33,s*.13,0,0,1.18];
    greave(m.at(...leg),seat.at(...leg));
    const palm=s>0?[5.99,9.2,4.21]:[-5.14,8.3,3.55];
    const elbow=[4.47*s,8.24,.07];
    seat.rod(marble,[3.18*s,10.37,-.48],elbow,.94,.8,10);
    seat.rod(ivory,elbow,palm,.95,.64,10);
    m.rod(gold,[s>0?5.23:-4.82,s>0?8.76:8.25,1.97],palm,.99,.78,10);
    seat.at(...palm).turn([[0,-.72,bronze],[.66,-.67,marble],[.79,.14,ivory],[.62,.74,marble],[0,.74]],9);
  }
  // Share the seams between the seven folds of the champion's robe.
  for(let i=0;i<7;i++){
    const a=i/7-.5, b=(i+1)/7-.5;
    m.face(i%2?wine:0xa11437,[a*4.02,1.3,4.54],[b*4.02,1.3,4.54],[b*3.5,6.84,1.53],[a*3.5,6.84,1.53]);
  }
  const body=[0,0,-.26,0,0,0,1.12];
  cuirass(m.at(...body),ivory,0xd42122,ember,seat.at(...body));
  seat.rod(gold,[-5.14,.3,3.55],[-5.14,13.58,3.55],.2);
  m.at(-5.14,13.53,3.55).slab(ember,[[0,-.2],[1.3,3.01],[.4,2.73],[1.22,5.45],[-.97,2.06],[-.18,2.34]],0,.34,gold);
  const cup=[5.99,9.95,4.21,0,0,0,.83];
  chalice(seat.at(...cup),m.at(...cup));
  world.firepots.push({x:-5.99,y:78.85,z:35.79,color:0xff740a,scale:2.2});
}

export function aegis(m,color,glow,shield=m) {
  shield.at(0,0,0,0,half).turn([[0,-.22,dark],[1.97,-.22,bronze],[2.1,0,gold],[2.02,.21,gilt],
    [1.87,.27,dark],[1.72,.26,color],[1.14,.63,gold],[1.02,.7,color],[0,.87]],16);
  rosette(m.at(0,0,.79),.72,glow);
  for(let i=0;i<12;i++){
    const a=m.at(0,0,0,0,0,i*pi/6);
    a.face(gilt,[-.16,1.25,.65],[.16,1.25,.65],[0,1.72,.33]);
  }
}

function standingGuard(m,s,solid) {
  const glow=s<0?ice:ember;
  const metal=s<0?blue:wine;
  for(const k of [-1,1]) {
    const leg=[k*1.12,0,.84*k,k*.09];
    greave(m.at(...leg),solid.at(...leg));
    solid.rod(marble,[k*1.12,3.8,.84*k-.22],[k*.97,6.15,0],.66,.95);
    solid.rod(ivory,[k*2.75,9.51,0],[k*3.45,6.83,-.25],.8,.62,8);
    solid.rod(gold,[k*3.45,6.83,-.25],[k*3.18,6.95,1.76],.86,.66,8);
  }
  cast(solid,[[4.92,2.48,1.65,0,.06,gold],[5.23,2.4,1.63,0,0,dark],[6.09,1.71,1.18,0,0,metal]]);
  cuirass(m,ivory,metal,glow,solid);
  const shield=[-s*2.94,6.41,1.94,-s*.15,0,0,1.34];
  aegis(m.at(...shield),metal,glow,solid.at(...shield));
  solid.rod(gold,[s*3.18,0,2.07],[s*3.18,13,2.07],.142);
  const end=m.at(s*3.18,12.9,2.07);
  end.slab(gold,[[-.92,1.99],[-.45,.5],[-.1,.29],[0,2.88],[.1,.29],[.45,.5],[.92,1.99],
    [.75,.18],[0,-.34],[-.75,.18]],0,.4);
  rosette(end,.33,glow);
}

export function riverGate({solid,trim}) {
  for(const s of [-1,1]) {
    const x=s*24;
    solid.at(x,0,-97).turn([[0,0,dark],[10.4,0,dark],[9.6,19,gold],[10.4,20,basalt],[10.15,22,gold],[0,22]],12);
    const stance=[x,22,-97,pi,0,0,3.36];
    standingGuard(trim.at(...stance),s,solid.at(...stance));
    solid.box(basalt,x,41,-91,14,38,8);
    const pier=solid.at(8.87*s,0,-90);
    pier.turn([[0,0,dark],[2.2,0,bronze],[2,3,basalt],[1.38,53,gold],[2.2,54,dark],[2.28,59,bronze],[0,60]]);
  }
}
