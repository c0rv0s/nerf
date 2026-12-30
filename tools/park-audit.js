import {pointHitsWorld,nearestWaypoint,waypointRoutes} from '../src/engine.js';
import {sampleGrind} from '../src/grind.js';
import {snowHeight,cablePose} from '../src/powder-slope.js';

const dt=1/60;
export function auditPark(g,report) {
  const {world:w,player:p}=g;
  const mall=g.mapDef.id==='afterhours';
  const pos=p.pos.clone(),dir=pos.clone(),q=pos.clone();
  const fail=(msg,at=p.pos)=>report.errors.push(msg+' at '+at.toArray().map(n=>+n.toFixed(2)));
  const clock=time=>{w._t=time;w.update(0,[]);};
  function spawn(x,y,z) {
    p.spawn(pos.set(x,y+.04,z));
    p.keys.KeyW=p.keys.Space=p.keys.ShiftLeft=false;
  }
  const frame=()=>{w.update(dt,[p]);p.update(dt,()=>{});};
  const tick=n=>{for(let j=0;j<n;j++)frame();};
  const hops=(a,b)=>waypointRoutes(w,nearestWaypoint(w,q.set(...a))).hops[nearestWaypoint(w,q.set(...b))];
  const blocked=v=>[.45,.92,1.35].some(h=>pointHitsWorld(q.copy(v).setY(v.y+h),.4,w));
  for(const item of w.pickups) {
    if(item.weapon==='blaster'||item.kind==='dual-blaster')fail('Secret Shot on the ground',item.pos);
  }
  for(const id of w.availableWeapons) {
    if(id!=='blaster'&&!w.pickups.some(d=>d.kind==='weapon'&&d.weapon===id))fail('missing '+id);
  }
  clock(0);
  g.pulse.kill(p,g.characters[1]);
  g.pulse.kill(p,g.characters[2]);
  g.pulse.update();
  if(w.crowdEnergy.value<.9)fail('missing streak reaction');
  clock(4);
  g.pulse.update();
  if(w.crowdEnergy.value>.01)fail('streak reaction persisted');
  clock(0);
  for(const {pos} of w.pickups)if(blocked(pos))fail('item in wall',pos);
  for(const {pos} of w.waypoints)if(pointHitsWorld(q.copy(pos).setY(pos.y+1.16),.37,w))fail('blocked route',pos);
  for(const start of w.spawns.ffa) {
    spawn(...start.toArray());
    if(!p.weapons.blaster||p.weapon!=='blaster'||p.ammo.blaster!==Infinity||p.dualBlaster)
      fail('invalid Secret Shot loadout',start);
    tick(33);
    if(!p.grounded||p.pos.distanceTo(start)>.43)fail('unstable spawn '+start.toArray());
  }
  for(const [i,rail] of w.grindRails.entries()) {
    for(let d=0;d<rail.length;d+=.27) {
      sampleGrind(rail,d,pos,dir);
      if(blocked(pos)) { fail('blocked rail '+i,pos);break; }
    }
    for(const sign of [-1,1]){
      sampleGrind(rail,sign>0?.15:rail.length-.15,pos,dir);
      spawn(...pos.toArray());
      p.vel.copy(dir).multiplyScalar(sign*2.5).setY(-1.2);
      frame();
      if(p.grind?.rail!==rail||p.grind.sign!==sign) {
        fail('boarding '+i+'/'+sign); continue;
      }
      let distance=0;
      for(let f=0;f<480&&p.grind;f++){
        distance+=p.grind.speed*dt;
        frame();
      }
      if(p.grind||distance<rail.length-1.1)fail('short grind '+i+'/'+sign);
      else report.rides++;
    }
  }
  for(const [i,pad] of w.jumpPads.entries()) {
    spawn(pad.x,pad.y,pad.z);
    let peak=pad.y;
    for(let f=0;f<255;f++) {
      frame();
      peak=Math.max(peak,p.pos.y);
      if(f>12&&(p.grounded||p.grind))break;
    }
    report.pads.push([i,...p.pos.toArray().map(n=>+n.toFixed(1))]);
    if(peak<pad.y+5||!(p.grounded||p.grind)||mall&&p.pos.y<6.87)fail('pad '+i);
  }
  for(const s of [-1,1]) {
    clock(0);
    if(mall){
      spawn(21*s,0,34.5);
      p.yaw=-s*Math.PI/2;
    } else {
      spawn(45.33*s,snowHeight(45.33*s,20.9),20.9);
      p.yaw=Math.PI;
    }
    tick(5);
    p.keys.KeyW=p.wantJump=true;
    for(let i=0;i<71&&!p.grind;i++)frame();
    if(!p.grind)fail('ground approach to rail');
    else {
      p.wantJump=true;
      frame();
      if(p.grind||p.vel.y<6.9)fail('leaving rail');
    }
  }
  if(mall) {
    for(const s of [-1,1]) {
      for(const upper of [false,true]) {
        const rise=s*(upper?1:-1),x=s*(upper?20.97:12);
        const y=upper?7:0,z=s*(upper?4:2);
        for(const k of [-1,1]) {
          clock(0);
          spawn(x,y+(k>0?0:7),z+rise*(k>0?-2:24));
          p.keys.KeyW=true;
          p.yaw=k*rise>0?Math.PI:0;
          for(let f=0;f<225&&(p.pos.z-z)*rise*k<(k>0?23:1);f++)frame();
          if(Math.abs(p.pos.y-(y+(k>0?7:0)))>.18)fail('escalator '+x+'/'+k);
          else report.climbs++;
        }
      }
      for(const k of [-1,1]) {
        const x=31*s;
        spawn(x+7*k,0,36);
        p.keys.KeyW=true;p.yaw=-k*Math.PI/2;
        for(let j=0;j<85&&(p.pos.x-x)*k<14.8;j++)frame();
        if((p.pos.x-x)*k<14.7||p.pos.y<2.56||p.vel.y<1)fail('skate ramp');
        else report.climbs++;
        spawn(x+12.85*k,0,28.38);
        p.keys.KeyW=true;p.yaw=Math.PI;
        tick(30);
        if(p.pos.z>30)fail('skate ramp side');
      }
      clock(s>0?10:0);
      spawn(15.36*s,0,17.36*s);
      tick(600);
      if(Math.abs(p.pos.y-14)>.1)fail('lift top');
      p.keys.KeyW=true;p.yaw=s>0?Math.PI:0;
      tick(39);
      if(p.pos.z*s<21||p.pos.y<13.9)fail('lift exit');
      else report.lifts++;
      const target=w.scoreTargets.find(t=>t.pos.z*s>0);
      const hit=dx=>pointHitsWorld(q.set(dx,2,s*27),.25,w);
      const shortcut=()=>hops([0,0,24*s],[0,0,32*s]);
      if(!hit(0)||hit(16*s)||shortcut()===1)fail('shutter defaults');
      spawn(target.pos.x,0,20*s);
      const origin=p.pos.clone().setY(1.72);
      g.projectiles.fire(p,origin,q.subVectors(target.pos,origin).normalize(),'blaster');
      const previous=p.score;
      for(let i=0;i<61;i++){frame();g.projectiles.update(dt,[p]);}
      if(hit(0)||!hit(16*s)||shortcut()!==1||target.active||p.score!==previous+target.points)fail('shutter target');
      spawn(0,0,27*s);
      target.setCooldown(.01);
      tick(52);
      if(hit(0)||Math.abs(p.pos.z-27*s)>.05)fail('unsafe shutter');
      spawn(0,0,21*s);
      tick(52);
      if(!hit(0)||hit(16*s)||shortcut()===1)fail('shutter reset');
    }
    const screen=g.scene.getObjectByName('Breakaway screen');
    for(const s of [-1,1]) {
      spawn(45-3*s,0,0);
      p.keys.KeyW=true;p.yaw=-s*Math.PI/2;
      tick(31);
      if((p.pos.x-45)*s<1||Math.abs(screen.geometry.attributes.position.getZ(59))<1)fail('cinema break');
      spawn(36,0,0);tick(150);
      if(Math.abs(screen.geometry.attributes.position.getZ(59))>.01)fail('cinema restore');
    }
    return;
  }
  for(const k of [-1,1]) {
    clock(0);
    spawn(k>0?30.92:54.92,k>0?13:23,12);
    p.yaw=-k*Math.PI/2;p.keys.KeyW=true;
    for(let j=0;j<170&&(p.pos.x-42)*k<11.06;j++)frame();
    if(k<0)tick(16);
    if((p.pos.x-42)*k<11||Math.abs(p.pos.y-(k>0?23:13))>.23)fail('glacier ramp');
    else report.climbs++;
    spawn(-40.3,k>0?13:20,k>0?10.9:-12.4);
    p.yaw=k>0?0:Math.PI;p.keys.KeyW=true;
    for(let j=0;j<160&&-(p.pos.z+1)*k<10.82;j++)frame();
    if(k<0)tick(10);
    if(-(p.pos.z+1)*k<10.5||Math.abs(p.pos.y-(k>0?20:13))>.23)fail('lodge stairs');
    else report.climbs++;
  }
  for(const s of [-1,1])for(const k of [-1,1]) {
    const when=36+(k<0?18:0)+1.65-(s>0?5:0);
    const at=cablePose(when,s,0);
    clock(when);
    spawn(at.x,at.y,at.z);
    tick(970);
    const end=cablePose(w._t,s,0);
    if(!p.grounded||p.pos.distanceTo(q.set(end.x,end.y,end.z))>.25)fail('lift route '+s+'/'+k);
    else report.lifts++;
    p.wantJump=true;frame();
    if(p.vel.y<7||p.grounded)fail('lift jump');
  }
  clock(0);
  spawn(0,26,-55);
  p.yaw=Math.PI;p.keys.KeyW=true;
  let max=0, spray=false;
  for(let i=0;i<460&&p.pos.z<52;i++){
    frame();max=Math.max(max,p.vel.z);
    if(p.vel.z>20 && w.skiSpray?.visible && w.skiSpray.geometry.drawRange.count>0)spray=true;
  }
  report.speed=+max.toFixed(1);
  if(max<21||p.pos.z<51.5)fail('downhill momentum');
  if(!spray)fail('missing ski spray');
  p.wantJump=true;frame();frame();
  if(w.skiSpray?.visible)fail('ski spray in midair');
  for(const s of [-1,1]) {
    spawn(0,snowHeight(0,-29),-29);
    p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
    let air=0;
    for(let j=0;j<96;j++){frame();air=Math.max(air,p.vel.y);}
    if(air<8)fail('missed halfpipe air');
    const base=s<0?0:44;
    clock(base+15);
    spawn(23*s,snowHeight(23*s,-26),-26);
    tick(110);
    if(p.vel.z<10&&p.pos.z< -24)fail('no powder impulse');
    clock(base+22);
    const bankRoute=()=>hops([14*s,13,0],[s<0?-32:33,s<0?20:23,0]);
    const lowRoute=()=>hops([24*s,13,0],[35*s,13,0]);
    if(bankRoute()!==1||lowRoute()===1)fail('buried path');
    spawn(9*s,snowHeight(9*s,0),0);
    p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
    for(let i=0;i<225&&p.pos.x*s<31.55;i++)frame();
    if(p.pos.x*s<31.5||p.pos.y<(s<0?19.85:22.85))fail('bank summit');
    const bot=g.characters[1];
    bot.spawn(q.set(s*11.5,13.07,0));
    const climb=[nearestWaypoint(w,q.set(s*14,13,0)),nearestWaypoint(w,q.set(s<0?-32:33,s<0?20:23,0))];
    bot.path=climb;
    bot.pathIdx=0;
    bot.thinkTimer=10;
    for(let i=0;i<220&&bot.pos.x*s<30.65;i++){
      w.update(dt,[bot]);
      bot.update(dt,[bot],()=>{});
    }
    if(bot.pos.x*s<30.6||bot.pos.y<(s<0?19.85:22.85))fail('bot bank summit',bot.pos);
    bot.spawn(q.set(s<0?-33:34,s<0?20.05:23.05,0));
    bot.path=[...climb].reverse();
    bot.pathIdx=0;bot.thinkTimer=10;
    for(let i=0;i<220&&bot.pos.x*s>16.5;i++){
      w.update(dt,[bot]);
      bot.update(dt,[bot],()=>{});
    }
    if(bot.pos.x*s>16.5||bot.pos.y>16)fail('bot bank descent',bot.pos);
    clock(base+44);
    if(bankRoute()===1||lowRoute()!==1)fail('thawed path');
    spawn(19*s,snowHeight(19*s,0),0);
    p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
    tick(84);
    if(p.pos.x*s<33||Math.abs(p.pos.y-13)>.14)fail('passage after thaw');
  }
}
