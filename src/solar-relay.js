import * as THREE from 'three';
import { Parts } from './toy-parts.js';
import { connectRail, sampleGrind } from './grind.js';

const graphite=0x172034, silver=0xa4bcc6, cyan=0x38f6ff, orange=0xff621c;
const light=color=>new THREE.Color(color).multiplyScalar(2.6);
const pi=Math.PI;

function badge(scene,x,z) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  c.fillStyle='#09162d';c.fillRect(0,0,512,512);
  c.strokeStyle='#63879b';c.lineWidth=5;c.strokeRect(10,10,492,492);
  c.save();
  c.translate(256,204);
  c.beginPath();c.arc(0,0,137,0,2*pi);c.clip();
  for(let i=0;i<14;i++) {
    c.fillStyle='hsl('+(50-3*i)+' 100% 58%)';
    c.fillRect(-138,-138+20*i,276,21-i);
  }
  c.restore();
  c.strokeStyle='#92efff';c.lineWidth=12;c.beginPath();
  c.ellipse(256,204,213,44,-.48,-.64,pi+1.1);c.stroke();
  c.fillStyle='#fffcdc';c.textAlign='center';c.font='italic 900 97px Kanit, Arial';
  c.fillText('HELIOS',253,438,395);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(4.27,4.27),new THREE.MeshBasicMaterial({map}));
  face.rotation.y=pi/2;
  face.position.set(x,10.58,z);
  scene.add(face);
}

function beam(scene,parts,name,glow=false) {
  const mat=glow ? new THREE.MeshBasicMaterial({vertexColors:true})
    : new THREE.MeshStandardMaterial({vertexColors:true,metalness:.44,roughness:.46});
  const m=new THREE.Mesh(parts.geometry(),mat);
  m.name=name;
  m.receiveShadow=!glow;
  scene.add(m);
  return m;
}

// The induction line carries skaters in both directions. The ends lie flush with the decks.
function induction(scene,w,metal,lights,alarm,y,z) {
  const lo=[76,7.45,-17.5], hi=[32,y+.59,z-.5];
  const rail=w.induction=connectRail(w,[
    [76,7.51,-17.5],[76,7.71,-20.6],[75,9.1,-24],[72,12.2,-28],
    [60,31,-41],[45,y-2,-54],[40,y+.74,z-.5],[...hi],
  ],lo,hi);
  w.manualLinks.push([...lo,76,7.5,-12],[...hi,18,y+.6,z]);
  const point=(p,dy)=>[p.x,p.y-dy,p.z];
  for(const {a,b} of rail.segments){
    metal.link(graphite,point(a,.45),point(b,.45),.48);
    lights.link(light(cyan),point(a,.08),point(b,.08),.14);
    alarm.link(0xffffff,point(a,.88),point(b,.88),.13);
  }
  const pos=new THREE.Vector3(),dir=new THREE.Vector3(),front=new THREE.Vector3(0,0,1);
  for(let d=9;d<rail.length-7;d+=8){
    sampleGrind(rail,d,pos,dir);
    const hoop=(parts,r,thickness,color)=>{
      const g=new THREE.TorusGeometry(r,thickness,5,24);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(front,dir));
      parts.paint(g,color,pos.x,pos.y+.95,pos.z);
    };
    hoop(metal,2.91,.31,graphite);
    hoop(alarm,2.59,.105,0xffffff);
    hoop(lights,3.2,.1,light(orange));
    metal.link(silver,[pos.x,pos.y-2.11,pos.z],[pos.x,pos.y-.63,pos.z],.17);
  }
  for(const [x,h,b] of [lo,hi]){
    for(const r of [.78,1.37,1.63]){
      lights.paint(new THREE.TorusGeometry(r,.056,5,24).rotateX(pi/2),light(cyan),x,h+.082,b);
    }
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      lights.paint(new THREE.BoxGeometry(.18,.05,.39).rotateY(a),light(orange),
        x+1.95*Math.sin(a),h+.055,b+1.95*Math.cos(a));
    }
  }
  const spark=new THREE.Mesh(new THREE.TorusGeometry(1.76,.08,5,20),new THREE.MeshBasicMaterial({color:light(cyan)}));
  scene.add(spark);
  w.anim.push((dt,t)=>{
    sampleGrind(rail,4+(t*21)%(rail.length-8),spark.position,dir);
    spark.position.y+=.98;
    spark.quaternion.setFromUnitVectors(front,dir);
  });
}

export function solarRelay(scene,w,hubY,hubZ) {
  const metal=new Parts(), lights=new Parts(), alarm=new Parts();
  induction(scene,w,metal,lights,alarm,hubY,hubZ);
  badge(scene,55.57,7.22);
  // Pressure doors and runway markers all signal the same flash.
  for(const [x,z,side] of [[55.54,0,1],[34.46,25,-1]]){
    for(const s of [-1,1]){
      metal.box(graphite,x,10.12,z+s*3.34,.61,5.44,1.34);
      metal.box(silver,x+side*.33,10.1,z+s*3.77,.15,5.3,.22);
      alarm.box(0xffffff,x+side*.34,10.07,z+s*2.91,.18,4.75,.23);
      for(let i=0;i<4;i++){
        metal.box(orange,x+side*.42,7.69+.3*i,z+s*3.36,.16,.17,.49);
      }
      for(let i=0;i<5;i++){
        alarm.box(0xffffff,x+side*.43,13.23,z+s*(.44+.81*i),.13,.36,.6);
      }
    }
    metal.box(graphite,x,13.28,z,.82,.99,8.13);
    lights.box(light(cyan),x+side*.43,12.84,z,.07,.058,5.41);
  }
  for(const s of [-1,1]){
    const z=11.42*s;
    metal.box(graphite,55.71,10.46,z,.68,6.11,.77);
    metal.box(silver,55.97,10.46,z,.28,5.73,.52);
    for(const y of [7.77,13.24]){
      metal.box(graphite,55.59,y,z*.663,.4,.44,7.12);
      lights.box(light(orange),55.81,y,z*.663,.11,.1,6.6);
    }
    for(let i=0;i<13;i++){
      const x=57+i*2.53;
      alarm.box(0xffffff,x,7.47,s*3.27,1.58,.039,.13);
      metal.box(graphite,x,7.461,s*3.27,2.46,.018,.39);
    }
    for(const [a,b,c] of [[56,68,4.93],[78,97,8.64],[66,84,15.66]]){
      if(c>9&&s<0)continue;
      lights.box(light(cyan),(a+b)/2,7.461,s*c,b-a,.022,.075);
    }
    // Portal stripes on the otherwise unmarked upper hatch.
    alarm.box(0xffffff,10+s*2.78,14.34,9,.21,.058,5.79);
    alarm.box(0xffffff,10,14.34,9+s*2.78,5.34,.058,.21);
    for(let i=0;i<5;i++){
      const z=-7.95+i*.78;
      lights.box(light(cyan),70+s*1.63,7.47,z,.16,.033,.47);
    }
    // A clear edge follows the 45-degree climb to the PV array.
    lights.link(light(orange),[s*2.25,15.52,-13.5],[s*2.25,hubY+.12,hubZ+4.5],.09);
  }
  for(let i=0;i<8;i++){
    const z=-9.45+i*.64;
    metal.box(graphite,55.65,10.58,z,.36,4,.47);
    lights.box(light(orange),55.86,10.61,z,.12,2.94,.14);
  }
  // Color keys lead to the chart room, command deck, and laboratory.
  for(const [x,y,z,width,depth,color] of [
    [0,.03,0,31,27,orange],[34,.03,25,23,21,0x60ffaf],
    [42,7.43,0,25,23,cyan],[0,7.43,0,31,27,0x6597ff],
  ]) {
    for(const s of [-1,1]){
      for(const h of [y,y+5.93]){
        lights.box(light(color),x+s*(width/2-.65),h,z,.079,.032,depth-1.34);
        lights.box(light(color),x,h,z+s*(depth/2-.65),width-1.34,.032,.079);
      }
    }
  }
  beam(scene,metal,'Helios housings');
  beam(scene,lights,'Helios power',true);
  const beacons=beam(scene,alarm,'Pressure beacons',true);
  const cool=light(cyan), hot=light(0xff2200).multiplyScalar(1.9);
  w.signalHeat=(heat,t)=>{
    beacons.material.color.lerpColors(cool,hot,Math.min(heat*2.4,1))
      .multiplyScalar(1-heat*.56*(.5+.5*Math.cos(10*t)));
  };
}

// Only the part of the full-resolution refraction buffer visible through
// the station windows can affect the image. Stars start the opaque pass.
export function windowRefraction(stars, windows) {
  const view = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const area = new THREE.Box3(), pane = new THREE.Box3(), rect = new THREE.Vector4();
  stars.onBeforeRender = (renderer, scene, camera) => {
    const target = renderer.getRenderTarget();
    if (!target?.samples || !target.texture.generateMipmaps || target.scissorTest ||
        renderer.xr.isPresenting || !camera.isPerspectiveCamera || camera.isArrayCamera) return;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    area.makeEmpty();
    for (const glass of windows) {
      if (!glass.visible || !glass.layers.test(camera.layers)) continue;
      // Both surfaces refract. Leave room for their rays and mip footprints.
      pane.setFromObject(glass).expandByScalar(.4);
      if (!frustum.intersectsBox(pane)) continue;
      if (pane.intersectsPlane(frustum.planes[5])) return;
      area.union(pane.applyMatrix4(view));
    }
    if (area.isEmpty()) return;
    const {width,height} = target;
    const x = Math.max(0,Math.floor((area.min.x+1)*.5*width)-48);
    const y = Math.max(0,Math.floor((area.min.y+1)*.5*height)-48);
    const right = Math.min(width,Math.ceil((area.max.x+1)*.5*width)+48);
    const top = Math.min(height,Math.ceil((area.max.y+1)*.5*height)+48);
    if (right <= x || top <= y) return;
    // Three restores the next render target's scissor state at the pass boundary.
    renderer.state.scissor(rect.set(x,y,right-x,top-y));
    renderer.state.setScissorTest(true);
  };
}

// World-aligned seams keep the pattern continuous across split bulkheads.
export function hullPaint(material) {
  material.roughness=.54;
  material.metalness=.32;
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vHull,vFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvHull=position;vFace=normal;');
    shader.fragmentShader='varying vec3 vHull,vFace;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=abs(vFace);
      vec2 cell= n.y>.55?vHull.xz:vec2(n.x>.5?vHull.z:vHull.x,vHull.y);
      cell=abs(fract(cell/vec2(4.,2.))-.5);
      vec2 aa=max(fwidth(cell),vec2(.0001));
      vec2 trim=smoothstep(vec2(.49,.478)-aa,vec2(.49,.478)+aa,cell);
      vec3 hull=vec3(.26,.33,.46);
      bool roof=n.y>.55;
      if (roof) hull=vec3(.145,.199,.296);
      float sides=smoothstep(.26,.38,cell.x);
      float seam=max(trim.x,trim.y);
      float stripe=(1.-smoothstep(.11,.14,abs(cell.y-.24)))*step(.47,cell.x);
      vec3 ink=vHull.z>13.9 ? vec3(.035,1.,.62) : vHull.x>18.?vec3(.055,.72,1.):vec3(1.,.24,.034);
      vec3 base=mix(hull,vec3(.023,.036,.068),.6*sides+.4*seam);
      if(!roof){
        float band=1.-smoothstep(.26,.29,abs(mod(vHull.y,7.4)-1.24));
        base=mix(base,ink*.54,band);
      }
      diffuseColor.rgb=(.55+.68*diffuseColor.rgb)*base*(1.-.7*seam);
      totalEmissiveRadiance+=ink*stripe*.31+base*.042;
    `);
  };
  return material;
}

// Periodic cells let the plasma drift across the UV seam without a visible jump.
function cells() {
  const n=256, data=new Uint8Array(n*n*4);
  let seed=13521;
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const field=Array.from({length:256},()=>[roll(),roll(),roll()]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let a=2,b=2,tint=0;
    for(let j=(y>>4)-1;j<=(y>>4)+1;j++)for(let i=(x>>4)-1;i<=(x>>4)+1;i++){
      const [u,v,k]=field[(i&15)+16*(j&15)];
      const r=(x/16-i-u)**2+(y/16-j-v)**2;
      if(r<a){ b=a; a=r; tint=k; }
      else if(r<b)b=r;
    }
    const k=(y*n+x)*4;
    data[k]=Math.min(255,Math.sqrt(a)*240);
    data[k+1]=Math.min(255,(Math.sqrt(b)-Math.sqrt(a))*417);
    data[k+2]=tint*255;
    data[k+3]=255;
  }
  const tex=new THREE.DataTexture(data,n,n);
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.needsUpdate=true;
  return tex;
}

export function photosphere(scene,world,sun,corona,radius) {
  const clock={value:0}, texture={value:cells()};
  function layer(mat,code){
    mat.onBeforeCompile=s=>{
      s.uniforms.solarT=clock;
      s.uniforms.solarCells=texture;
      const vars='varying vec3 vSolarNormal,vSolarView;varying vec2 vSphere;\n';
      s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vSolarNormal=normalMatrix*normal;vSolarView=-(modelViewMatrix*vec4(position,1.)).xyz;
        vSphere=uv;`);
      s.fragmentShader=vars+'uniform sampler2D solarCells;uniform float solarT;\n'+s.fragmentShader
        .replace('#include <opaque_fragment>',`
          float front=max(0.,dot(normalize(vSolarNormal),normalize(vSolarView)));
          vec2 uv=vSphere*vec2(8.,3.)+vec2(.0018,-.0031)*solarT;
          vec3 flux=texture2D(solarCells,uv).rgb;
          vec2 eddy=vec2(.26*flux.r,.19*flux.g)+.08*sin(uv.yx*16.+.25*solarT);
          vec3 detail=texture2D(solarCells,uv*3.+eddy).rgb;
          ${code}
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey=()=>code;
  }
  layer(sun.material,`
    float hot=.46*flux.r+.17*flux.b+.35*detail.r+.16*detail.g;
    float cell=smoothstep(.16,.96,hot);
    vec3 surface=mix(vec3(1.15,.052,.003),vec3(2.,.86,.052),cell);
    vec3 limb=vec3(2.4,1.34,.28)*pow(1.-front,3.);
    outgoingLight=(surface*(.32+outgoingLight*.84)+limb)*diffuse;
  `);
  layer(corona.material,`
    float fade=smoothstep(.02,.41,front)*(1.-smoothstep(.38,.52,front));
    float filaments=flux.g*.52+detail.r*.77;
    outgoingLight*=vec3(6.1,10.,4.);
    diffuseColor.a*=fade*filaments;
  `);
  corona.material.blending=THREE.AdditiveBlending;
  // Prominences curve over the limb, rooted just under the stellar surface.
  const normal=sun.position.clone().negate().normalize();
  const side=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),normal).normalize();
  const up=new THREE.Vector3().crossVectors(normal,side);
  const strands=new Parts();
  for(const [a,size] of [[.31,1.1],[1.19,.62],[2.28,.97],[2.91,.5],[-.52,.42]]){
    const radial=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
    const tangent=new THREE.Vector3().crossVectors(normal,radial);
    const root=normal.clone().multiplyScalar(.54).addScaledVector(radial,.842).normalize();
    for(let k=0;k<5;k++){
      const points=[];
      for(let i=0;i<=18;i++){
        const theta=pi*i/18;
        const base=radius-18+Math.sin(theta)*(61+k*5)*size;
        const knot=(Math.cos(theta)*56+Math.sin(theta*3+k*.45)*5)*size;
        points.push(root.clone().multiplyScalar(base).addScaledVector(tangent,knot)
          .addScaledVector(normal,Math.cos(theta*2.5+k*.4)*14));
      }
      strands.paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),32,1.32+(k%2)*1.2,5),
        light(k%2 ? 0xff3806 : 0xffae20),0,0,0);
    }
  }
  const loops=beam(scene,strands,'Prominences',true);
  loops.position.copy(sun.position);
  loops.material.transparent=true;
  loops.material.depthWrite=false;
  loops.material.blending=THREE.AdditiveBlending;
  world.anim.push((dt,t)=>{
    clock.value=t;
    loops.material.opacity=.5+.22*Math.cos(t*.7);
    loops.scale.setScalar(.996+.007*Math.cos(t*.25));
  });
  return texture.value;
}

// Use the sun's cell field for both the hot filaments and their wider halo.
export function solarArc(scene,curve,impact,texture) {
  const arc=new THREE.Group();
  arc.name='Solar discharge';
  scene.add(arc);
  const phase={value:0}, intensity={value:0};
  function strand(path,segments,radius,start,halo) {
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
      uniforms:{phase,intensity,cells:{value:texture},start:{value:start},halo:{value:halo}},
      vertexShader:`
        uniform float phase,start;
        varying vec2 path;
        varying vec3 eye,face;
        void main(){
          float s=mix(start,1.,uv.x);
          float bend=sin(3.14159*uv.x);
          vec3 wave=vec3(sin(s*57.-phase*4.),cos(s*71.-phase*6.),sin(s*89.+phase*5.));
          vec3 flow=position+wave*bend*(start>0.?1.5:2.7);
          flow+=normal*bend*.55*sin(64.*s-phase*9.);
          vec4 v=modelViewMatrix*vec4(flow,1.);
          eye=-v.xyz;
          face=normalMatrix*normal;
          path=vec2(s,uv.y);
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`
        uniform sampler2D cells;
        uniform float phase,intensity,halo;
        varying vec2 path;
        varying vec3 eye,face;
        void main(){
          float wake=phase*.51-path.x;
          float front=smoothstep(-.035,.025,wake);
          float facing=abs(dot(normalize(eye),normalize(face)));
          float soft=smoothstep(.03,.84,facing)*smoothstep(1.,10.,length(eye));
          vec2 p=vec2(path.x*4.-phase*.81,path.y+path.x*1.4+.06*phase);
          vec3 cell=texture2D(cells,p).rgb;
          vec2 drift=vec2(p.x*1.7,p.y*3.+.17*cell.x+.16*sin(p.x*3.));
          vec3 fine=texture2D(cells,drift).rgb;
          float streak=.45*cell.g+.48*fine.r+.42*fine.g;
          float thread=.5+.5*sin(31.41593*drift.y+cell.b*2.);
          float heat=smoothstep(.11,.93,streak+.25*thread);
          float edge=1.-smoothstep(.015,.15,abs(wake));
          vec3 ember=mix(vec3(1.25,.045,.004),vec3(2.4,1.19,.16),heat);
          vec3 fire=mix(ember,vec3(1.45,.067,.003),halo*.91);
          float alpha=mix(.27+.64*heat,.035+.28*heat,halo);
          gl_FragColor=vec4(fire+edge*vec3(.75,.44,.09),intensity*front*soft*alpha);
          #include <colorspace_fragment>
        }`,
    });
    arc.add(new THREE.Mesh(new THREE.TubeGeometry(path,segments,radius,12),mat));
  }
  strand(curve,144,7.5,0,1);
  strand(curve,144,2.55,0,0);
  for(const [offset,bend] of [[[8,0,7],[14,10,-2]],[[-9,2,5],[-12,-4,9]],[[5,5,-8],[8,13,-10]]]){
    const fork=new THREE.CatmullRomCurve3([
      curve.getPointAt(.68),curve.getPointAt(.83).add(new THREE.Vector3(...bend)),
      impact.clone().add(new THREE.Vector3(...offset)),
    ]);
    strand(fork,44,1.14,.68,0);
  }
  return local=>{
    arc.visible=local>=32 && local<36;
    if(!arc.visible)return;
    phase.value=local-32;
    intensity.value=(.68+.32*THREE.MathUtils.smoothstep(local,32,34))*
      (1-THREE.MathUtils.smoothstep(local,34.3,36));
  };
}
