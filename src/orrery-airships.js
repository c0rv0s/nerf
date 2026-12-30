import * as THREE from 'three';
import { Relief } from './relief.js';

const tau=2*Math.PI, half=tau/4;
const enamel=0x154b5c, rudder=0xa52b1b, gold=0xffc258, ribs=0x622624, iron=0x191d34;
const windowLight=new THREE.Color(4.6,1.65,.21);
const port=new THREE.Color(4,.12,.024), starboard=new THREE.Color(.06,3.9,2.65);

const panels=[[-23,.1],[-21,1.75],[-18,3.28],[-15,4.72],[-10,6.09],[-4,6.61],[4,6.61],[10,6.22],
    [14,5.36],[17,4.16],[19,2.92],[20.5,1.29],[20.9,.15]];

function envelope(m,accent) {
  const n=20;
  const point=([x,r],a,expand=0)=>[x,(r+expand)*Math.sin(a),(r+expand)*Math.cos(a)];
  for(let k=0;k<n;k++){
    const a=tau*k/n, b=tau*(k+1)/n;
    for(let j=0;j<panels.length-1;j++){
      const u=panels[j],v=panels[j+1];
      const color=[0,1,3,8,11].includes(j)?accent:
        (j===2||j===9)?ribs:k%2?0xf7b853:0xffdf8c;
      m.face(color,point(u,a),point(v,a),point(v,b),point(u,b));
      if(k%2===0)m.face(ribs,point(u,a,.04),point(v,a,.04),point(v,a+.022,.04),point(u,a+.022,.04));
    }
  }
  for(const i of [2,3,4,5,6,7,8,9,10]){
    const [x,r]=panels[i];
    const frame=m.at(x,0,0,0,0,-half);
    frame.ring(ribs,r+.04,.21,.26,n);
    if(i%2===0)frame.ring(gold,r+.16,.1,.11,n);
  }
  // Tailplane and fabric fins.
  for(let i=0;i<4;i++){
    const fin=m.at(0,0,0,0, i*half);
    fin.slab(accent,[[-23,.29],[-23.8,2.8],[-25.3,8.27],[-21.4,8.13],[-12.91,4.26],[-13.54,1.82]],0,.37,gold);
    fin.slab(gold,[[-22.69,3.56],[-23.74,8.17],[-22.65,8.17],[-21.38,3.69]],0,.43);
    fin.rod(ribs,[-12.96,4.24,0],[-21.42,8.1,0],.13,.08);
    fin.rod(i%2?port:starboard,[-24.5,8.23,0],[-25.26,8.25,0],.16);
  }
  m.at(20.28,0,0,0,0,-half).turn([[1.68,0,gold],[1.42,.8,ribs],[.79,1.38,gold],[.26,3.21,windowLight],[.12,3.61,gold],[0,3.76]],12);
  for(const s of [-1,1]){
    const badge=m.at(0,0,6.53*s,half*(1-s));
    badge.at(0,0,0,0,half).turn([[2.36,0,ribs],[2.3,.26,gold],[2.09,.3,accent],[.93,.37,gold],[.86,.54,windowLight],[0,.56]],20);
    for(let i=0;i<8;i++){
      badge.at(0,0,0,0,0,i*tau/8).slab(gold,[[-.26,.93],[0,1.86],[.26,.93]],.42,.09);
    }
  }
}

function cabin(m,accent) {
  for(const sign of [-1,1]){
    for(const i of [-10,-4,4,10]){
      const foot=[i*.77,-9.43,sign*1.54];
      m.rod(iron,[i,-2.1,sign*5.73],foot,.08,.08,4);
      m.rod(ribs,[i,-4.9,sign*3.4],foot,.124,.12,5);
    }
    m.rod(iron,[-18,-3,0],[-6,-9.61,sign*1.37],.077);
    m.rod(iron,[16,-3.91,0],[7,-9.61,sign*1.37],.077);
  }
  const outline=[[-9,-10.58],[-5.55,-12.34],[5.91,-12.34],[10.6,-9.07],[9.21,-8.46],[-9.73,-8.46]];
  m.slab(accent,outline,0,3.7,iron);
  m.slab(iron,[[-9.92,-8.66],[10.1,-8.66],[8.23,-7.71],[-7.9,-7.71]],0,4.22,gold);
  m.box(gold,.43,-10.58,0,18.96,.21,4.01);
  m.box(iron,0,-12.2,0,10,.38,2);
  for(let k=-6;k<7;k++)m.box(windowLight,k*1.28,-9.51,0,.96,1.23,3.85);
  for(const s of [-1,1]){
    m.rod(iron,[-4,-10,0],[-5,-9,s*5.64],.24);
    m.rod(gold,[2,-10,0],[-5,-9,s*5.64],.22);
    m.rod(iron,[-8.46,-9,s*5.6],[-3,-9,s*5.6],1.11,.78,8);
    m.rod(gold,[-6,-9,s*5.6],[-5.3,-9,s*5.6],1.12,1.09,8);
    m.rod(s<0?port:starboard,[-3.2,-9,s*5.6],[-2.5,-9,s*5.6],.78,.46,8);
  }
  m.rod(ribs,[5.6,-10.8,0],[5.6,-13.16,0],.91,.92);
  m.rod(windowLight,[5.6,-13.12,0],[5.6,-13.64,0],.92,.47);
}

function propeller() {
  const m=new Relief();
  const fan=m.at(0,0,0,-half);
  for(let k=0;k<3;k++){
    const blade=fan.at(0,0,0,0,0,k*tau/3);
    blade.slab(gold,[[-.11,0],[-.54,2.68],[-.16,3.37],[.29,3.37],[.12,0]],0,.21,ribs);
  }
  fan.at(0,0,0,0,half).drum(ribs,.61,.1,.74,8);
  return m.geometry();
}

function helm(m) {
  for(const r of [1.2,1.39])m.at(0,0,0,0,half).ring(gold,r,.13,.22,24);
  for(let i=0;i<8;i++){
    const spoke=m.at(0,0,0,0,0,i*tau/8);
    spoke.rod(ribs,[0,0,0],[0,1.78,0],.12,.091);
    spoke.at(0,1.54,0).drum(gold,.146,.109,.31,8);
  }
  m.at(0,0,0,0,-half).turn([[.53,-.28,gold],[.59,.11,ribs],[.48,.23,gold],[.34,.31,starboard],[0,.36]],12);
}

// The moored ship stays level with the crane walk. Its two side bays take the express rails.
function flagship(scene,metal,frame,world,collider,prop) {
  const ship=frame.at(0,10,79), shell=Relief.solids();
  const deck=shell.at(0,10,79);
  const wood=0x763324;
  envelope(ship.at(0,14.75,0),enamel);
  // Match the envelope with one closed, horizontal collision volume.
  const body=panels.map(([x,r])=>[r-.06,x,iron]);
  deck.at(0,14.75,0,0,0,-half).turn([[0,-23,iron],...body,[0,20.9]],20);
  deck.box(enamel,0,-.55,0,24,1.1,11);
  deck.box(iron,0,6.39,0,24,1.22,11);
  deck.box(enamel,0,2.95,5.31,24,5.9,.38);
  ship.slab(iron,[[-12,-.78],[-10,-2.26],[-6,-3.26],[6,-3.26],[10,-2.26],[12,-.78]],0,10.9,ribs);
  ship.box(gold,0,-1.02,0,24.17,.32,11.13);
  ship.box(gold,0,-2.19,0,20.53,.21,11.11);
  ship.box(gold,0,5.81,0,24.39,.31,11.49);
  ship.box(ribs,0,6.49,0,24.12,.52,11.23);
  ship.box(gold,0,7.04,0,24.41,.18,11.41);
  // The central gangway laps the curved roof just below its floor.
  deck.box(iron,0,-.45,-12.69,5.86,.84,14.38);
  for(let i=0;i<18;i++){
    ship.box(i%2?wood:ribs,0,.004,-5.9-i*.79,5.81,.036,.771);
    ship.box(i%2?wood:ribs,0,.007,5.17-i*.61,23.88,.018,.59);
  }
  for(const s of [-1,1]){
    ship.box(gold,s*2.17,.039,-9.51,.09,.037,20.72);
    ship.box(gold,s*5.96,.039,0,11.95,.037,.13);
    const side=s*2.82;
    deck.box(enamel,side,.39,-12.49,.21,.86,14);
    ship.box(gold,side,.94,-12.49,.32,.23,14);
    ship.box(starboard,side,.51,-12.49,.24,.16,14);
    for(let j=0;j<=5;j++){
      const post=ship.at(side,0,-5.5-j*2.8);
      post.drum(ribs,.19,.15,1.26,8);
      post.at(0,1.06,0).drum(gold,.21,.17,.26,8);
    }
    for(const x of [3.3,11.58]){
      const leg=ship.at(s*x,0,-5.04);
      deck.at(s*x,0,-5.04).drum(enamel,.47,.39,5.85,8);
      leg.turn([[.58,0,gold],[.64,.31,ribs],[.54,.45,iron],[.54,.73,null],[.48,3.93,gold],
        [.48,4.1,port],[.48,4.8,iron],[.49,5.31,gold],[.87,5.81]],8);
      ship.rod(iron,[s*x,7.08,-5],[s*x*.9,12.22,-5.49],.13);
      ship.rod(iron,[s*x,7.08,5],[s*x*.9,12.22,5.49],.13);
    }
    // Cables run up and away from the dismount points.
    ship.rod(ribs,[s*8.32,11.27,-25],[s*6,13.13,-6.24],.091);
    for(const z of [-4.04,0,4.04]) {
      deck.box(ribs,s*11.81,2.89,z,.38,5.73,.32);
      ship.box(gold,s*11.81,2.89,z,.42,5.51,.13);
    }
    deck.box(enamel,s*11.81,.51,0,.41,1.02,11);
    ship.box(gold,s*11.81,1.02,0,.49,.16,11.16);
    for(const x of [3.56,6.82,10.08]){
      const pane=ship.at(s*x,3.08,5.07,0,-half);
      pane.turn([[1.37,0,ribs],[1.39,.13,gold],[1.27,.22,iron],[1.11,.18,windowLight],[0,.18]],16);
      pane.box(ribs,0,.19,0,2.27,.047,.094);
      pane.box(ribs,0,.19,0,.094,.047,2.27);
    }
    const engine=ship.at(13.89*s,-2.33,.42);
    engine.rod(iron,[0,0,0],[-3*s,1.66,-3.21],.26);
    engine.rod(gold,[0,0,0],[-4*s,.61,3.21],.19);
    engine.rod(iron,[0,0,-3.24],[0,0,3.01],1,.69,10);
    engine.rod(gold,[0,0,-2.49],[0,0,-1.76],1.12,1.04,10);
    engine.rod(s<0?port:starboard,[0,0,2.67],[0,0,3.8],.78,.22,10);
  }
  // Recessed lamps and brass beams inside the wheelhouse.
  ship.box(iron,0,5.57,0,23.88,.11,10.97);
  for(const x of [-11.68,-8.34,-5,-1.68,1.68,5,8.34,11.68]){
    ship.box(wood,x,5.42,0,.29,.22,10.88);
    ship.box(gold,x,5.29,0,.1,.07,10.88);
    ship.box(ribs,x,2.76,5.06,.32,5.47,.2);
    ship.box(gold,x,2.63,4.93,.09,5.1,.064);
    ship.rod(gold,[x,4.81,4.98],[x,5.36,3.24],.12);
  }
  for(const z of [-5.28,-3.41,3.41,4.91]){
    ship.box(wood,0,5.37,z,24.13,.28,.29);
    ship.box(gold,0,5.26,z,24.18,.16,.16);
  }
  for(const x of [-6.67,0,6.67]){
    const light=ship.at(x,5.57,0);
    light.turn([[.44,-.72,windowLight],[.94,-.56,gold],[1.08,-.46,iron],
      [1.33,-.29,gold],[1.53,0,iron],[0,0]],12);
    for(let i=0;i<8;i++)light.at(0,0,0,i*tau/8)
      .face(gold,[-.23,-.08,1.23],[0,-.08,1.57],[.23,-.08,1.23]);
    light.at(0,-.72,0).drum(windowLight,.46,.55,.13,12);
  }
  for(const y of [.22,1.46,4.73]){
    ship.box(wood,0,y,5.02,24,.28,.39);
    ship.box(gold,0,y,4.79,24,.08,.11);
  }
  for(let i=-10;i<=10;i++)if(i){
    ship.box(wood,i*1.08,.87,5.04,1.04,1.11,.21);
    ship.box(ribs,i*1.08,.87,4.91,.89,.86,.08);
  }
  for(const s of [-1,1]){
    ship.box(enamel,7.4*s,6.46,-5.64,8.21,.81,.29);
    for(let k=0;k<8;k++)ship.box(windowLight,s*(4.03+k*.98),6.46,-5.8,.71,.53,.11);
    ship.box(enamel,0,6.46,s*5.64,6.75,1.06,.29);
    const badge=ship.at(0,6.46,s*5.91,0,s*half);
    badge.turn([[1.08,0,gold],[1.13,.12,ribs],[.92,.19,gold],[.74,.27,enamel],
      [.44,.29,windowLight],[0,.39]],12);
    for(let k=0;k<3;k++){
      const x=1.57+.57*k;
      ship.box(gold,s*x,6.46,-5.82,.28,.86-.19*k,.15);
    }
  }
  // Brass compass rose under the prize.
  ship.at(0,.042,0).turn([[2.55,0,gold],[2.47,0,enamel],[1.31,0,gold],[1.21,0,iron],[0,0]],24);
  for(let k=0;k<12;k++)ship.at(0,.067,0,k*tau/12).face(gold,[-.28,0,1.12],[0,0,k%3?1.77:2.33],[.28,0,1.12]);
  helm(ship.at(0,2.86,4.78));
  const hull=shell.mount(scene,'South dock flagship',metal,true);
  shell.collide(world,hull,collider);
  const fans=[-1,1].map(s=>{
    const fan=new THREE.Mesh(prop,metal);
    fan.position.set(13.89*s,7.67,75.42);
    fan.rotation.set(0,-half,0,'YXZ');
    fan.scale.setScalar(.82);
    fan.name='Mooring engine';
    scene.add(fan);
    return fan;
  });
  return t=>{
    fans[0].rotation.x=t*1.84;
    fans[1].rotation.x=-t*1.84;
  };
}

export function airships(scene,metal,frame,world,collider) {
  const models=[rudder,enamel].map(accent=>{
    const m=new Relief();
    envelope(m,accent);
    cabin(m,accent);
    return m.geometry();
  });
  const prop=propeller();
  const dock=flagship(scene,metal,frame,world,collider,prop);
  const fleet=[
    [.471,105,49,.023,1.22],
    [3.55,105,34,.023,.97],
    [2.41,139,59,-.019,1.23],
    [5.45,139,52,-.019,1.07],
  ].map(([phase,r,y,rate,scale],i)=>{
    const hull=new THREE.Mesh(models[i%2],metal);
    const screws=[-1,1].map(s=>{
      const screw=new THREE.Mesh(prop,metal);
      screw.name='Airscrew';
      screw.position.set(-8.63,-9,5.6*s);
      hull.add(screw);
      return screw;
    });
    hull.name='Clockwork zeppelin';
    hull.scale.setScalar(scale);
    scene.add(hull);
    return t=>{
      const a=phase+t*rate;
      hull.position.set(r*Math.cos(a),y+Math.sin(.42*t+phase)*1.85,r*Math.sin(a));
      hull.rotation.set(0,half-a+(rate>0?Math.PI:0),.032*Math.sin(t*.57+phase),'YXZ');
      screws[0].rotation.x=t*8;
      screws[1].rotation.x=-screws[0].rotation.x;
    };
  });
  return t=>{dock(t);for(const step of fleet)step(t);};
}
