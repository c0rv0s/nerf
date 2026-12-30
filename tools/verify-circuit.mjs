// Run against a local server. Traverse both directions with real player physics.
import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  await page.waitForFunction(()=>window.__game?.()?.player && maploading.hidden);
  const maps=['arena','olympus','orrery','oldwest','city','solar','fortress','canopy','mycelium','reef',
    'asteroids','sanctum','tidebreaker','bloom','prism','pinball','afterhours','powderkeg'];
  for (const id of (process.argv.length>2 ? process.argv.slice(2) : maps)) {
    await page.evaluate(id=>__start(id,'ffa'),id);
    await page.waitForFunction(id=>__game()?.mapDef.id===id && maploading.hidden,id);
    const report = await page.evaluate(async id=>{
      const {pointHitsWorld,hasLOS,rampSurfaceY} = await import('/src/engine.js');
      const {sampleGrind} = await import('/src/grind.js');
      const g=__game(), w=g.world, p=g.player, dt=1/60;
      g.paused=true;
      const report={errors:[],rides:0,lifts:0,pads:[],climbs:0};
      const fail=(msg,at=p.pos)=>report.errors.push(msg+' at '+at.toArray().map(n=>n.toFixed(2)));
      if (['mycelium','canopy','fortress','oldwest','arena','reef','afterhours','powderkeg'].includes(id)) {
        for (const a of w.spawns.blue) for (const b of w.spawns.red) {
          if (a.distanceTo(b)<26) fail('opposing starts in close range',a);
        }
      }
      const frame=()=>p.update(dt,()=>{});
      const spawn=(x,y,z)=>{
        p.keys.KeyW=p.keys.Space=p.keys.ShiftLeft=false;
        p.spawn(p.pos.clone().set(x,y+.04,z));
        p._vineExitT=0;
      };
      if(id==='pinball'||id==='city'||id==='olympus'){
        const start=w._t, time=g.timeLeft;
        w._t=5;
        g.timeLeft=90;
        g.pulse.kill(p,g.characters[1]);
        g.pulse.kill(p,g.characters[2]);
        g.pulse.update();
        const energy=()=>id==='city' ? w.matchLights[0].color.r-1 : w.crowdEnergy.value;
        if(energy()<.6)fail('no streak response');
        w._t+=4;
        g.pulse.update();
        if(energy()>.001)fail('streak response persisted');
        g.timeLeft=59;
        w._t=9*Math.PI/2.6;
        g.pulse.update();
        if(energy()<.2)fail('missing final minute pulse');
        g.timeLeft=time;
        w._t=start;
        if(id==='pinball')return report;
      }
      if(id==='orrery'||id==='prism'){
        p.camera.position.set(6,99,88);
        p.camera.rotation.set(.44,.77,.08,'YXZ');
        p.alive=false;
        g.respawnTimers.set(p,0);
        __step(.016);
        const eye=p.pos.clone().addScaledVector(p.up,p.eyeHeight);
        if(!p.alive || p.camera.position.distanceTo(eye)>.001 || p.camera.up.dot(p.up)<.999 ||
           (!w.escher && Math.abs(p.yaw-p.camera.rotation.y)>.00001))fail('stale respawn camera');
      }
      if(id==='prism'){
        const up=p.pos.clone().set(0,1,0);
        for(const {pos} of w.waypoints){
          p.spawn(pos);
          if(pointHitsWorld(pos.clone().addScaledVector(p.up,p.eyeHeight),.41,w))fail('blocked wall waypoint',pos);
        }
        const collected=new Set();
        g.pickups.hooks.onPickup=(ch,def)=>{collected.add(def);return true;};
        for(const {def,mesh} of g.pickups.items){
          const normal=def.up || up;
          p.spawn(def.pos.clone().addScaledVector(normal,.05));
          if(p.up.dot(normal)<.99)fail('wrong pickup surface '+def.kind,def.pos);
          for(let i=0;i<12;i++)frame();
          g.pickups.update(dt,[p]);
          if(pointHitsWorld(mesh.position,.47,w) || up.clone().applyQuaternion(mesh.quaternion).dot(normal)<.99 ||
             !collected.has(def))fail('unreachable '+(def.weapon || def.kind),def.pos);
        }
        report.collectibles=collected.size;
        return report;
      }
      if(['bloom','asteroids','solar'].includes(id)){
        const {auditSpace}=await import('/tools/space-audit.js');
        const results=auditSpace(g.scene,w,id);
        report.errors.push(...results.failures);
        report.spaceChecks=results.checks;
        if(id==='bloom')return report;
      }
      if(id==='asteroids'){
        const trails=g.scene.getObjectByName('Launch trails');
        if(trails.count!==6*w.jumpPads.length)fail('no launch trails');
        for(const pad of w.jumpPads){
          spawn(pad.x,pad.y+.09,pad.z);
          for(let i=0;i<960;i++){
            frame();
            if(i>10 && p.grounded)break;
          }
          if(!p.grounded || p.pos.y< -11 || p.pos.distanceTo(p.pos.clone().set(pad.x,pad.y,pad.z))<5)
            fail('bad landing from '+[pad.x,pad.z]);
          report.pads.push([pad.x,pad.z,...p.pos.toArray().map(n=>+n.toFixed(1))]);
        }
        w.onCometImpact(p.pos);
        w.update(.25,[p]);
        const {x,y,z,w:age}=w.oreWave.value;
        if(x!==p.pos.x || y!==p.pos.y || z!==p.pos.z || age!==.25)fail('bad impact center');
        return report;
      }
      if(id==='tidebreaker'){
        const sample=t=>{
          w._t=t;
          w.update(0,[]);
          return [w.tide.phase,w.tide.directionX,w.tide.directionZ];
        };
        w.tide.seed=974103;
        const waves=[28,110,192,274].map(sample);
        if(waves.some(([phase,x,z],i)=>phase!=='warning' || (i && waves[i-1][1]===x && waves[i-1][2]===z)))
          fail('repeated wave direction');
        w.tide.seed=0;
        sample(274);
        w.tide.seed=974103;
        if(String(sample(274))!==String(waves.at(-1)))fail('late join on wrong side');
        report.cycle=[0,28,36,44,65].map(t=>sample(t)[0]);
        return report;
      }
      if(id==='sanctum'){
        const {SANCTUM_PORTALS}=await import('/src/map-rules.js');
        const wake=w.wakeGuardians;
        let calls=0;
        w.wakeGuardians=()=>{calls++;wake();};
        for(const portal of SANCTUM_PORTALS){
          spawn(portal.x,0,portal.triggerZ);
          w.update(dt,[p]);
          if(p.pos.x!==portal.outX || p.pos.z!==portal.outZ)fail('missed corner portal');
          w.update(1.3,[]);
        }
        spawn(0,-6,0);
        for(let i=0;i<115;i++)frame();
        if(p.pos.y<0 || calls!==3)fail('crypt exit or guardian response');
        return report;
      }
      if(id==='orrery'||id==='olympus'){
        const reachable=new Set([0]);
        for(const i of reachable)for(const j of w.waypoints[i].links)reachable.add(j);
        const incoming=w.waypoints.map(()=>[]);
        w.waypoints.forEach(({links},i)=>links.forEach(j=>incoming[j].push(i)));
        const exits=new Set([0]);
        for(const i of exits)for(const j of incoming[i])exits.add(j);
        for(const [i,{pos}] of w.waypoints.entries()){
          if(!reachable.has(i))fail('disconnected waypoint',pos);
          if(!exits.has(i))fail('one-way trap',pos);
          if(pointHitsWorld(pos.clone().addScaledVector(p.up,1.2),.36,w))fail('blocked waypoint',pos);
        }
      }
      if (id==='orrery') {
        const check=await import('/tools/orrery-audit.js');
        const runs=w.orreryRoutes.flatMap((_,i)=>[true,false].map(reverse=>check.auditOrreryRoute(w,i,reverse)));
        runs.push(...check.auditOrreryBoarding(w));
        report.walks=runs.length;
        report.errors.push(...runs.filter(r=>!r.passed),...check.auditOrreryGallerySlab(g.scene).failures,
          ...check.auditOrreryStairFaces(g.scene).failures);
        const {Color}=await import('three');
        const lights=g.scene.getObjectByName('Dock countdown'), color=new Color();
        const dock=w.orrery;
        dock.update(0,0,[]);
        spawn(26,10,0);
        p.grounded=true;
        p.vel.set(0,0,0);
        const lit=()=>Array.from({length:lights.count},(_,i)=>{
          lights.getColorAt(i,color);
          return Math.max(color.r,color.g,color.b)>1;
        }).filter(Boolean).length;
        report.ticks=[lit()];
        for(const t of [5.5,9,18]){
          dock.update(dt,t,[p]);
          report.ticks.push(lit());
        }
        if(dock.pose.moving || dock.pose.eastWest || Math.abs(p.pos.x)>.01 || Math.abs(p.pos.z-26)>.01)
          fail('deck drift');
        const runner=g.characters.find(c=>!c.isPlayer);
        report.crossings=0;
        for(const t of [0,18])for(const s of [-1,1])for(const r of [14,49]){
          dock.update(0,t,[]);
          const axis=t?'z':'x';
          runner.spawn(p.pos.clone().set(0,10.05,0).setComponent(t?2:0,r*s));
          runner.grounded=true;
          let landed=false;
          for(let f=0;f<305;f++) {
            dock.update(dt,t+f*dt,[runner]);
            runner.update(dt,[runner],()=>{});
            const along=runner.pos[axis]*s;
            if(runner.grounded && runner.pos.y>9.8 && (r===14?along>43.5:along<18.5)){
              landed=true;
              break;
            }
          }
          if(!landed)fail('missed '+axis+' dock from '+r*s,runner.pos);
          else report.crossings++;
        }
        const {blockedSpawns,blockedPickups}=check.auditOrreryClearance(w);
        report.errors.push(...blockedSpawns,...blockedPickups);
        dock.update(0,0,[]);
        if(w.grindRails.length!==15 || w.skateLinks.length!==6 || dock.drive.wheels.length!==8)
          fail('missing foundry route');
        if(!w.pickups.some(item=>item.weapon==='zooka' && item.pos.z>74))fail('missing flagship pickup');
        for(const [i,node] of w.waypoints.entries()) {
          if(node.launch==null)continue;
          const start=w.waypoints[node.links.find(j=>j!==node.launch)].pos;
          runner.spawn(start.clone().setY(.04));
          runner.grounded=true;
          runner.thinkTimer=20;
          runner.path=[i,node.launch];
          runner.pathIdx=0;
          for(let j=0;j<140 && !runner.grind;j++){
            dock.update(dt,j*dt,[runner]);
            runner.update(dt,[runner],()=>{});
          }
          if(!runner.grind?.rail.loop)fail('bot missed steam launch',runner.pos);
        }
        for(const [i,pad] of w.jumpPads.entries()){
          const t=(i%2)*18;
          dock.update(0,t+11.6,[]);
          if(!pad.disabled)fail('vent open below passing bridge');
          for(const forward of [false,true]){
            dock.update(0,t+9.5,[]);
            spawn(pad.x,0,pad.z);
            p.yaw=Math.atan2(pad.x,pad.z);
            p.keys.KeyW=forward;
            for(let j=0;j<110;j++){
              dock.update(dt,t+9.5+j*dt,[p]);frame();
              if(p.grind || (j>10 && p.grounded))break;
            }
            if(!p.grind?.rail.loop && !(forward && p.pos.y>9.9 && p.grounded))fail('vent missed deck');
            report.pads.push([i,forward,p.pos.y]);
          }
        }
        for(const [i,rail] of w.grindRails.entries()){
          const pos=p.pos.clone(),dir=pos.clone();
          for(let d=0;d<rail.length;d+=.25){
            sampleGrind(rail,d,pos,dir);
            if([.46,.9,1.34].some(h=>pointHitsWorld(pos.clone().setY(pos.y+h),.447,w))){
              fail('blocked rail '+i,pos);
              break;
            }
          }
          for(const sign of [-1,1]){
            dock.update(0,0,[]);
            sampleGrind(rail,sign<0?rail.length:0,pos,dir);
            const link=w.skateLinks.find(l=>l.rail===rail);
            if(link)spawn(...w.waypoints[link.nodes[sign>0?0:1]].pos.toArray());
            else if(rail.loop)spawn(pos.x,10,pos.z);
            else {
              // Jump from the walkway next to the solid handrail.
              const along=dir.clone().multiplyScalar(dir.dot(pos));
              spawn(...pos.clone().lerp(along,.19).setY(0).toArray());
            }
            for(let j=0;j<8;j++)frame();
            p.yaw=Math.atan2(-sign*dir.x,-sign*dir.z);
            p.wantJump=true;
            for(let j=0;j<66 && !p.grind;j++)frame();
            if(p.grind?.rail!==rail || p.grind.sign!==sign){fail('missed rail '+i+' direction '+sign);continue;}
            let distance=0;
            for(let j=0;j<850 && p.grind;j++){
              dock.update(dt,dt*j,[p]);
              distance+=p.grind.speed*dt;
              if(rail.loop && distance>rail.length+.2) p.wantJump=true;
              frame();
            }
            if(p.grind || distance<rail.length-1 || (rail.loop && p.vel.y<8))fail('short ride '+i);
            else report.rides++;
            if(!rail.loop){
              for(let j=0;j<70 && !p.grounded;j++)frame();
              if(!p.grounded || p.pos.y<-.2 || p.grind) fail('bad exit '+i+' direction '+sign);
            }
          }
        }
        return report;
      }
      if (id==='olympus') {
        const {auditPalaceSurfaces}=await import('/tools/map-audit.js');
        auditPalaceSurfaces(g.scene,(ok,message)=>{if(!ok)report.errors.push(message);});
        // The overhead water must not repel a runner on a lower floor.
        const runner=g.characters.find(c=>!c.isPlayer);
        const nodeAt=([x,y,z])=>w.waypoints.findIndex(({pos})=>pos.x===x && pos.y===y && pos.z===z);
        for(const [a,b] of [
          [[-44,60.5,0],[-14,60.5,0]], [[-15,78.5,-30],[-17,74.5,-22]],
          [[-45,7,-5],[-28,0,0]], [[45,7,-5],[28,0,0]], [[0,7,36],[-5,0,20]],
        ]) {
          runner.spawn(runner.pos.clone().fromArray(a).addScaledVector(p.up,.05));
          runner.grounded=true;
          runner.thinkTimer=20;
          runner.path=[nodeAt(a),nodeAt(b)];
          runner.pathIdx=0;
          const end=w.waypoints[runner.path[1]].pos;
          let arrived=false;
          for(let j=0;j<260;j++){
            runner.update(dt,[runner],()=>{});
            if(runner._inLava(runner.pos.x,runner.pos.y,runner.pos.z))break;
            if(runner.pos.distanceTo(end)<1.65){arrived=true;break;}
          }
          if(!arrived)fail('bot stalled under aqueduct',runner.pos);
        }
        const routes=[
          [-120,0,20,-100,26,28],[120,0,20,100,26,28],[0,0,120,0,26,100],
          [-97.5,26,28,-60,60.5,38],[97.5,26,28,60,60.5,38],[0,26,97.5,36,60.5,60],
          [134,0,104,113,18,94],[109,18,92,102,34,80],[104,34,79,100,50,65],
          [103,50,65,96,72,54],[44,74.5,52,38,90.5,28],
          [0,0,-26,18,18,-8],[22,18,-8,-8,40,0],[-4,40,0,0,60.5,20],
          [-30,0,-4,-45,7,-5],[30,0,-10,45,7,-5],[0,0,20,0,7,36],
          // Each rock bounces the rider to the next until the lift catches them.
          [-30,0,-54,18,18,-8],[-18,6,-44,18,18,-8],[12,13,-30,18,18,-8],[-14,21,-12,18,18,-8],
        ];
        if(routes.length!==w.jumpPads.length)fail('untested launch pad');
        for(const [x,y,z,tx,ty,tz] of routes){
          for(const [dx,dz] of [[0,0],[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]]) {
            spawn(x+dx,y+.09,z+dz);
            p._contactPadCooldown=0;
            for(let i=0;i<495;i++){
              frame();
              if(i>10 && p.grounded)break;
            }
            if(!p.grounded || Math.hypot(p.pos.x-tx,p.pos.y-ty,p.pos.z-tz)>1)fail('landing from '+[x,y,z]);
          }
          report.pads.push([x,y,z]);
        }
        const wave=g.scene.getObjectByName('Meteor shock front');
        w.onMeteorImpact(p.pos);
        w.update(.1,[p]);
        if(!wave.visible || wave.scale.x<4) fail('missing meteor wave');
        w.update(.9,[p]);
        if(wave.visible) fail('meteor wave stuck');
        for (const sign of [-1,1]) {
          spawn(sign*22,60.5,-46);
          p.keys.Space=true;
          for(let f=0;f<300;f++) frame();
          if (p.pos.y<78.4 || Math.abs(p.pos.x)>20.3) fail('blocked vine');
          else report.climbs++;
        }
        spawn(29.8,74.5,7.4);
        p.keys.Space=true;
        for(let f=0;f<275;f++)frame();
        if(p.pos.y<90.4 || p.pos.z<8.35) fail('Aether vine blocked');
        else report.climbs++;
        for(const s of [-1,1]){
          spawn(26*s,90.5,24.7);
          p.keys.KeyW=true;p.yaw=-s*Math.PI/2;
          for(let f=0;f<55;f++)frame();
          if(Math.abs(p.pos.x)<33)fail('Crown balcony blocked');
          for(const path of [
            [[17*s,78.5,-43],[17*s,74.5,-20],[17*s,90.5,15]],
            [[54*s,60.5,-20],[54*s,74.5,20]],
            [[38*s,s<0?91.1:90.5,28],[38*s,s<0?91.1:90.5,43.5],[8*s,103.3,43.5],[8*s,103.3,32],[0,103.3,32]],
            [[44*s,60.5,0],[44*s,60.5,-19],[54*s,60.5,-19],[54*s,74.5,20],[44*s,74.5,20],[44*s,74.5,49]],
            s<0 ? [[-35,91.1,71],[0,91.1,71],[0,90.5,48]]
                : [[96,72,54],[86,72.3,54],[59,74.5,54],[47.5,74.5,54]],
          ])for(const reverse of [false,true]){
            const [start,...targets]=reverse?[...path].reverse():path;
            spawn(...start);
            p.keys.KeyW=true;
            for(const [x,y,z] of targets){
              for(let j=0;j<360 && Math.hypot(p.pos.x-x,p.pos.z-z)>.55;j++){
                p.yaw=Math.atan2(p.pos.x-x,p.pos.z-z);
                frame();
              }
              if(Math.hypot(p.pos.x-x,p.pos.y-y,p.pos.z-z)>.8){
                fail('blocked palace route to '+[x,y,z]);
                break;
              }
            }
          }
        }
        // The opening above the spring is a jetpack exit.
        for(const [x,z] of [[0,71],[2.2,71],[-2.2,71],[0,72.74],[0,69.26]]){
          spawn(x,91.2,z);
          p.jetpack={fuel:8,cooldown:0,active:false};
          p.keys.Space=true;
          for(let j=0;j<201;j++)frame();
          if(p.pos.y<125)fail('blocked dome exit at '+[x,z]);
        }
        return report;
      }
      if(id==='oldwest') {
        const stage=w.podiumAnchor;
        const camera=stage.clone().add(p.pos.clone().set(0,4.15,11.85));
        for(const x of [-4,-3,0,3,4])for(const y of [.45,1.5,2.75]) {
          const seat=stage.clone().add(p.pos.clone().set(x,y,0));
          if(pointHitsWorld(seat,.38,w)||!hasLOS(camera,seat,w))fail('obstructed horse podium',seat);
        }
        if(!w.pickups.some(d=>d.kind==='dual-blaster'))fail('missing dual Secret Shot');
        const {entry,exit,roof}=w.mine;
        const ride=(from,to,charge=false)=>{
          spawn(...from.toArray());
          p.yaw=p.horseHeading=Math.atan2(from.x-to.x,from.z-to.z);
          p.keys.KeyW=p.keys.ShiftLeft=true;
          if(charge)p.gallopStamina=2;
          const distance=from.distanceTo(to);
          for(let f=0;f<60*(distance/w.horseGallopSpeed+.52);f++){
            w.update(dt,[p]);frame();
            if(p.pos.distanceTo(to)<1.5)break;
          }
          if(p.pos.distanceTo(to)>1.51)fail('missed riding exit '+to.toArray());
          if(charge && p.gallopStamina<14)fail('stamina relay');
        };
        for(const [x,z,yaw] of w.relays){
          const end=s=>p.pos.clone().set(x+s*9*Math.sin(yaw),0,z+s*9*Math.cos(yaw));
          ride(end(-1),end(1),true);ride(end(1),end(-1),true);
        }
        ride(entry,exit);ride(exit,entry);
        const raised=(v,h)=>v.clone().setY(h);
        if(!hasLOS(raised(entry,3),raised(exit,3),w) || hasLOS(raised(entry,roof+1),raised(exit,roof+1),w))
          fail('mine sights');
        const r=w.oldWestCliffRamp;
        const top=d=>{
          const v=p.pos.clone().set(r.centerX+d*Math.cos(r.yaw),0,r.centerZ+d*Math.sin(r.yaw));
          return v.setY(rampSurfaceY(r,v.x,v.z));
        };
        ride(top(-59),top(58));ride(top(58),top(-59));
        report.relays=w.relays.length;
        return report;
      }
      const nodes=w.waypoints;
      const drops={canopy:15,arena:2,afterhours:20,powderkeg:2};
      if(drops[id]){
        const bot=g.characters[1];
        report.drops=0;
        for(const [i,n] of nodes.entries())for(const j of n.drops || []){
          const a=n.pos,b=nodes[j].pos;
          for(const ch of [p,bot]) {
            if(ch===p){
              spawn(...a.toArray());
              p.yaw=Math.atan2(a.x-b.x,a.z-b.z);p.keys.KeyW=true;
            }else{
              bot.spawn(a.clone().setY(a.y+.04));
              bot.thinkTimer=10;bot.path=[i,j];bot.pathIdx=0;
            }
            let landed=false;
            for(let f=0;f<260;f++){
              if(ch===p)frame();else bot.update(dt,[bot],()=>{});
              if(ch.grounded&&ch.pos.y<a.y-2){
                if(Math.abs(ch.pos.y-b.y)<1.3)landed=true;
                break;
              }
            }
            if(!landed)fail((ch===p?'player':'bot')+' missed drop '+a.toArray()+' to '+b.toArray(),ch.pos);
          }
          report.drops++;
        }
        if(report.drops!==drops[id])fail('missing drops');
      }
      for (const reverse of [false,true]) {
        const graph=nodes.map(()=>[]);
        nodes.forEach((n,i)=>n.links.forEach(j=>graph[reverse?j:i].push(reverse?i:j)));
        const reachable=new Set([0]);
        for(const i of reachable) for(const j of graph[i]) reachable.add(j);
        if (reachable.size!==nodes.length) report.errors.push((reverse?'no return ':'no entry ')+
          nodes.filter((n,i)=>!reachable.has(i)).map(n=>n.pos.toArray().join('/')).join(' '));
      }
      if(id==='afterhours'||id==='powderkeg'){
        const {auditPark}=await import('/tools/park-audit.js');
        auditPark(g,report);
        return report;
      }
      if(id==='reef'){
        const zone=w.waterZones[0];
        const surface=zone.surfaceY-p.eyeHeight;
        report.ascents=[];
        for(const vent of zone.vents){
          spawn(vent.x,vent.y+.4,vent.z);
          p.keys.Space=true;
          let frames=0;
          while(p.pos.y<surface && frames<220){
            frame();w.update(dt,[p]);frames++;
            if(frames===50 && vent.flow<.9)fail('inactive current');
          }
          if(p.pos.y<surface || frames*dt>(surface-vent.y)/16+.42)fail('blocked current');
          report.ascents.push(+(frames*dt).toFixed(2));
          p.keys.Space=false;p.keys.ShiftLeft=true;
          for(let i=0;i<570 && p.pos.y>vent.y+2;i++)frame();
          if(p.pos.y>vent.y+2) fail('cannot dive through vent');
          w.update(2,[]);
          if(vent.flow>.01)fail('current stuck on');
        }
        if(report.ascents.length!==4)fail('missing vents');
        return report;
      }
      const crossing=(from,to,name)=>{
        const [x,y,z]=from, [u,v,t]=to;
        const distance=Math.hypot(x-u,z-t);
        spawn(x,y,z);p.yaw=Math.atan2(x-u,z-t);p.keys.KeyW=true;
        for(let i=0;i<distance*10+30 && Math.hypot(p.pos.x-u,p.pos.z-t)>.22;i++)frame();
        if(Math.hypot(p.pos.x-u,p.pos.z-t)>.35 || Math.abs(p.pos.y-v)>.45)fail(name);
      };
      const underpass=(x,y,z,yaw,depth,length)=>{
        spawn(x,y,z);p.yaw=yaw;p.keys.ShiftLeft=true;p.keys.KeyW=true;
        for(let i=0;i<400 && Math.hypot(p.pos.x-x,p.pos.z-z)<length;i++)frame();
        if(Math.hypot(p.pos.x-x,p.pos.z-z)<length || p.pos.y>depth)fail('swim beneath bridge');
        p.keys.ShiftLeft=p.keys.KeyW=false;p.keys.Space=true;
        for(let i=0;i<110 && p.pos.y<y+1.8;i++)frame();
        if(p.pos.y<y+1.8)fail('resurface');
      };
      const recover=(x,y,z,bank)=>{
        const b=g.characters[1];
        b.spawn(p.pos.clone().set(x,y,z));
        for(let f=0;f<480;f++){
          b.update(dt,[b],()=>{});
          if(b.grounded && b.pos.y>=bank-.1 && !b._waterZone())return;
        }
        fail('no river exit from '+[x,z],b.pos);
      };
      if(id==='canopy'){
        const crown=w.grappleFoliageTargets.find(t=>t.center.x===0&&t.center.z===0);
        for(const start of w.spawns.ffa){
          p.spawn(start);
          p.grapple=true;
          p.camera.lookAt(crown.center);
          if(!p.toggleGrapple())fail('no anchor toward council tree',start);
          p.detachGrapple();
        }
        report.grappleStarts=w.spawns.ffa.length;
        const leaves=g.scene.getObjectByName('Shaken leaves');
        for(const ch of [p,g.characters[1]])for(const z of [-42.75,-43.5,-45]){
          if(ch===p)spawn(-45,0,z);
          else ch.spawn(p.pos.clone().set(-45,.04,z));
          for(let i=0;i<235;i++){
            if(ch===p)frame();else ch.update(dt,[ch],()=>{});
            if(ch.grounded && ch.pos.y>19)break;
          }
          if(ch.pos.y<19.95)fail((ch===p?'player':'bot')+' missed the shaft from '+z,ch.pos);
        }
        for(const s of [-1,1])for(const k of [-1,1]){
          const a=[46*s,0,39*k],b=[64*s,0,39*k];
          crossing(a,b,'timber bridge');crossing(b,a,'return bridge');
          spawn(37*s,30,53.6*k);
          p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
          for(let i=0;i<90;i++)frame();
          if(Math.abs(p.pos.x-52*s)>1.5 || p.pos.y<29.95)fail('lodge blocked');
          spawn(39*s,30,39*k);
          p.yaw=Math.atan2(s,k);
          p.keys.KeyW=true;
          for(let i=0;i<244;i++)frame();
          if(p.pos.y<28.7 || Math.abs(p.pos.x)>12)fail('council span blocked');
          spawn(9*s,30,9*k);
          p.yaw=Math.atan2(-s,-k);p.keys.KeyW=true;
          for(let i=0;i<235;i++)frame();
          if(p.pos.y<29.95 || Math.abs(p.pos.x)<33)fail('return span blocked');
        }
        underpass(54,-4.5,34,Math.PI,-3,10);
        for(const x of [-54,54])for(const z of [-39,-21,25,36,39,61]) recover(x,-3.9,z,0);
        spawn(37,30,-51);
        p.grapple=true;
        frame();
        p.camera.lookAt(45,38,-45);
        if(!p.toggleGrapple())fail('hook missed');
        w.update(dt,[p]);
        if(leaves.count!==12)fail('missing leaf burst');
        p.detachGrapple();
        w.update(1.8,[p]);
        if(leaves.count)fail('leaves persisted');
        return report;
      }
      if(id==='mycelium'){
        const spores=g.scene.getObjectByName('Cap spores');
        const caps=w.jumpPads.filter(a=>a.kind==='mushroom');
        for(const pad of caps){
          spawn(pad.x,pad.y+1,pad.z);
          p._contactPadCooldown=0;
          for(let i=0;i<47 && p.vel.y<10;i++)frame();
          if(p.vel.y<10)fail('bounce blocked '+[pad.x,pad.z]);
          w.update(dt,[]);
          if(!spores.visible)fail('missing spores');
          w.update(2,[]);
          if(spores.visible)fail('lingering spores');
        }
        report.bounces=caps.length;
        for(const s of [-1,1]){
          const a=s===1?[37,-4]:[-37,-5], b=s===1?[24,-34]:[-23,-34];
          for(const [from,to] of [[a,b],[b,a]]){
            const dx=to[0]-from[0],dz=to[1]-from[1],len=Math.hypot(dx,dz);
            spawn(from[0]+dx*4.2/len,14,from[1]+dz*4.2/len);
            p.yaw=Math.atan2(-dx,-dz);p.keys.KeyW=true;
            for(let i=0;i<210 && Math.hypot(p.pos.x-to[0],p.pos.z-to[1])>4.5;i++)frame();
            if(p.pos.y<13.7 || Math.hypot(p.pos.x-to[0],p.pos.z-to[1])>4.6)fail('high branch blocked');
          }
        }
        return report;
      }
      if(id==='arena'){
        for(const [a,b] of [
          [[54,-5,21],[70,-5,21]],[[61,-5,-18],[61,-5,-32]],
          [[50,-5,-38.8],[50,0,-53]],[[62,-5,42.1],[62,0,53]],
          [[34,0,-42],[34,0,-54]],[[34,0,-54],[50,0,-54]],
          [[62,0,53],[73,0,53]],[[73,0,53],[73,0,9]],
          [[5,-5,0],[5,0,24]],[[-32,-5,0],[-32,0,-24]],
        ]){
          crossing(a,b,'coolant or subway crossing');crossing(b,a,'return crossing');
        }
        underpass(62,-7.65,17,Math.PI,-7,10);
        for(const [x,z] of [[62,21],[62,14],[63,34],[51,-33],[61,-25],[71,-7]]) recover(x,-7.6,z,-5);
        spawn(4,0,-19.7);
        p.yaw=0;p.keys.KeyW=true;
        for(let f=0;f<78;f++)frame();
        if(p.pos.z>-30 || Math.abs(p.pos.y-3.4)>.08)fail('Furnace overlook ramp');
        spawn(-12,0,-34);
        p.yaw=-Math.PI/2;p.keys.KeyW=true;
        for(let f=0;f<145;f++)frame();
        if(p.pos.x<9 || Math.abs(p.pos.y)>.08)fail('Furnace bypass');
        for(const s of [-1,1]){
          spawn(-25-9*s,0,-37);
          p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
          for(let f=0;f<115;f++)frame();
          if((p.pos.x+25)*s<8)fail('range gate blocked');
          spawn(-4.45,0,-51*s);
          p.yaw=s<0?0:Math.PI;p.keys.KeyW=true;
          for(let f=0;f<680 && p.pos.z*s<50;f++)frame();
          if(p.pos.z*s<49.5 || Math.abs(p.pos.y)>.08)fail('underground crossing blocked');
          const from = s<0 ? -50 : -74;
          spawn(from,s<0?-5:0,0);
          p.yaw=-s*Math.PI/2;p.keys.KeyW=true;
          for(let f=0;f<180 && (p.pos.x-from)*s<23;f++)frame();
          if((p.pos.x-from)*s<22.6 || Math.abs(p.pos.y-(s<0?0:-5))>.15)fail('subway ramp blocked');
        }
      }
      for (const [i,{rail,nodes:ends}] of w.skateLinks.entries()) {
        const pos=p.pos.clone(), dir=pos.clone();
        for (let d=0;d<=rail.length;d+=.2) {
          sampleGrind(rail,d,pos,dir);
          if ([.46,.9,1.34].some(y=>pointHitsWorld(pos.clone().setY(pos.y+y),.447,w))) {
            fail('rail '+i+' blocked',pos); break;
          }
        }
        for (const side of [0,1]) {
          spawn(...nodes[ends[side]].pos.toArray());
          for(let f=0;f<10 && !p.grind;f++) frame();
          sampleGrind(rail,side ? rail.length : 0,pos,dir);
          p.yaw=Math.atan2(dir.x*(side?1:-1),dir.z*(side?1:-1));
          p.wantJump=rail!==w.induction;
          for(let f=0;f<60 && !p.grind;f++) frame();
          if(p.grind?.rail!==rail) { fail('missed rail '+i+' from '+side); continue; }
          for(let f=0;f<500 && p.grind;f++) frame();
          if (p.grind || p.pos.distanceTo(nodes[ends[1-side]].pos)>1.35) fail('wrong stop '+i);
          else report.rides++;
          if(rail===w.induction){
            for(let f=0;f<135;f++) frame();
            if(p.grind || !p.grounded || p.pos.distanceTo(nodes[ends[1-side]].pos)>3)fail('reboarded on arrival');
          }
        }
      }
      if(id==='city'){
        const {auditNeonTransit}=await import('/tools/neon-audit.js');
        const transit=auditNeonTransit(w);
        report.errors.push(...transit.failures);
        report.trainChecks=transit.checks;
        return report;
      }
      if(id==='fortress'){
        for(const s of [1,-1])for(const back of [true,false]){
          const path=[[88.5,0,0],[88.5,4,20],[88.5,7.6,38],[64,7.6,38]];
          if(back)path.reverse();
          const [x,y,z]=path.shift();
          spawn(s*x,y,s*z);
          p.keys.KeyW=true;
          for(const [x,y,z] of path){
            for(let i=0;i<210 && Math.hypot(p.pos.x-s*x,p.pos.z-s*z)>.42;i++){
              p.yaw=Math.atan2(p.pos.x-s*x,p.pos.z-s*z);
              frame();
            }
            if(p.pos.distanceTo(p.pos.clone().set(s*x,y,s*z))>.65){
              fail('missed mill '+[s*x,y,s*z]);break;
            }
          }
        }
        return report;
      }
      if(id==='solar'){
        let alarms=0,strikes=0,hits=0;
        w.onSolarFlareWarning=()=>alarms++;
        w.onSolarFlareStrike=()=>strikes++;
        w.onSolarFlareHit=()=>hits++;
        const inside={alive:true,pos:p.pos.clone().set(42,7.42,0),vel:p.vel.clone().setScalar(0)};
        spawn(74,7.45,8);
        const arc=g.scene.getObjectByName('Solar discharge');
        for(const cycle of [0,1]){
          w._t=cycle*70+26.9;
          for(let i=0;i<100;i++) {
            w.update(.1,[p,inside,{alive:true,pos:p.pos.clone()}]);
            const tick=w._t%70;
            if(arc.visible!==(tick>=32 && tick<36))fail('plasma out of phase');
            if(i===71)__bench(0);
          }
        }
        if(alarms!==2 || strikes!==2 || hits!==2 || inside.vel.y || p.vel.y<3.75)fail('flare exposure');
        report.strikes=strikes;
        return report;
      }
      for (const l of w.lifts) {
        w._t = l.period-l.phase;
        w.update(0,[]);
        spawn(l.x,l.bottom,l.z);
        for(let f=0;f<400 && p.pos.y<l.top-.04;f++) {
          w.update(dt,[p]);
          frame();
        }
        if(Math.abs(p.pos.y-l.top)>.05 || !p.grounded) fail('lift missed landing '+l.x);
        p.yaw=l.exitYaw;
        p.keys.KeyW=true;
        for(let f=0;f<29;f++){ w.update(dt,[p]); frame(); }
        p.keys.KeyW=false;
        if(Math.hypot(p.pos.x-l.x,p.pos.z-l.z)<l.radius+.5 || p.pos.y<l.top-.12)
          fail('lift exit blocked '+l.x);
        else report.lifts++;
      }
      const heights=[7,5,6,9,14.4,5.4,5,6,6,0,3.4];
      for (const [i,pad] of w.jumpPads.entries()) {
        spawn(pad.x,pad.y,pad.z);
        let peak=pad.y;
        for(let f=0;f<220;f++) {
          frame();
          peak=Math.max(peak,p.pos.y);
          if(f>10 && (p.grounded || p.grind)) break;
        }
        if (peak-pad.y<2) fail('pad did not launch '+pad.x+','+pad.z);
        if (Math.abs(p.pos.y-heights[i])>.15 || (!p.grounded && !p.grind)) fail('pad missed '+i);
        report.pads.push([pad.x,pad.z,...p.pos.toArray().map(n=>+n.toFixed(1)),!!p.grind]);
      }
      const targets=w.scoreTargets.filter(t=>t.points===100);
      const score=p.score;
      for(const target of targets){
        g.projectiles.fire(p,target.pos.clone().setZ(-51),target.normal.clone().negate(),'blaster');
        for(let f=0;f<45;f++) {g.projectiles.update(dt,[]);w.update(dt,[]);}
        if(target.active || target.mesh.visible) fail('target still live',target.pos);
        target.setCooldown(.25);
        w.update(.26,[]);
        if(!target.active || !target.mesh.visible) fail('target did not return',target.pos);
      }
      report.points=p.score-score;
      const rings=g.scene.getObjectByName('Rail bonus lights');
      const prizes=g.pickups.items.filter(it=>it.def.kind==='points' && !it.temporary);
      const initial=p.score;
      for(const it of prizes){
        it.active=true;
        const {x,z}=it.def.pos;
        spawn(x,x<0?3:1.8,z);
        g.pickups.update(dt,[p]);
        if(it.active || it.timer!==20)fail('missed rail bonus');
      }
      w.update(dt,[p]);
      if(prizes.length!==2 || p.score-initial!==400 || rings.instanceColor.array.some(v=>v>1))
        fail('bonus lights or points');
      g.pickups.update(20,[]);
      w.update(dt,[p]);
      if(prizes.some(it=>!it.active) || rings.instanceColor.array[0]<1)fail('bonuses failed to recharge');
      g.projectiles.fire(p,p.pos.clone().set(-43,3,-51),p.pos.clone().set(0,0,-1),'blaster');
      for(let f=0;f<10;f++)g.projectiles.update(dt,[]);
      const rack=g.scene.getObjectByName('Spent darts');
      if(!rack.count) fail('missing dart');
      const bonus=g.pickups.items.find(it=>it.def.kind==='gold');
      bonus.active=false;
      bonus.timer=1;
      g.timeLeft=45;
      g.pulse.kill(p,g.characters[1]);
      g.pulse.kill(p,g.characters[2]);
      g.pulse.update();
      const beacon=g.scene.getObjectByName('Pickup recharge');
      if(!beacon.count || w.matchLights[0].color.r<1.5) fail('missing match reaction');
      bonus.active=true;
      g.pulse.update();
      w._t+=17;
      g.pulse.update();
      if(rack.instanceMatrix.array[0] || beacon.count || w.matchLights[0].color.r>1.32) fail('reaction persisted');
      return report;
    },id);
    console.log(id,JSON.stringify(report));
    errors.push(...report.errors);
    if (id==='arena') assert.deepEqual([report.rides,report.lifts,report.pads.length,report.points],[16,5,11,300]);
    if (id==='olympus') assert.equal(report.climbs,3);
    if (id==='afterhours') assert.deepEqual([report.rides,report.lifts,report.pads.length,report.climbs],[64,2,5,12]);
    if (id==='powderkeg') assert.deepEqual([report.rides,report.lifts,report.pads.length,report.climbs],[20,4,4,4]);
    if (id==='asteroids') assert.equal(report.pads.length,13);
    if (id==='tidebreaker') assert.deepEqual(report.cycle,['calm','warning','surge','draining','calm']);
    if (id==='orrery') {
      assert.deepEqual(report.ticks,[24,4,0,24]);
      assert.equal(report.crossings,8);
      assert.equal(report.pads.length,8);
      assert.equal(report.rides,30);
    }
    if (id==='oldwest') assert.equal(report.relays,4);
    if (id==='city') assert.equal(report.rides,14);
    if (id==='solar') assert.equal(report.rides,2);
    if (id==='fortress') assert.equal(report.rides,8);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
