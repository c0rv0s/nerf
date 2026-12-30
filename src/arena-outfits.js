import * as THREE from 'three';

const ink=0x151226, leather=0x753520, dark=0x411e22, tan=0xd8843a, cream=0xffedbe;
const brass=0xffb52d, brassLight=0xffdf69, silver=0xc4d5e5, steel=0x495167;
const sides=[-1,1];

// Join successive cross sections. All dimensions match the robot molds in cm.
function loft(rows) {
  const n=rows[0].length, indices=[];
  for(let j=1;j<rows.length;j++) for(let i=0;i<n;i++) {
    const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
    indices.push(a,b,a+n, b,b+n,a+n);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(rows.flat(2),3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*rows.length*2),2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const hatFit={
  Whiplash:14,Tornado:7,Cyclone:16,Vortex:19,Blitz:14,Comet:14,Turbo:15,Zapper:16,
  Meteor:10,Riptide:14,Nova:15,Quake:4,Phantom:15,Rocket:16,Tempest:14,Ember:14,
};

export function cowboyHat(name,{mesh,disk,star,ball},accent) {
  const h=hatFit[name];
  const felt=['Whiplash','Zapper','Tornado','Rocket','Comet','Quake'].includes(name) ? leather :
    ['Blitz','Ember','Meteor','Nova','Cyclone'].includes(name) ? 0x302132 : 0xde9b51;
  const band=felt===leather ? dark : leather;
  const ring=vertex=>Array.from({length:28},(_,i)=>{
    const t=i*Math.PI/14;
    return vertex(Math.sin(t),Math.cos(t));
  });
  const brim=(k,y)=>ring((s,c)=>[s*44*k,y+12*k**3*s**4-2.9*c*k,39*c*k]);
  const crown=(x,y,z,crease=0)=>ring((s,c)=>[
    x*s*(1-.21*Math.max(0,c)), y+crease*(s*s-.34)-c*1.6, z*c,
  ]);
  const part=(color,...rows)=>mesh(loft(rows),color,0,h,0);
  part(dark,brim(.02,-2),brim(.39,-2),brim(.73,-2),brim(1,-2));
  part(felt,brim(1,-2),brim(1,1),brim(.73,1),brim(.39,1));
  part(tan,brim(1.012,-1.7),brim(1.012,.25));
  part(felt,crown(24,-1,26),crown(22,12,24),crown(20,21,21,3),crown(17,23,18,5),
    crown(8,21,13,4),crown(.02,18,.02));
  part(band,crown(24.6,1,26.6),crown(23.5,8.6,25.4));
  part(accent,crown(23.8,6,25.95),crown(23.48,8.4,25.56));
  for(const s of sides) for(const t of [.47,.94,1.45,1.98,2.5]) {
    const c=Math.cos(t);
    ball(brass,24.2*s*Math.sin(t)*(1-.21*Math.max(0,c)),h+4.1-c*1.6,26.4*c,1.24);
  }
  disk(dark,0,h+4,26,7.1,2);
  star(brass,0,h+4,27.5,7.8);
  disk(brassLight,0,h+4,28.3,2.1,1,8);
}

export function bootShaft({shell,rod,plate},x,s,accent) {
  shell(dark,x,29,0,12.4,25,12,.78);
  shell(leather,x,31,0,12.6,20,12.2,.77);
  shell(tan,x,40,0,13.1,3,12.7,.98);
  for(const d of sides) {
    rod(cream,[x+s*11,37,8*d],[x+s*11,31,0],.89);
    rod(tan,[x+s*11,31,0],[x+s*10,28,5*d],.8);
    rod(dark,[x+s*9*d,37,-1],[x+s*9*d,44,-1],2.3);
  }
  plate(accent,x+s*12,36,0,[[0,4],[2.7,0],[0,-4],[-2.7,0]],1.3,s*Math.PI/2);
}

export function cowboyBoot({mesh,box,rod,ball,plate},x,s) {
  // Sloped heel, welt and a pointed toe.
  const section=(y,w,h,toe)=>[[-.73*w,y,-13],[-w,y,-9],[-w,y,8],[-.58*w,y,toe],
    [0,y,toe+1],[.58*w,y,toe],[w,y,8],[w,y,-9],[.73*w,y,-13]].map(([a,b,c])=>[a,b+c*h,c]);
  mesh(loft([section(5,.02,0,27),section(5,11,0,27),section(7.5,11,0,27),section(8,10,0,25),
    section(14,10,-.06,25),section(20,9,-.25,18),section(23,8,-.04,6),section(23,.02,-.04,6)]),leather,x,0,0);
  box(ink,x,3.6,-5.4,17,6.6,14,0,-.11);
  box(dark,x,6,-4,19,3.4,16);
  box(ink,x,4.6,12,19,2.7,18,0,-.06);
  box(tan,x,6.8,2,22.4,2,30);
  ball(dark,x,15,-3,9.1,9,10);
  for(const d of sides) {
    rod(brass,[x+d*8,12,18],[x,12,26],.9);
    rod(steel,[x+d*9,11,7],[x+d*9,11,-11],2.4);
    rod(silver,[x+d*9,11,-11],[x,11,-15],2.1);
    ball(brass,x+d*11,11,-1,2.2);
  }
  // Heel band, fork and an eight-point rowel, edge on to the rider.
  rod(silver,[x,11,-14],[x,14,-24],2.3,1.55);
  const teeth=Array.from({length:16},(_,i)=>{
    const t=i*Math.PI/8,r=i%2 ? 3.9 : 8;
    return [r*Math.cos(t),r*Math.sin(t)];
  });
  plate(brass,x,14,-25,teeth,2,Math.PI/2);
  rod(steel,[x-2.1,14,-25],[x+2.1,14,-25],2.6);
  ball(brassLight,x+s*2.3,14,-25,1.4);
  // The boot rests in the stirrup even when the rider turns.
  for(const d of sides) {
    rod(brass,[x+d*12,3.5,10],[x+d*11.9,18,10],1.35);
    rod(brass,[x+d*11.9,18,10],[x,25,6],1.35);
  }
  box(brass,x,2.4,10,26,2.8,6);
  rod(dark,[x,25,6],[x-s*13,27,-1],3);
}

// A narrow waist, flared tips and a shorter kick at the tail for riding switch.
export function powderSki({mesh,box,rod},x,s,accent,paint) {
  const edge=0x171a35, ice=0xa4f4ff;
  const rocker=[[-94,10,3],[-92,8,8],[-84,3,10],[-72,0,10],[-26,0,8],
    [25,0,8],[82,0,10],[96,2,11],[107,7,10.5],[114,14,8],[116,16,3]];
  const cut=(z,y,w)=>[[w,y+4,z],[-w,y+4,z],[-w,y,z],[w,y,z]];
  const strips=rocker.map(r=>cut(...r));
  mesh(loft(strips),edge,x,0,0);
  const top=([z,y,w],bias=0)=>[
    [w-.7,y+4.6,z+bias],[-w+.7,y+4.6,z-bias],[-w+.7,y+4,z-bias],[w-.7,y+4,z+bias],
  ];
  let previous=top(rocker[0]);
  for(const [color,profile,bias] of [
    [accent,rocker[1]],[ink,rocker[2]],[ice,rocker[3]],
    [paint,[-57,0,9],5*s],[cream,[-49,0,8.8],5*s],[accent,rocker[4]],[edge,rocker[5]],
    [ice,[37,0,8.1],-5*s],[accent,[46,0,8.4],-5*s],[ink,[58,0,8.8],-5*s],
    [accent,[66,0,9.2],-5*s],[cream,rocker[6]],[accent,rocker[7]],[paint,rocker[8]],
    [ice,rocker[9]],[accent,rocker[10]],
  ]) {
    const next=top(profile,bias);
    mesh(loft([previous,next]),color,x,0,0);
    previous=next;
  }
  for(const [z,y,w] of [rocker[0],rocker.at(-1)])box(accent,x,y+2,z,2*w,4.3,.87);
  box(steel,x,7,5,15,5,45);
  box(ink,x,9,4,16,4,39);
  for(const [z,d] of [[-16,-1],[24,1]]) {
    box(ink,x,10,z,18,10,9);
    box(ice,x,13,z+d,15,3,7);
    box(accent,x,10,z+d*5,14,4,2);
  }
  rod(silver,[x-11,16.5,-5],[x+11,16.5,-5],3);
}
