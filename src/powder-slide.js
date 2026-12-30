import * as THREE from 'three';
import { Relief } from './relief.js';
import { sides, noise, pi, switchPassage } from './arena-kit.js';
import { snowHeight, slidePhase } from './powder-slope.js';
import { navy, snow, steel, lamp } from './powder-night.js';

// A snow bridge grows out of the moving powder front. At zero depth the
// passage beneath the balcony is open all the way through to the other side.
function drift(park,s) {
  const {world,scene,material}=park;
  const top=s<0?20:23, rise=top-12.3;
  const run=17.39;
  const field=new Relief();
  field.slab(0xc0defa,[[0,-3],[18,-3],[18,rise],[run,rise],[0,0]],0,10,snow);
  const bank=field.mount(scene,s<0?'Lodge drift':'Glacier drift',material);
  bank.rotation.y=s<0?pi:0;
  bank.position.set(12*s,12.3,0);
  bank.visible=false;
  const ramp={oriented:true,centerX:s*(12+run/2),centerZ:0,width:10,length:run,supportPad1:18-run,yaw:s<0?pi:0,
    solidToGround:true,solidBottom:10,h0:-50,h1:-49,dynamic:true};
  world.ramps.push(ramp);
  const reroute=switchPassage(park,[s<0?-30.15:15,8,-5.45],[s<0?-15:30.15,top,5.45],
    [14*s,13,0],[s<0?-32:33,top,0]);
  let prior=0;
  return (fill,chars)=>{
    if(fill===prior)return;
    bank.visible=fill>.001;
    bank.scale.y=(.7+(rise-.7)*fill)/rise;
    bank.position.y=12.3;
    const old=ramp.h1;
    ramp.h0=bank.visible?12.3:-50;
    ramp.h1=bank.visible?13+fill*(top-13):-49;
    ramp._obb=null;
    if(fill>prior)for(const ch of chars) {
      const p=ch.pos,f=Math.min(1,(s*p.x-12)/run);
      if(!ch.alive||!ch.vel||ch.remoteHuman||ch.grind||f<0||s*p.x>30.4||Math.abs(p.z)>5.38)continue;
      const next=12.3+f*(ramp.h1-12.3);
      if(p.y<next&&p.y>=Math.min(snowHeight(p.x,p.z),old)-.16) {
        p.y=next+.01;
        ch.vel.y=Math.max(ch.vel.y,0);
      }
    }
    reroute(fill>.14,fill>.994,chars);
    prior=fill;
  };
}

export function avalanche(park) {
  const {world,scene,solid,material}=park;
  const west=drift(park,-1),east=drift(park,1);
  const rnd=noise(4119),foam=new Relief();
  for(let i=0;i<66;i++) {
    const x=(rnd()-.5)*18.6,y=rnd()*1.52,z=rnd()*7.4-4,r=1.2+2.45*rnd();
    foam.at(x,y,z,rnd()*.7,.12+rnd()*.65,rnd()*.93-.45).turn([
      [0,-r,0x779dc8],[r*.82,-r*.66,0x9bbde5],[r,0,0xcadfff],[r*.93,r*.44,snow],[r*.56,r*.82,0xf5fdff],[0,r]],8);
  }
  const cloud=foam.mount(scene,'Powder front',material);
  const geo=new THREE.BufferGeometry(),seeds=[];
  for(let i=0;i<960;i++)seeds.push((rnd()-.5)*21,rnd(),rnd()*9-4.5);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
  const time={value:0};
  const motes=new THREE.PointsMaterial({color:0xe1fbff,transparent:true,size:.28,opacity:.86,depthWrite:false});
  motes.onBeforeCompile=s=>{
    s.uniforms.fall=time;
    s.vertexShader='uniform float fall; varying float fade;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        float f=fract(position.y+fall*(1.21+.6*position.y));
        float billow=step(.69,position.y);
        float arc=sin(f*3.14159);
        float spread=position.x*(1.+.18*f)+sin(f*5.6+position.z);
        float lift=arc*(3.7+4.*fract(position.y*26.))*(1.-billow*.42);
        vec3 transformed=vec3(spread,lift,position.z+3.5*f);
        fade=arc*(1.-.48*billow);`)
      .replace('gl_PointSize = size;', 'gl_PointSize = size * (1.+billow*(9.3+10.*f));');
    s.fragmentShader='varying float fade;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`diffuseColor.a*=fade*(1.-smoothstep(.09,.5,length(gl_PointCoord-.5)));`);
  };
  const mist=new THREE.Points(geo,motes);
  mist.frustumCulled=false;
  scene.add(mist);
  mist.visible=cloud.visible=false;
  const warning=[];
  for(const s of sides) {
    const beacon=new Relief();
    for(const z of [-45,-22,9,26]) {
      const x=27.6*s;
      const y=snowHeight(x,z);
      solid.at(x,y-.7,z).drum(steel,.133,.14,5.34,7);
      const a=solid.at(x,y+3.3,z,0);
      a.slab(navy,[[-1.36,-1],[1.36,-1],[0,1.38]],0,.19);
      a.slab(lamp,[[-1.1,-.86],[1.1,-.86],[0,1.12]],0,.32);
      a.box(navy,0,.09,0,.193,.843,.42);
      a.box(navy,0,-.59,0,.201,.21,.42);
      beacon.at(x,y+4.7,z).drum(0xffffff,.35,.31,.58,8);
    }
    warning.push(beacon.mount(scene,'Avalanche beacons',new THREE.MeshBasicMaterial({color:0x552d3d})));
  }
  const pushed=new Set();
  let last;
  world.anim.push((dt,t,chars)=>{
    const state=slidePhase(t);
    const {side,phase,front,fill}=state;
    if(phase!==last) {
      if(phase==='warning')world.onSlideWarning?.(side);
      if(phase==='fall') {
        world.onSlide?.();
        pushed.clear();
      }
      last=phase;
    }
    for(const s of sides) {
      const alert=s===side&&(phase==='warning'||phase==='fall');
      warning[s<0?0:1].material.color.setHex(alert?Math.sin(t*11)>0?0xff7518:0xcf0c31:0x532334);
    }
    west(side<0?fill:0,chars);
    east(side>0?fill:0,chars);
    cloud.visible=mist.visible=phase==='fall';
    if(!cloud.visible)return;
    const x=23.3*side;
    cloud.position.set(x,snowHeight(x,front),front);
    cloud.scale.y=.44+.71*Math.sin(pi*(front+58)/85);
    cloud.rotation.x=.17+.07*Math.cos(front*.48);
    cloud.rotation.z=.05*Math.sin(front*.73);
    time.value=t;
    mist.position.copy(cloud.position);
    for(const ch of chars) {
      if(!ch.alive||!ch.vel||ch.remoteHuman||pushed.has(ch)||ch.grind)continue;
      const p=ch.pos,h=p.y-snowHeight(p.x,p.z);
      if(Math.abs(p.x-x)>9.3||Math.abs(p.z-front)>5||h>4.9)continue;
      pushed.add(ch);
      ch.vel.set(-side*7.6,10.1,18.6);
      ch.grounded=false;
      if(ch.isPlayer)world.onPowderHit?.();
    }
  });
}
