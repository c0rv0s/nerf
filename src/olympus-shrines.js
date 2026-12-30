import * as THREE from 'three';
import { Relief } from './relief.js';

const dark=0x221829, iron=0x573042, bronze=0xb86529, gold=0xffc452;
const flame=new THREE.Color(4.4,.62,.05), ice=new THREE.Color(.25,2.6,4);

function islands(solid,trim){
  // Seven-sided rock crowns. The upper outline is also the landing collider.
  for(const [x,y,z,w,d,h,seed] of [
    [-100,26,28,18,18,6,81],[100,26,28,18,18,6,82],[0,26,100,18,18,6,83],
    [113,18,94,18,14,5.2,71],[102,34,80,11,9,4.2,72],
    [100,50,65,20,16,6.4,73],[96,72,54,14,12,4.8,74],
    [-18,6,-44,14,10,3.2,231],[12,13,-30,14,12,3.2,232],[-14,21,-12,12,10,3.2,233],
    [-45,7,-5,16,14,3.2,234],[-42,14,8,12,10,3.2,235],[45,7,-5,16,14,3.2,236],
    [42,14,8,12,10,3.2,237],[0,7,36,16,14,3.2,238],[-12,14,39,10,10,3.2,239],
    [12,20,34,10,10,3.2,240],[-48,29,30,14,12,3.2,241],[48,32,28,14,12,3.2,242],
    [-28,38,49,12,10,3.2,243],[28,43,46,12,10,3.2,244],
  ]){
    const rock=solid.at(x,y,z,seed*.61), cap=trim.at(x,y,z,seed*.61);
    const ellipse=new THREE.Vector3(w/2,1,d/2);
    rock.frame.scale(ellipse);
    cap.frame.scale(ellipse);
    const glow=h>3.2?ice:flame;
    rock.turn([[0,-h,iron],[.34,-h,dark],[.81,-h*.46,iron],[.97,-.48,bronze],
      [1,-.24,gold],[1,0,iron],[0,0]],7);
    cap.turn([[.66,-h*.648,bronze],[.72,-h*.684,glow],[.78,-h*.57,dark],[.86,-h*.4]],7);
    cap.ring(gold,.88,.048,.036,7);
    cap.ring(bronze,.78,.014,.035,7);
    for(let k=0;k<7;k++){
      const tip=cap.at(0,0,0,k*2*Math.PI/7);
      tip.face(glow,[-.049,.024,.785],[0,.024,.916],[.049,.024,.785]);
      tip.face(k%2?bronze:gold,[-.1,-.38,.94],[0,-h*.55,.86],[.1,-.38,.94]);
    }
    const lamp=trim.at(x,y-h,z);
    lamp.turn([[0,-.76,glow],[.83,-.48,bronze],[1.36,-.22,gold],[1.44,.04]],7);
  }
}

export function olympusShrines(scene,world,collider){
  const solid=Relief.solids(),trim=new Relief(),arrows=new Relief();
  islands(solid,trim);
  // Allow corrections as the player clears the cliff or platform lip.
  world.characterMoveScale=ch=>ch.isPlayer && ch._canalLaunch && ch.vel.y>0 ?
    (.11+.72*Math.max(0,1-ch.vel.y/16))/(ch.speedMult||1) : 1;
  function launch(x,y,z,vy,tx,ty,tz,color) {
    const g=world.gravity;
    const flight=(vy+Math.sqrt(vy*vy-2*g*(ty-y)))/g;
    const vx=(tx-x)/flight, vz=(tz-z)/flight;
    world.jumpPads.push({x,y:y+.02,z,r:1.7,vy,vx,vz,onTrigger(ch){
      // Aim from the actual contact point, including on a chain of launches.
      ch.vel.x=(tx-ch.pos.x)/flight;
      ch.vel.z=(tz-ch.pos.z)/flight;
      ch._canalLaunch=true;
    }});
    world.manualLinks.push([x,y,z,tx,ty,tz,'launch']);
    const plate=trim.at(x,y,z);
    plate.turn([[2.02,.018,bronze],[1.94,.12,gold],[1.82,.15,dark],[1.7,.31,color],
      [1.58,.37,gold],[1.44,.39,dark],[0,.39]],16);
    const arrow=arrows.at(x,y+.47,z,Math.atan2(-vx,-vz),-Math.PI/2);
    for(const k of [-.46,.31]){
      arrow.slab(color,[[-.95,k-.22],[0,k+.45],[.95,k-.22],[.95,k-.68],
        [0,k-.09],[-.95,k-.68]],0,.064);
    }
    plate.at(0,.41,0).ring(color,1.51,.075,.08,16);
  }
  for(const s of [-1,1]){
    launch(120*s,0,20,39,100*s,26,28,flame);
    launch(97.5*s,26,28,57,60*s,60.5,38,flame);
  }
  launch(0,0,120,39,0,26,100,flame);
  launch(0,26,97.5,57,36,60.5,60,flame);
  // Skybridge to the east arcade.
  launch(134,0,104,34,113,18,94,flame);
  launch(109,18,92,33,102,34,80,flame);
  launch(104,34,79,34,100,50,65,flame);
  launch(103,50,65,37,96,72,54,ice);
  // Hades lake crossings and the three-stage ascent.
  launch(-30,0,-54,21.5,-18,6,-44,flame);
  launch(-18,6,-44,27,12,13,-30,flame);
  launch(12,13,-30,28,-14,21,-12,flame);
  launch(-14,21,-12,20,18,18,-8,flame);
  launch(-30,0,-4,24,-45,7,-5,flame);
  launch(30,0,-10,24,45,7,-5,ice);
  launch(0,0,20,24,0,7,36,flame);
  launch(0,0,-26,34,18,18,-8,flame);
  launch(22,18,-8,37,-8,40,0,flame);
  launch(-4,40,0,36,0,60.5,20,ice);
  launch(44,74.5,52,31.5,38,90.5,28,ice);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.17});
  const rock=solid.mount(scene,'olympus-floating-rock',material,true);
  solid.collide(world,rock,collider);
  trim.mount(scene,'Braziers of ascent',material);
  const glyph=arrows.mount(scene,'Winged sandals',new THREE.MeshBasicMaterial({vertexColors:true}));
  world.anim.push((dt,t)=>{
    const pulse=.5+.5*Math.sin(t*4.6);
    glyph.position.y=.13*pulse;
    glyph.material.color.setScalar(.9+pulse*.78);
  });
}
