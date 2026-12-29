import * as THREE from 'three';
import { pointHitsWorld, triangleMeshSurfaceY } from './engine.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);

export function markCurrents(zone, seabed) {
  zone.vents = [
    [-21,-44,0xffb850], [45,-23,0x53f3ff], [-40,42,0x84ffab], [16,55,0xff70b6],
  ].map(([x,z,color]) => ({ x,z,y:triangleMeshSurfaceY(seabed,x,z),color,radius:3.65,flow:0 }));
}

// A lower route follows the real triangles. A second circuit passes over the
// shelves, with vertical links at the four warm currents.
export function reefCurrents(world, seabed) {
  const depth = (x,z) => triangleMeshSurfaceY(seabed,x,z);
  const zone = world.waterZones[0];
  const p = V();
  function waypoint(x,y,z) {
    if ([.54,1.1,1.72].some(h => pointHitsWorld(p.set(x,y+h,z),.51,world))) return;
    p.set(x,y,z);
    if (world.waypoints.some(n => n.pos.distanceToSquared(p) < 3.24)) return;
    world.waypoints.push({pos:V(x,y,z),links:[]});
  }
  for (const {pos} of world.pickups) waypoint(pos.x,pos.y,pos.z);
  for (const pos of world.spawns.ffa) waypoint(pos.x,pos.y,pos.z);
  for (const {x,y,z} of zone.vents) {
    for (let h=y+1; h<-6; h+=10) waypoint(x,h,z);
  }
  for (const [radius,count] of [[16,7],[33,12],[51,18],[69,24],[88,30]]) {
    for(let i=0;i<count;i++){
      const a=(i+.3)*Math.PI*2/count;
      const x=radius*Math.cos(a), z=radius*Math.sin(a);
      const y=depth(x,z);
      waypoint(x,y+1.65,z);
      if(radius<80) waypoint(x,y+12,z);
    }
  }
}

// Slender bells trail eight ribbons made from the same continuous polar grid.
function driftBell() {
  const vertices=[], shades=[], index=[];
  const sides=48;
  const rings=[[.012,1,.9],[.28,.94,.43],[.6,.82,.55],[.82,.64,.6],[.97,.38,.86],
    [1,.16,1.2],[.96,.06,2.05],[.72,.14,.74],[.42,.22,.42],[.01,.26,.72]];
  const put=(x,y,z,c)=>{vertices.push(x,y,z);shades.push(c,c,c);};
  const quad=(a,b,c,d)=>index.push(a,b,c,c,b,d);
  for(const [i,[r,h,shade]] of rings.entries()) for(let j=0;j<sides;j++) {
    const a=j*Math.PI*2/sides;
    const radius=r*(1+.025*Math.cos(a*8));
    put(radius*Math.cos(a),h+.088*r*Math.sin(8*a),radius*Math.sin(a),
      j%6===0 && i<7 ? shade*1.84 : shade);
    if(i){
      const u=i*sides+j,v=i*sides+(j+1)%sides;
      quad(u-sides,v-sides,u,v);
    }
  }
  for(let j=0;j<8;j++) {
    const a=j*Math.PI/4, len=1.4+1.45*Math.sin(2*j)**2;
    for(let i=0;i<=16;i++){
      const t=i/16, w=(1.08-t)*(j%2?.16:.05);
      const x=.48*Math.cos(a)+.08*Math.sin(14*t+a),z=.48*Math.sin(a)+.12*Math.cos(10*t+a);
      const k=vertices.length/3;
      for(const sign of [-1,1]) put(x+w*sign*Math.cos(a+9*t), .24-len*t, z+w*sign*Math.sin(a+9*t),1.4-t);
      if(i) quad(k-2,k-1,k,k+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  g.setIndex(index);
  return g;
}

function plankton(scene,vents,time) {
  const silk = new THREE.MeshBasicMaterial({
    vertexColors:true, side:THREE.DoubleSide, depthWrite:false, transparent:true,opacity:.7,
  });
  silk.forceSinglePass=true;
  silk.onBeforeCompile=s=>{
    s.uniforms.tide=time;
    s.vertexShader='uniform float tide;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float phase=instanceMatrix[3].x+2.1*tide;
      float flare=sin(phase-.8*position.y);
      transformed.xz*=1.+.09*flare;
      transformed.y*=1.-.17*flare;
      transformed.xz+=vec2(sin(phase+2.8*position.y),cos(phase+1.6*position.y))*.18*max(0.,-position.y);`);
  };
  const drift=new THREE.InstancedMesh(driftBell(),silk,vents.length*4);
  const obj=new THREE.Object3D();
  vents.forEach(({x,z,color},i)=>{
    const tint=new THREE.Color(color).lerp(new THREE.Color(0xffffff),.16).multiplyScalar(1.45);
    for(let j=0;j<4;j++){
      const angle=i*1.4+j*.86, r=7+3*Math.cos(j);
      obj.position.set(x+Math.sin(angle)*r,-6-j*2.7+2*Math.sin(4*j+i),z+r*Math.cos(angle));
      obj.scale.setScalar([2.15,1.3,.7,1][j]);
      obj.rotation.set(.18*Math.sin(i),angle,.2*Math.cos(j));
      obj.updateMatrix();
      drift.setMatrixAt(i*4+j,obj.matrix);
      drift.setColorAt(i*4+j,tint);
    }
  });
  drift.name='Drifting bells';
  scene.add(drift);
}

// Soft shafts fade with distance and with the depth of the water.
function sunShafts(scene,time) {
  const material=new THREE.ShaderMaterial({
    uniforms:{time}, transparent:true,depthWrite:false,side:THREE.FrontSide,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec3 place;
      varying vec3 surface;
      varying float depth;
      void main(){
        vec4 pos=instanceMatrix*vec4(position,1.);
        pos.x-=position.y*17.;
        place=pos.xyz;
        surface=vec3(normal.x,0.,normal.z);
        vec4 eye=viewMatrix*pos;
        depth=-eye.z;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec3 place;
      varying vec3 surface;
      varying float depth;
      uniform float time;
      void main(){
        vec2 uv=place.xz+vec2(place.y*.28,0.);
        float d=dot(surface,normalize(cameraPosition-place));
        float ray=.6+.22*sin(uv.x*3.+sin(uv.y)+time*.43)+.13*sin(uv.y*4.7+time*.57);
        float glow=smoothstep(-52.,5.,place.y)*(1.-smoothstep(11.,18.,place.y));
        glow*=smoothstep(1.,9.,depth)*(1.-smoothstep(48.,95.,depth));
        gl_FragColor=vec4(.28,.88,1.,.18*max(0.,d)*ray*glow);
      }`,
  });
  const beams=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,3.4,1,14,1,true),material,56);
  const obj=new THREE.Object3D();
  for(let i=0;i<56;i++){
    const r=Math.sqrt(i)*13,a=i*2.4;
    obj.position.set(Math.sin(a)*r,-12.5,Math.cos(a)*r);
    obj.scale.set(1.7+Math.sin(i),61,1.55+Math.cos(i));
    obj.updateMatrix();
    beams.setMatrixAt(i,obj.matrix);
  }
  beams.name='Sun shafts';
  scene.add(beams);
}

export function ventGarden(scene,world,seabed,time) {
  const zone=world.waterZones[0], vents=zone.vents;
  const horizon=new THREE.Mesh(new THREE.CylinderGeometry(356,356,64,32,1,true),
    new THREE.MeshBasicMaterial({side:THREE.BackSide, color:world.diveFog.color}));
  horizon.position.y=-14;
  scene.add(horizon);
  sunShafts(scene,time);
  plankton(scene,vents,time);
  const obj=new THREE.Object3D(), tint=new THREE.Color();
  const perVent=24, spray=72;
  const tubes=new THREE.InstancedMesh(new THREE.CylinderGeometry(.44,.63,1,7,1,true),
    new THREE.MeshStandardMaterial({color:0x31434b,roughness:.82,side:THREE.DoubleSide}),perVent*vents.length);
  const mouths=new THREE.InstancedMesh(new THREE.TorusGeometry(.44,.072,6,12).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial(),tubes.count);
  const bubbles=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshBasicMaterial({transparent:true,opacity:.63,depthWrite:false}),spray*vents.length);
  tubes.name='Chimneys';
  mouths.name='Warm currents';
  bubbles.name='Upwelling';
  scene.add(tubes,mouths,bubbles);
  vents.forEach(({x,z,radius},v)=>{
    for(let i=0;i<perVent;i++){
      const a=i*Math.PI*2/perVent, r=radius+.36*Math.sin(i*1.7);
      const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
      const h=1.68+.52*Math.cos(i*2.4), sz=.73+.22*Math.sin(i);
      const top=triangleMeshSurfaceY(seabed,px,pz)+h-1;
      obj.position.set(px,top-.5*h,pz);
      obj.scale.set(sz,h,sz);
      obj.updateMatrix();
      tubes.setMatrixAt(v*perVent+i,obj.matrix);
      obj.position.y=top;
      obj.scale.setScalar(sz);
      obj.updateMatrix();
      mouths.setMatrixAt(v*perVent+i,obj.matrix);
    }
  });
  bubbles.frustumCulled=false;
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const drift=vents.map(()=>0);
  const sprayShape=Array.from({length:spray},(_,i)=>({
    speed:1+.18*Math.cos(i), radius:.6+2.6*Math.abs(Math.sin(i*2.4)),
    size:.07+.075*Math.cos(i*1.1)**2,
  }));
  const matrices=bubbles.instanceMatrix.array;
  function update(dt,t,characters) {
    vents.forEach((vent,v)=>{
      const {x,y,z,radius,color}=vent;
      const active=characters.some(c=>c.alive && c.pos.y<zone.surfaceY &&
        (c.pos.x-x)**2+(c.pos.z-z)**2<radius*radius && c.vel?.y>2);
      vent.flow=THREE.MathUtils.damp(vent.flow,+active,active?9:3,dt);
      drift[v]+=dt*(.075+.21*vent.flow);
      tint.set(color);
      const red=tint.r,green=tint.g,blue=tint.b;
      for(let i=0;i<perVent;i++){
        const lum=1.3+.53*Math.sin(t*3+i*.52)+vent.flow*2;
        mouths.setColorAt(v*perVent+i,tint.setRGB(red*lum,green*lum,blue*lum));
      }
      if(!dt) tint.set(color).lerp(new THREE.Color(0xffffff),.43);
      for(let i=0;i<spray;i++){
        const shape=sprayShape[i];
        const h=(i*.618+drift[v]*shape.speed)%1;
        const r=shape.radius+.22*Math.sin(i+5*t);
        const a=2.4*i+.65*Math.cos(11*h+i);
        // These instances only translate and scale. The other entries stay at identity.
        const k=(v*spray+i)*16;
        matrices[k]=matrices[k+5]=matrices[k+10]=(shape.size+.07*vent.flow)*Math.min(1,(1-h)*7);
        matrices[k+12]=x+Math.cos(a)*r;
        matrices[k+13]=y+h*(zone.surfaceY-y);
        matrices[k+14]=z+Math.sin(a)*r;
        if(!dt) bubbles.setColorAt(v*spray+i,tint);
      }
    });
    bubbles.instanceMatrix.needsUpdate=mouths.instanceColor.needsUpdate=true;
  }
  update(0,0,[]);
  world.anim.push(update);
}
