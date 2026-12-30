import * as THREE from 'three';
import { WHEEL_CENTERS, WHEEL_RADIUS } from './skating.js';
import { cowboyHat, bootShaft, cowboyBoot, powderSki } from './arena-outfits.js';

const ink=0x171520, black=0x090914, iron=0x41404e, steel=0x928b91, bone=0xfff1d7;
const red=0xe62e27, blue=0x2542a6, yellow=0xffbe10, lime=0xb4ea19, violet=0x8131b9;
const teal=0x148785, pink=0xf32a81, cyan=0x3fc6e9, orange=0xff6114, olive=0x717246;
const sides=[-1,1];

// Paint, accent, trousers, boot, chest radius, arm radius, trouser radius, shin radius.
const suits = {
  Whiplash:[blue,red,ink,blue,21,9,9,11],
  Tornado:[0xa62226,yellow,0x942131,0x96262b,34,16,16,15],
  Cyclone:[ink,lime,0x968259,ink,16,6,17,12],
  Vortex:[violet,pink,ink,violet,20,9,10,8],
  Blitz:[yellow,bone,ink,yellow,16,6,8,8],
  Comet:[bone,red,red,bone,20,8,9,10],
  Turbo:[teal,yellow,teal,teal,33,16,16,14],
  Zapper:[pink,cyan,ink,pink,16,11,7,8],
  Meteor:[orange,yellow,iron,orange,32,17,13,13],
  Riptide:[blue,cyan,blue,cyan,16,6,17,7],
  Nova:[pink,yellow,pink,pink,16,10,8,13],
  Quake:[0x948687,red,iron,steel,35,18,15,14],
  Phantom:[0x272331,red,iron,ink,13,5,6,6],
  Rocket:[olive,yellow,0x5b573a,olive,24,11,16,13],
  Tempest:[0x274567,cyan,ink,bone,17,7,7,7],
  Ember:[0xa61c28,orange,0xb32227,ink,21,10,15,14],
};

// Coordinates in centimetres. The head uses its own origin.
function tools(p, y0=0) {
  const at=([x,y,z])=>[x/100,(y+y0)/100,z/100];
  const box=(c,x,y,z,w,h,d,roll=0,pitch=0)=>p.box(c,...at([x,y,z]),w/100,h/100,d/100,pitch,roll);
  const rod=(c,a,b,r,t=r,n=8)=>p.link(c,at(a),at(b),r/100,t/100,n);
  const ball=(c,x,y,z,w,h=w,d=w,n=8)=>p.oval(c,...at([x,y,z]),w/100,h/100,d/100,n);
  const disk=(c,x,y,z,r,d,n=12)=>p.tube(c,...at([x,y,z]),r/100,r/100,d/100,n);
  function mesh(g,c,x,y,z,roll=0,pitch=0,yaw=0) {
    g.rotateX(pitch).rotateY(yaw).rotateZ(roll).scale(.01,.01,.01);
    p.paint(g,c,...at([x,y,z]));
  }
  function shell(c,x,y,z,w,h,d,taper=1,roll=0,pitch=0) {
    const g=new THREE.CylinderGeometry(w,w*taper,h,8,1,false,Math.PI/8).scale(1,1,d/w);
    const flat=g.toNonIndexed();
    flat.computeVertexNormals();
    mesh(flat,c,x,y,z,roll,pitch);
  }
  function plate(c,x,y,z,path,depth=1,yaw=0,roll=0) {
    const shape=new THREE.Shape(path.map(([a,b])=>new THREE.Vector2(a,b)));
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).translate(0,0,-depth/2);
    mesh(g,c,x,y,z,roll,0,yaw);
  }
  function star(c,x,y,z,r) {
    plate(c,x,y,z,Array.from({length:10},(_,i)=>{
      const a=i*Math.PI/5, l=i%2?r*.43:r;
      return [Math.sin(a)*l,Math.cos(a)*l];
    }));
  }
  function cable(c,pts,r,end=r,n=6) {
    for(let i=1;i<pts.length;i++) {
      const dr=(end-r)/(pts.length-1);
      rod(c,pts[i-1],pts[i],r+dr*(i-1),r+dr*i,n);
      if(i<pts.length-1) ball(c,...pts[i],r+dr*i,undefined,undefined,6);
    }
  }
  return {box,rod,ball,disk,mesh,shell,plate,star,cable};
}

function robotHead(name,p,mounted) {
  const {box,rod,ball,disk,shell,plate,star,cable}=tools(p,160);
  const accent=suits[name][1];
  function helmet(c,eye,crest) {
    shell(ink,0,-1,1,16,23,17,.73);
    plate(iron,0,-8,13,[[-10,5],[10,5],[5,-7],[-5,-7]],6);
    for(const s of sides) {
      rod(iron,[s*12,0,0],[s*17,0,0],6);
      rod(accent,[s*17,0,0],[s*18,0,0],3);
      box(eye,s*6,-1,19,11,2.8,2,s*.21);
      plate(c,s*8,6,2,[[-17,-4],[12,-5],[21,5],[-4,10],[-13,4]],13,-Math.PI/2);
    }
    plate(c,0,8,15,[[-16,4],[-10,8],[10,8],[16,4],[13,-3],[0,-7],[-13,-3]],9);
    if(crest&&!mounted) rod(crest,[0,12,18],[0,24,-17],4,.2,4);
  }
  switch(name) {
    case 'Whiplash':
      helmet(blue,yellow,blue);
      plate(bone,0,-8,17,[[-10,4],[0,0],[10,4],[4,-9],[-4,-9]],4);
      for(let i=-3;i<=3;i++) {
        const a=Math.abs(i);
        const path=[[0,10,-8],[i*4,27-a*3,-18],[i*8,33-a*4,-36],[i*11,28-a*6,-57],[i*13,12-a*7,-74+a*4],[i*14,-7-a*8,-82+a*5]];
        if(mounted) for(let j=1;j<=4;j++)path[j][1]-=[0,19,23,19,7][j];
        cable(i%2?red:0xb41424,path,4,1.5);
        rod(ink,path[2],[i*8.45,path[2][1]-1,-39],3.7);
        rod(ink,path[4],path[5],2.6,0);
      }
      break;
    case 'Tornado':
      shell(0x7a1a20,0,-4,4,17,22,17,.83);
      shell(ink,0,-3,5,17,6,18,.99);
      box(yellow,0,-3,22,13,2,1);
      box(ink,0,-11,19,18,8,4);
      for(let i=-2;i<=2;i++) box(steel,i*3,-11,21,1,5,1);
      break;
    case 'Cyclone':
      ball(ink,0,0,0,17,17,17,12);
      for(const [z,r,c] of [[10,16,steel],[12,15,black],[14,12,yellow],[16,8,iron],[18,6,black]]) disk(c,0,0,z,r,4,16);
      disk(bone,-2,3,21,2.2,1);
      for(const s of sides) {
        rod(iron,[s*12,0,0],[s*23,0,0],11);
        rod(lime,[s*18,0,0],[s*22,0,0],12);
        cable(steel,[[s*20,0,0],[s*17,17,0],[0,21,0]],1.8);
      }
      rod(ink,[-19,6,0],mounted?[-31,12,-20]:[-26,29,0],1);
      break;
    case 'Vortex':
      shell(0x471363,0,0,0,20,37,21,1.14);
      plate(violet,0,2,12,[[-24,9],[-12,21],[24,24],[17,11],[23,-15],[0,-22],[-22,-14]],18);
      plate(black,0,0,22,[[-18,9],[-6,16],[14,13],[18,-7],[0,-16],[-16,-10]],1);
      for(const s of sides) for(const d of sides) box(pink,s*8,1,23,3,10,1,d*.78);
      break;
    case 'Blitz':
      helmet(yellow,red);
      for(let i=0;i<10;i++) {
        const a=mounted?1.39+i*.14:i*.265;
        const reach=39+i*2.6;
        rod(i%2?steel:bone,[0,10*Math.cos(a),-10*Math.sin(a)],[-i*1.2,reach*Math.cos(a),-reach*Math.sin(a)],6,0,4);
      }
      break;
    case 'Comet':
      helmet(bone,red);
      for(const s of sides) rod(bone,[s*9,8,-6],[s*14,mounted?9:24,-42],8,0,4);
      box(red,0,12,20,4,7,1);
      break;
    case 'Turbo':
      box(iron,0,-3,2,31,35,32,0,.18);
      box(0x625957,0,-3,19,29,32,5,0,.18);
      box(black,0,0,23,24,9,3);
      box(orange,0,0,25,20,2,1);
      for(const s of sides) rod(steel,[s*14,0,0],[s*19,0,0],5);
      break;
    case 'Zapper':
      box(pink,0,0,0,43,33,32,-.09);
      box(ink,0,0,16,40,30,4,-.09);
      box(black,0,0,18,36,26,2,-.09);
      for(const s of sides) {
        box(lime,s*9,4,20,9,4,1,s*.5);
        const tip=mounted?[s*28,9,-36]:[s*14,38,0];
        cable(iron,[[s*9,13,0],mounted?[s*19,11,-22]:[s*18,31,0],tip],1);
        ball(steel,...tip,2.5);
        for(let i=0;i<4;i++) box(ink,s*21,i*3-5,0,3,1.5,12);
      }
      for(let i=-3;i<=3;i++) box(lime,i*3,-6+(i%2?2:0),20,3.1,3,1);
      break;
    case 'Meteor':
      shell(ink,0,-5,6,17,27,18,.85);
      shell(orange,0,3,6,16,13,19,1.2);
      box(black,0,-4,25,25,6,2);
      box(yellow,0,-4,26,20,2,2);
      plate(steel,0,-12,22,[[-10,4],[10,4],[6,-6],[-6,-6]],4);
      for(const s of sides) rod(iron,[s*12,-7,6],[s*18,-7,6],7);
      break;
    case 'Riptide':
      helmet(bone,cyan);
      for(let i=-2;i<=2;i++) {
        const x=i*5;
        const h=mounted?7:17;
        cable(i%2?0x338ada:cyan,[[x,9,9],[x,h,-7],[x,h,-25],[x*1.45,8,-48],[x*1.75,-8,-64+Math.abs(i)*8]],7,0,5);
      }
      break;
    case 'Nova': {
      shell(pink,0,0,0,16,29,16,.71);
      box(ink,0,1,13,29,11,6);
      star(yellow,0,2,18,14);
      const h=mounted?2:13;
      for(const s of sides) {
        rod(ink,[s*9,5,0],[s*31,h,0],5);
        disk(0x8f134e,s*30,h,1,15,20,16);
        disk(pink,s*30,h,12,15,4,16);
        disk(ink,s*30,h,15,12,3,16);
        for(let i=0;i<7;i++) box(pink,s*30,h,17,1.7,23,1,i*Math.PI/7);
        disk(steel,s*30,h,18,4,2);
      }
      break;
    }
    case 'Quake':
      box(iron,0,-10,2,32,26,31);
      box(steel,0,2,3,31,6,33);
      box(black,0,-8,18,23,18,4);
      box(red,0,-8,21,6,16,2);
      box(yellow,0,-8,23,2,14,1);
      break;
    case 'Phantom':
      shell(ink,0,-1,-1,13,30,12,.63);
      plate(bone,0,0,9,[[-13,12],[0,17],[13,12],[10,-6],[0,-18],[-10,-6]],10);
      box(red,2,1,15,2,28,1,-.13);
      box(black,-6,2,15,7,2,1,-.2);
      for(const s of sides) rod(ink,[s*8,6,-6],[s*17,16,-27],5,0,4);
      break;
    case 'Rocket':
      ball(olive,0,0,0,18,18,18,12);
      for(const s of sides) {
        disk(ink,s*11,0,14,12,17);
        disk(steel,s*11,0,22,10,4);
        disk(yellow,s*11,0,25,8,4);
        disk(bone,s*11-2,3,28,2,1);
        const tip=mounted?[s*24,10,-35]:[s*17,30,0];
        rod(iron,[s*10,9,0],tip,1);
        ball(ink,...tip,2);
      }
      break;
    case 'Tempest':
      helmet(bone,cyan);
      for(let i=-4;i<=4;i++) {
        const x=i*3;
        rod(i%2?0xb9e7fa:bone,[x,9,1],[x*2,(mounted?10:32)-Math.abs(i)*9,-54+Math.abs(i)*5],8,0,4);
      }
      break;
    case 'Ember':
      helmet(ink,orange);
      for(let i=-3;i<=3;i++) box(bone,i*2.6,-8+i*i*.45,17,2,6,2,i*.13);
      for(let i=-3;i<=3;i++) {
        const x=i*4, h=Math.abs(i)*3;
        const path=mounted?[[x,3,0],[x,8-h,-12],[x*1.6,7-h,-25],[x*2,9-h,-42],[x*2.4,19-h,-60]]
          :[[x,10,7],[x,22-h,14],[x,35-h,1],[x*1.6,39-h,-19],[x*2,36-h,-38],[x*2.4,47-h,-53]];
        cable(i%2?orange:0xe53113,path,8,0,5);
      }
      break;
  }
  if(mounted) cowboyHat(name,tools(p,160),accent);
}

function torso(name,p,team) {
  const {box,rod,plate,shell,cable,disk,star}=tools(p);
  const [c,a,,,w]=suits[name];
  const heavy=w>26, slim=w<19;
  const depth=heavy?24:slim?12:16;
  rod(ink,[0,92,0],[0,145,0],slim?7:11,slim?6:9);
  for(let i=0;i<4;i++) shell(i%2?iron:steel,0,99+i*4,0,slim?8:12,3,9);
  shell(c,0,124,0,w,heavy?43:29,depth,.68);
  shell(ink,0,139,0,slim?10:14,5,11,.85);
  for (const s of sides) {
    box(iron,s*w*.48,127,-depth*.82,3,16,3,-s*.19);
    box(a,s*w*.48,130,-depth*.9,4,5,2,-s*.19);
  }
  const band=tools(team);
  band.shell(bone,0,120,0,w*.916,5,depth*.95,.96);
  function number(digits,z) {
    for(let j=0;j<2;j++) {
      const x=(j-.5)*10;
      const pattern=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgcde','abc','abcdefg','abfgcd'][digits[j]];
      for(const [k,dx,dy] of [['a',0,6],['b',4,3],['c',4,-3],['d',0,-6],['e',-4,-3],['f',-4,3],['g',0,0]])
        if(pattern.includes(k)) box(c===bone?red:bone,x+dx,126+dy,z,dx?2:9,dx?7:2,1,0,.13);
    }
  }
  switch(name) {
    case 'Whiplash':
    case 'Comet':
      number(name==='Whiplash'?'07':'21',15);
      shell(red,0,140,0,17,7,15);
      if(name==='Comet') {
        for(const s of sides) {
          plate(red,s*6,140,-10,[[0,2],[22,7],[43,22],[82,13],[53,9],[31,-4],[13,-5],[0,-3]],3,1.15,s*.21);
        }

      }
      break;
    case 'Tornado':
    case 'Meteor':
    case 'Quake':
    case 'Turbo':
      if(name==='Quake') {
        box(c,0,130,0,65,41,44);
        box(iron,0,137,23,59,3,2);
        for(let i=0;i<3;i++) box(red,-19+i*8,117,23,5,11,1,-.51);
      }
      if(name==='Turbo') {
        for(const s of sides) {
          rod(iron,[s*18,112,-14],[s*24,172,-26],8,7);
          rod(steel,[s*22,150,-22],[s*24,172,-26],8);
          rod(ink,[s*24,172,-26],[s*24,173,-26],6);
        }
        shell(yellow,0,98,0,25,7,20);
        box(yellow,9,86,18,6,29,4,.4);
      }
      if(name==='Meteor') shell(orange,0,142,-8,33,19,26,.86);
      number(({Quake:'08',Tornado:'33',Meteor:'05',Turbo:'88'})[name],24);
      for(const s of sides) {
        box(ink,s*19,125,20,4,25,4,-s*.3);
        for(let i=0;i<3;i++) box(steel,s*19,128-i*4,22,5,1,2);
      }
      break;
    case 'Cyclone':
      disk(bone,0,128,11,6,2);
      for(const s of sides) {
        disk(ink,s*2.5,128,12,1.8,2);
        box(bone,0,119,12,17,2,1,s*.4);
      }
      box(ink,-17,102,8,9,18,8,.22);
      rod(iron,[-17,110,8],[-27,137,8],.8);
      break;
    case 'Blitz':
    case 'Ember':
      for(const s of sides) {
        box(ink,s*w*.7,124,3,w*.74,35,21,-s*.18);
        box(iron,s*w*.58,131,15,8,24,4,-s*.54);
        for(let i=0;i<4;i++) disk(steel,s*w*.68,122-i*4,15,1,2,6);
      }
      if(name==='Blitz') for(let i=0;i<3;i++) box(yellow,0,118+i*6,11,12,3,4);
      else {
        star(yellow,0,128,16,7);
        for(const s of sides) plate(ink,s*16,121,-13,[[-12,21],[13,21],[24,-37],[-8,-26]],6,0,s*.21);
      }
      break;
    case 'Vortex':
    case 'Phantom':
    case 'Tempest': {
      const ghost=name==='Phantom', wind=name==='Tempest';
      const length=ghost?49:wind?78:65;
      shell(c,0,135,0,23,18,19,1.34);
      for(let i=-3;i<=3;i++) {
        const offset=i*8;
        const bottom=-length+Math.abs(i)*5+(i%2?6:0);
        plate(i%2?c:ghost?iron:wind?0x366e99:0x60238a,offset,138,-16,
          [[-6,6],[6,6],[10,bottom+10],[6,bottom],[1,bottom+10],[-9,bottom-6]],3,0,i*.116);
      }
      for(const s of sides) {
        plate(c,s*15,135,13,[[-10,7],[11,7],[13,-length*.68],[4,-length*.58],[-9,-length*.72]],5,0,s*.32);
        box(ghost?steel:a,s*13,125,18,2,32,2,s*.34);
      }
      if(ghost) {
        plate(c,0,131,17,[[-22,5],[22,5],[32,-38],[17,-26],[9,-35],[0,-23],[-8,-36],[-19,-29],[-28,-47]],4);
        for(let i=0;i<3;i++) box(bone,0,129-i*7,21,17-i*3,2.5,1,-.35);
      }
      else if(wind) {
        shell(c,0,146,0,21,17,19,.87);
        shell(cyan,0,154,0,22,3,20);
        for(const s of sides) {
          plate(bone,s*24,104,17,[[-8,-8],[8,-11],[10,-16],[-8,-13]],2,0,s*.32);
          box(cyan,s*29,84,17,4,24,2,s*.32);
        }
        for(let i=0;i<3;i++) box(bone,-18,117+i*5,18,12,2,2,-.34);
        box(bone,-18,122,19,2,20,2,-.34);
      } else {
        disk(pink,0,131,21,6,3,6);
        disk(ink,0,131,23,3,2,6);
        const swirl = Array.from({length:22},(_,i)=>[24+Math.cos(i*.44)*i*.45,108+Math.sin(i*.44)*i*.45,17]);
        cable(0xf4acff,swirl,1.6,1,4);
        plate(violet,24,99,13,[[-11,14],[11,14],[17,-14],[6,-9],[-7,-19]],4);
      }
      break;
    }
    case 'Zapper':
    case 'Nova':
      shell(ink,0,116,0,12,14,10,.7);
      for(const s of sides) box(name==='Nova'?bone:cyan,s*14,129,1,9,23,25,-s*.19);
      star(a,0,128,14,8);
      break;
    case 'Riptide':
      shell(bone,0,127,0,17,24,13,.74);
      for(let i=0;i<3;i++) box(i===1?blue:cyan,-6+i*6,126,12,4,18,1,.55);
      break;
    case 'Rocket':
      box(olive,0,118,0,41,34,30);
      box(bone,0,125,16,21,8,2);
      for(let i=-2;i<=2;i++) box(red,i*3.6,125,18,2,5,1,.25);
      shell(bone,0,138,0,25,11,21,.85);
      box(red,0,132,0,25,6,34);
      for(const s of sides) {
        rod(steel,[s*19,99,-17],[s*26,151,-28],10);
        rod(red,[s*26,151,-28],[s*29,169,-32],10,0);
        rod(ink,[s*19,99,-17],[s*18,93,-16],6,9);
        box(0x555334,s*10,113,15,15,12,6);
      }
      cable(red,[[-10,132,0],[-26,131,-17],[-48,130,-36],[-57,139,-54]],5,1);
      break;
  }
}

function arm(name,p,team,s,i,bind) {
  const {rod,ball,box,shell,star}=tools(p);
  const [c,a,,,,r]=suits[name];
  const heavy=r>13, puff=name==='Nova'||name==='Zapper';
  const x=s*(heavy?45:32), elbow=s*(heavy?56:39);
  const cloth=name==='Nova'?bone:name==='Zapper'?cyan:name==='Ember'?ink:c;
  rod(iron,[s*22,127,0],[x,126,0],6);
  rod(ink,[x,127,0],[elbow,98,1],r*.65,r*.48);
  ball(iron,x,127,0,r*.94);
  if(r<8) {
    rod(steel,[x,129,0],[x+s*r,129,0],r*.82);
    rod(ink,[x+s*r,129,0],[x+s*(r+1),129,0],r*.55);
  }
  if(name==='Ember') {
    box(ink,x,122,0,23,31,28,-s*.15);
    box(bone,x,122,15,3,12,1);
    for(let i=0;i<3;i++) box(bone,x+s*6,117+i*5,15,6,2,1);
    for(let i=0;i<3;i++) rod(steel,[x+s*i*3,136,0],[x+s*i*5,145-i*2,0],3,0,4);
  } else if(name==='Tornado') {
    rod(ink,[s*29,130,0],[s*54,124,0],20,20,12);
    rod(iron,[s*51,125,0],[s*55,124,0],16);
    for(let i=0;i<8;i++) {
      const y=Math.sin(i*.78),z=Math.cos(i*.78);
      rod(steel,[x,127+18*y,18*z],[x,127+27*y,27*z],4,0,5);
    }
  } else if(heavy) {
    if(name==='Quake') {
      shell(c,x,125,0,24,34,25,.85,-s*.24);
      for(let j=0;j<3;j++) box(iron,x+s*20,125-j*4,3,3,2,17,-s*.24);
    } else box(c,x,125,0,30,34,40,-s*.21);
    box(iron,x,117,20,17,6,2,-s*.21);
    box(ink,x,122,20,16,2,2,-s*.21);
    box(steel,x,128,20,10,2,2,-s*.21);
    for(const d of sides) box(ink,x+s*15,120+d*5,0,3,3,15,-s*.21);
    for(const d of sides) box(steel,x+d*9,135,21,3,3,2);
  } else if(puff) {
    shell(cloth,x,119,0,15,30,16,1.19,-s*.21);
    star(name==='Nova'?pink:yellow,x,123,16,7);
  } else if(name!=='Phantom'&&name!=='Riptide') {
    shell(cloth,x,123,0,r+3,22,r+4,.94,-s*.25);
    box(a,x,119,r+3,12,3,2,-s*.25);
    if(name==='Blitz') for(let i=0;i<3;i++)
      rod(steel,[x+s*i*3,132,0],[x+s*i*5,141-i*2,0],3,0,4);
  }
  tools(team).rod(bone,[x+s*3,115,0],[x+s*4,109,0],puff?17:r+1);
  ball(iron,elbow,98,1,r*.85);
  bind(7+i);
  const wrist=s*(heavy?40:32);
  rod(ink,[elbow,98,1],[wrist,110,31],r*.64,r*.56);
  rod(heavy?c:puff?cloth:r<8?iron:c,[elbow,99,4],[wrist,108,25],puff?16:r,heavy?17:r*.83,heavy?6:8);
  if(name==='Turbo'&&s===1) {
    rod(steel,[elbow,99,4],[wrist,108,25],18,17,12);
    const piston = t => [elbow+(wrist-elbow)*t,99+9*t,4+21*t];
    for(const t of [.12,.44,.76]) rod(iron,piston(t),piston(t+.09),18.5,18.5,12);
  } else if(heavy) {
    for(let j=0;j<3;j++) box(name==='Meteor'?yellow:iron,s*(56-j*4),102+j*3,13+j*6,14,6,4,.6*s);
    rod(iron,[wrist,108,23],[wrist,109,27],17);
  }
  rod(black,[wrist,107,24],[s*31,110,30],r*.84+1);
  const f=name==='Quake'?17:heavy?13:r<8?6:8;
  box(ink,s*30,110,32,f*1.9,f*1.9,f*1.7);
  for(let i=0;i<4;i++) box(name==='Tornado'?yellow:iron,s*30,110+(i-1.5)*f*.43,32+f*.9,f*1.45,f*.34,3);
  box(iron,s*(30-f*.91),112,35,f*.51,f*.92,f);
}

function leg(name,p,team,s,i,bind,{mounted,skis}) {
  const {box,rod,shell,ball,star}=tools(p);
  const [,a,pants,boot,,,thigh,shin]=suits[name];
  const x=s*14.6, baggy=thigh>12;
  rod(ink,[x,83,0],[x,45,1],thigh*.8,thigh*.71);
  shell(pants,x,baggy?65:71,0,thigh,baggy?33:19,thigh,baggy?1.04:.84);
  if(baggy) {
    box(ink,x+s*thigh,62,2,2,20,4);
    box(a,x+s*thigh,57,6,3,9,2);
    box(name==='Riptide'?cyan:iron,x,65,thigh,thigh*1.36,4,2,-s*.22);
    if(name==='Cyclone'||name==='Rocket') {
      box(pants,x+s*11,64,4,10,18,19);
      box(iron,x+s*11,68,14,10,3,1);
      box(bone,x+s*11,65,14,2,3,1);
    }
    if(name==='Ember') for(let j=0;j<3;j++) rod(orange,[x+j*6-6,50,13],[x+j*7-9,65+j*3,14],4,0,4);
  }
  if(name==='Blitz'&&s<0) {
    for(let u=-1;u<=1;u++) for(let v=-1;v<=1;v++) box((u+v)%2?ink:bone,x+u*5,65+v*5,8,5,5,2);
  }
  bind(3+i*2);
  rod(iron,[x,46,1],[x,18,0],Math.min(shin*.73,8),5);
  ball(ink,x,45,1,Math.min(shin,10));
  if(mounted) {
    bootShaft(tools(p),x,s,a);
    bind(4+i*2);
    cowboyBoot(tools(p),x,s);
    bind(9+i);
    return;
  }
  const flare=name==='Nova';
  if(shin>8) {
    rod(steel,[x,45,1],[x+s*10,45,1],5);
    rod(ink,[x+s*10,45,1],[x+s*11,45,1],3);
    shell(flare?pink:baggy?pants:boot,x,32,0,flare?8:shin,26,shin*.94,flare?2.12:.86);
    if(flare) star(bone,x,29,13,7);
    else box(a,x,39,shin,shin,3,2);
  } else {
    rod(steel,[x,37,1],[x,24,0],4);
    rod(ink,[x,32,0],[x,29,0],5);
  }
  bind(4+i*2);
  box(ink,x,13,5,21,5,37);
  box(boot,x,18,1,20,12,27);
  shell(boot,x,21,-2,11,11,12,1.06);
  box(bone,x,16,16,19.4,6,15,0,.19);
  if(skis) powderSki(tools(p),x,s,a,boot);
  else box(ink,x,10,5,8,4,33);
  box(bone,x+s*10,17,1,2,3,21,0,-.22);
  box(a,x+s*10,20,0,2,3,13,0,.27);
  for(let n=0;n<3;n++) box(n===0?a:bone,x,24-n*2,9+n*3,15,1.6,3,0,.4);
  tools(team).box(bone,x,21,-12,18,5,3);
  bind(9+i);
  if(skis) return;
  const r=WHEEL_RADIUS*100;
  for(const [j,z] of WHEEL_CENTERS.entries()) {
    for(const [width,radius,col] of [[4,r,ink],[4.4,3.9,a],[4.7,2,iron]])
      rod(col,[x-width,r,z*100],[x+width,r,z*100],radius,radius,10);
    box(bone,x,r+4,z*100,9,1,2);
    bind(13+i*3+j);
  }
}

export function buildRobot(name,p,team,bind,rig={}) {
  const {shell,box,mesh}=tools(p);
  const [c,a,pants,,,,t]=suits[name];
  if(rig.legsOnly) {
    // The camera sits forward of the waist in a downhill tuck.
    shell(pants,0,85,-5,23,19,13,.9);
    shell(ink,0,93,-6,24,6,13);
    box(a,0,93,7,10,6,3);
    shell(c,0,113,-18,26,45,14,.85,0,-.58);
    bind(0);
    for(const [i,s] of sides.entries())leg(name,p,team,s,i,bind,rig);
    return;
  }
  shell(pants,0,84,0,t+12,18,t+6,.89);
  shell(ink,0,93,0,t+12,7,t+7);
  box(a,0,93,t+7,10,6,3);
  if(['Tornado','Ember','Riptide','Blitz'].includes(name)) {
    for(let i=0;i<10;i++) mesh(new THREE.TorusGeometry(3,.83,4,8),steel,6+i*2.7,93-Math.sin(i*.32)*12,t+7-i*.66,i%2?.5:0,0,i%2?1.15:0);
  }
  bind(0);
  torso(name,p,team);
  bind(1);
  robotHead(name,p,rig.mounted);
  bind(2);
  for(const [i,s] of sides.entries()) {
    arm(name,p,team,s,i,bind);
    bind(11+i);
    leg(name,p,team,s,i,bind,rig);
  }
}
