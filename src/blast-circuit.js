import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';
import { connectRail } from './grind.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const cyan = 0x26eeff, lime = 0xb6ff31, amber = 0xffaa19, pink = 0xff279c;
const unlit = color => new THREE.MeshBasicMaterial({ color:new THREE.Color(color).multiplyScalar(1.75) });

// Each ring lights one segment per second of the pickup cooldown.
function prizeHoops(scene,world,pk){
  const gates=[[-36,.72,-37],[10,.22,-42]].map(([x,y,z])=>{
    pk(world,'points',x,y,z,{amount:200});
    return {x,z,def:world.pickups.at(-1)};
  });
  const count=20;
  const hoop=new THREE.InstancedMesh(new THREE.BoxGeometry(.14,.81,.16),
    new THREE.MeshBasicMaterial(),gates.length*count);
  hoop.name='Rail bonus lights';
  const obj=new THREE.Object3D();
  const gold=new THREE.Color(0xffb221).multiplyScalar(2.4), shadow=new THREE.Color(0x403252);
  const flash=new THREE.Color(0xfffbaf).multiplyScalar(3.2);
  for(const [n,gate] of gates.entries())for(let i=0;i<count;i++) {
    const a=i*Math.PI*2/count;
    obj.rotation.x=a-Math.PI/2;
    obj.position.set(gate.x,3.23-3.05*Math.cos(a),gate.z-3.05*Math.sin(a));
    obj.updateMatrix();
    hoop.setMatrixAt(n*count+i,obj.matrix);
    hoop.setColorAt(n*count+i,gold);
  }
  scene.add(hoop);
  world.anim.push((dt,t)=>{
    let dirty=false;
    for(const [n,gate] of gates.entries()){
      gate.item ||= world.getPickups?.().find(it=>it.def===gate.def);
      if(!gate.item)continue;
      const {active,timer}=gate.item;
      const phase=active ? count+Math.floor(t*10)%count : Math.max(0,count-Math.ceil(timer));
      if(phase===gate.last)continue;
      gate.last=phase;
      for(let i=0;i<count;i++){
        const hot=active && (phase-i+count)%count<4;
        hoop.setColorAt(n*count+i,hot?flash:i<phase?gold:shadow);
      }
      dirty=true;
    }
    if(dirty)hoop.instanceColor.needsUpdate=true;
  });
}

// The energy deck passes through the floor on return. Only the top catches feet.
function lift(scene, world, batch, x, z, bottom, top, phase, color, exitYaw) {
  const radius = 2.65, light = unlit(color);
  const group = new THREE.Group();
  group.name = 'Induction lift';
  scene.add(group);
  const ring = (r, t, y, material, parent) => {
    const g = new THREE.TorusGeometry(r,t,5,24).rotateX(Math.PI/2);
    if (parent) {
      const tube = new THREE.Mesh(g,material);
      tube.position.y = y;
      parent.add(tube);
    } else batch.add(g.translate(x,y,z),material);
  };
  const deck = new THREE.Mesh(new THREE.CircleGeometry(radius,32).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color,transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false}));
  group.add(deck);
  ring(radius-.09,.09,-.04,light,group);
  ring(radius-.4,.035,.01,light,group);
  const glyphs = new EnvironmentBatch(group);
  for (const dir of [-1,1]) for (const dz of [-.45,.3]) {
    glyphs.beam(V(0,.015,dz-.45),V(dir*.78,.015,dz+.1),.085,light);
  }
  glyphs.flush('Lift chevrons');
  ring(radius,.065,bottom+.06,light);
  const base = new THREE.CylinderGeometry(radius+.25,radius+.25,.06,24);
  batch.add(base.translate(x,bottom+.03,z),new THREE.MeshStandardMaterial({color:0x191534}));
  const column = new THREE.Mesh(new THREE.CylinderGeometry(radius-.1,radius-.1,top-bottom,24,1,true),
    new THREE.MeshBasicMaterial({color,transparent:true,opacity:.065,blending:THREE.AdditiveBlending,depthWrite:false}));
  column.position.set(x,(top+bottom)/2,z);
  scene.add(column);
  const travel = (top-bottom)/6 + .55, rest = 1.45, period = 2*(rest+travel);
  const data = {x,z,radius,bottom,top,y:bottom,period,phase,exitYaw};
  (world.lifts ||= []).push(data);
  group.position.set(x,bottom,z);
  group.rotation.y = exitYaw;
  world.anim.push((dt,t,characters)=>{
    const p = (t+phase)%period;
    const u = THREE.MathUtils.clamp(Math.min(p-rest,period-p)/travel,0,1);
    const y = bottom+(top-bottom)*u*u*(3-2*u);
    const dy = y-data.y;
    for (const ch of characters) {
      if (!ch.alive || !ch.vel || ch.remoteHuman || ch.grind || ch.vel.y>0 || Math.abs(ch.pos.y-data.y)>.12 ||
          Math.hypot(ch.pos.x-x,ch.pos.z-z)>radius+.08) continue;
      if (Math.abs(dy)<1) ch.pos.y = y;
    }
    data.y = group.position.y = y;
    deck.material.opacity = (u===1?.45:.29)+.09*Math.sin(t*5);
    column.material.opacity = .04+.046*(1-u);
  });
}

export function buildCircuit(scene,world,{addBox,addJumpPad,pk,wp}) {
  const batch = new EnvironmentBatch(scene);
  const frame = new THREE.MeshStandardMaterial({color:0x202046,metalness:.45,roughness:.45});
  const edge = new THREE.MeshStandardMaterial({color:0x7480ae,metalness:.5,roughness:.33});
  const neon = new Map([cyan,lime,amber,pink].map(c=>[c,unlit(c)]));
  const panel = (x,y,z,w,h,d,color) => addBox(scene,world,x,y,z,w,h,d,color,{tex:'arena-wall'});
  const deck = (x,y,z,w,d,color) => {
    addBox(scene,world,x,y-.34,z,w,.68,d,0x414893,{tex:'arena-floor'});
    for (const s of [-1,1]) {
      batch.box(x,y-.32,z+s*(d/2+.028),w,.17,.05,neon.get(color));
      batch.box(x+s*(w/2+.028),y-.32,z,.05,.17,d,neon.get(color));
    }
    for (const dx of [-w/2+.35,w/2-.35]) {
      batch.box(x+dx,y-.84,z,.5,.32,d,frame);
      for (const dz of [-d/2+.37,d/2-.37]) {
        const roof=z>38 ? 14 : 24.1;
        batch.beam(V(x+dx,y,z+dz),V(x+dx,roof,z+dz),.078,edge);
        batch.box(x+dx,y+.19,z+dz,.42,.38,.42,frame);
        batch.box(x+dx,y+.42,z+dz,.35,.1,.35,neon.get(color));
        batch.box(x+dx,roof-.32,z+dz,.55,.64,.55,frame);
      }
    }
  };
  // Bulkheads divide the six combat rooms. The upper gallery has its own gates.
  for (const x of [-25,30]) panel(x,17,0,1.5,14,114,0x232954);
  panel(-51.4,17,0,51.2,14,1.5,0x403872);
  for (const z of [-28,28]) {
    panel(2.5,18,z,53.48,12,1.5,0x302763);
    panel(2.5,10,z,53.48,4,1.5,0x394379);
    panel(2.5,14.3,Math.sign(z)*43,53.48,.6,28,0x10122e);
  }

  // High flanks over the slalom, the coolant channels and the furnace exit.
  deck(-63,5.4,-22,14,8,pink);
  deck(54,6,-30,20,9,cyan);
  deck(34,0,-42,8,7,amber);
  deck(17,5,42,12,7,lime);
  // Tie the river ramps to the upper walkway. Enter each slope from its foot.
  for(const [x,z,w,d] of [[34,-48.25,8,5.5],[41.75,-53.9,23.5,5.8],
    [67.8,53.9,18.4,5.8],[73.5,32.5,7,37]]) {
    addBox(scene,world,x,-.3,z,w,.6,d,0x3c5299,{tex:'arena-floor'});
    for(const s of [-1,1]){
      const wide=w>d && x!==34;
      const dx=wide ? 0 : s*(w/2-.21), dz=wide ? s*(d/2-.21) : 0;
      batch.box(x+dx,.024,z+dz,wide?w:.14,.035,wide?.14:d,neon.get(cyan));
    }
  }
  for(const [x,z] of [[34,-53],[50,-53],[62,53],[73,53],[73,32],[73,16]]) wp(world,x,0,z);
  for(const [x,z0,z1] of [[50,-39,-51],[62,42,51]]){
    const middle=(z0+z1)/2;
    wp(world,x,-5,z0);
    wp(world,x,-2.5,middle);
    world.waypoints.at(-1).manualLinksOnly=true;
    world.manualLinks.push([x,-5,z0,x,-2.5,middle],[x,-2.5,middle,x,0,Math.sign(z1)*53]);
    for(const dx of [-2.86,2.86]) batch.beam(V(x+dx,-4.95,z0),V(x+dx,.05,z1),.065,neon.get(cyan));
  }
  pk(world,'speed',73,.25,51);
  lift(scene,world,batch,-48.5,29.3,0,5,.3,lime,Math.PI);
  lift(scene,world,batch,-53.3,-22,0,5.4,2.2,pink,Math.PI/2);
  lift(scene,world,batch,41.3,-33,-5,6,1.8,cyan,-Math.PI/2);
  lift(scene,world,batch,40.7,-42,-5,0,0,amber,Math.PI/2);
  lift(scene,world,batch,4.5,-16.7,0,14.4,0,cyan,Math.PI);

  for(const [x,z,u,v] of [[-4.52,-8.92,-.96,-.28],[5.13,-.51,.43,.9]]){
    for(const d of [0,.75])for(const s of [-1,1]){
      const tip=V(x-u*d,14.48,z-v*d);
      batch.beam(V(tip.x-u*.55+s*v*.82,tip.y,tip.z-v*.55-s*u*.82),tip,.082,neon.get(amber),6);
    }
  }

  const launch = (x,y,z,vy,vx,vz,color,end) => {
    const {pad} = addJumpPad(scene,world,x,y,z,vy,vx,vz,color);
    pad.onTrigger = ch => {
      ch.vel.x = vx;
      ch.vel.z = vz;
      if (!ch.isPlayer && !ch.remoteHuman) ch._canalLaunch = true;
    };
    wp(world,x,y,z);
    wp(world,...end);
    world.manualLinks.push([x,y,z,...end,true]);
  };
  launch(-62,0,-34,21,0,8.6,pink,[-62,5.4,-22]);
  launch(-46,0,21,21,0,10,lime,[-46,5,35]);
  launch(52,-5,-19,27,0,-7,cyan,[52,6,-30]);
  launch(4,0,42,21,9,0,lime,[17,5,42]);
  world.manualLinks.push([17,5,42,27,0,42,true],[17,5,42,16,0,28,true]);
  launch(34,-5,38,20,-7,3,lime,[25,0,42]);
  launch(4,0,-39,17.5,0,6.75,amber,[4,3.4,-32]);
  world.manualLinks.push([4,3.4,-32,-9,0,-34,true],[4,3.4,-32,13,0,-34,true]);
  for(const side of [-1,1]) {
    const x=4+side*3.36;
    batch.beam(V(x,3.45,-27.25),V(x,.05,-19.5),.067,neon.get(amber),6);
    batch.box(4+side*4.07,5.45,-28,.18,4.04,1.66,neon.get(amber));
    batch.box(4+side*4.03,3.17,-31.56,.09,.19,5.38,neon.get(amber));
    batch.box(-2.5,.018,-33.94+side*1.73,7,.036,.12,neon.get(amber));
  }
  batch.box(4,3.15,-34.375,7.97,.18,.072,neon.get(amber));
  batch.box(4,7.44,-28,8.16,.12,1.66,neon.get(amber));
  pk(world,'weapon',-65,5.65,-22,{weapon:'zooka'});
  pk(world,'shield',54,6.25,-32);
  pk(world,'weapon',16,5.2,44,{weapon:'sidewinder'});
  pk(world,'weapon',-9,.25,-41,{weapon:'hyper'});
  pk(world,'dual-blaster',-56,.25,-49);
  prizeHoops(scene,world,pk);
  pk(world,'shield',-14,.25,42);
  pk(world,'weapon',-2.5,-4.75,-19,{weapon:'whomper'});
  pk(world,'speed',-2.5,-4.75,18);
  pk(world,'shield',9,.25,-52);
  pk(world,'speed',-21,5.25,31);
  pk(world,'shield',-70,5.25,38);
  pk(world,'djump',39,.25,0);

  // Rails can be boarded from either end. The last few metres line up with the landing.
  const line = (points,start,end) => {
    const rail = connectRail(world,points,start,end);
    for (const {a,b} of rail.segments) {
      batch.beam(a.clone().setY(a.y-.21),b.clone().setY(b.y-.21),.17,frame,8);
      batch.beam(a.clone().setY(a.y-.355),b.clone().setY(b.y-.355),.055,neon.get(amber),6);
    }
    for (const [x,y,z] of [start,end]) {
      batch.box(x,y+.36,z,.37,.72,.37,frame);
      batch.box(x,y+.28,z,.45,.16,.45,neon.get(amber));
      batch.box(x,y+.08,z,.85,.16,.85,edge);
    }
  };
  line([[-60,6,39],[-28,6,39],[-24,6,38],[-21,6,35],[-19.7,6,31],
    [-19.7,6,15],[-18,6.45,12],[-14,7.4,9],[-6,9.3,5],[-1,9.95,2.8]],
    [-60,5,39],[-1,9,2.8]);
  line([[-21,6,-18],[-22,6,-22],[-26,6.2,-25],[-33,6.4,-25],[-64,6.4,-25]],
    [-21,5,-18],[-64,5.4,-25]);
  line([[-58,6.4,-20],[-53,7,-17],[-50,7,-12],[-50,7,10],[-47,6.6,18],[-44,6,34]],
    [-58,5.4,-20],[-44,5,34]);
  line([[22,4.1,6],[25,4.3,2],[29,4.6,0],[36,4.95,0],[42,5.6,3],[48,6.6,10],
    [52,7.5,18],[54,8,28]], [22,3.1,6],[54,7,28]);
  line([[64,1,0],[61,2,-6],[57,4.5,-14],[54,6.5,-22],[54,7,-29]],
    [64,0,0],[54,6,-29]);
  line([[-21,6,42],[17,6,42],[31,7.5,42],[42,8,41],[48,8,38],[54,8,32]],
    [-21,5,42],[54,7,32]);
  line([[-57,1,-37],[-47,3,-37],[-29,3,-37],[-24,2.6,-37],[-20,2.3,-38],
    [-16,2,-41],[-11,2,-42],[6,2,-42],[25,1,-42],[35,1,-42]],
    [-57,0,-37],[35,0,-42]);

  // The perpendicular lines cross above the slope of each exit.
  line([[-2.5,1,-50],[-2.5,1,-48],[-2.5,-4,-32],[-2.5,-4,32],[-2.5,1,48],[-2.5,1,50]],
    [-2.5,0,-50],[-2.5,0,50]);
  wp(world,-2.5,-5,0);
  for(const side of [-1,1]) {
    const paint=neon.get(side<0 ? amber : pink);
    for(const z of [9,19,30]) wp(world,-2.5,-5,z*side);
    wp(world,-2.5,-2.5,40*side);
    wp(world,-9,0,39*side);
    wp(world,9,0,50*side);
    for(const dir of [-1,1]) {
      const x=-2.5+dir*3.34;
      batch.box(x,-4.71,18.45*side,.11,.19,26.9,paint);
      batch.beam(V(x,-4.71,32*side),V(x,.29,48*side),.08,paint);
      for(let j=0;j<4;j++) {
        const z=side*(8.5+j*6.8);
        batch.box(x,-3,z,.23,3.94,.36,frame);
        batch.box(x-dir*.12,-3,z,.034,2.7,.134,paint);
        batch.beam(V(x,-2.4,z),V(x-dir*1.25,-1.17,z),.14,frame);
      }
    }
    for(const z of [32,48]){
      batch.box(-2.5,.04,(z+(z===32?-.125:.125))*side,7.22,.08,.24,frame);
      batch.box(-2.5,.083,(z+(z===32?-.125:.125))*side,6.84,.02,.19,paint);
    }
  }
  // Dry beds parallel to each water channel keep the lower bridge in play.
  for(const [x,z,w,d] of [[62,21,14,5],[61,-25,5,11]]) {
    addBox(scene,world,x,-4.96,z,w,.32,d,0x39709b,{tex:'arena-floor'});
    const across=w>d;
    for(const s of [-1,1]){
      const dx=across ? 0 : 2.25*s, dz=across ? 2.25*s : 0;
      batch.box(x+dx,-4.77,z+dz,across?w:.13,.045,across?.13:d,neon.get(cyan));
      wp(world,x+(across?s*w/2:0),-4.8,z+(across?0:s*d/2));
    }
    wp(world,x,-4.8,z);
  }
  for (const [x,z] of [[34,-14],[34,14],[37,-34],[38,32],[38,48],[56,48],[72,21],
    [52,19],[53,-6],[41,6],[41,-6],[34,0]]) wp(world,x,-5,z);
  batch.flush('Training facility transit');
}
