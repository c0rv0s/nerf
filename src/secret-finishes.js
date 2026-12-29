import { Parts } from "./toy-parts.js";
import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';
import { atlasTexture } from './atlas-finishes.js';

const axisColors = [0x13eaff, 0xff479b, 0xffc228];
const axisName = ['X','Y','Z'];
const tau = Math.PI*2;

// X, Y and Z retain their colors as the player's frame rotates.
export function prismShell(scene,faces) {
  const glass = new THREE.MeshBasicMaterial({
    map:atlasTexture('prism'),color:0x887bae,transparent:true,opacity:.74,depthWrite:false,
  });
  const batch = new EnvironmentBatch(scene);
  const c=document.createElement('canvas');
  c.width=1536;c.height=1024;
  const ctx=c.getContext('2d');
  const map=new THREE.CanvasTexture(c);
  map.anisotropy=8;map.colorSpace=THREE.SRGBColorSpace;
  const inlay=new THREE.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
  for (const [x,y,z,w,h,d] of faces) {
    const axis=[w,h,d].indexOf(3);
    const sign=Math.sign([x,y-24,z][axis]), row=sign>0?1:0;
    const normal=new THREE.Vector3().setComponent(axis,-sign);
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
    const plane=depth=>new THREE.PlaneGeometry(48,48).applyQuaternion(q)
      .translate(normal.x*depth,24+normal.y*depth,normal.z*depth);
    batch.add(plane(-24),glass);
    const panel=plane(-23.982), uv=panel.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(axis+uv.getX(i))/3,(1-row+uv.getY(i))/2);
    batch.add(panel,inlay);

    ctx.save();
    ctx.translate(axis*512+256,row*512+256);
    ctx.strokeStyle=ctx.fillStyle='#'+axisColors[axis].toString(16).padStart(6,'0');
    ctx.globalAlpha=.26;
    ctx.lineWidth=.85;
    for(let i=-5;i<=5;i++){
      ctx.fillRect(i*44-1,-245,1,490);ctx.fillRect(-245,i*44-1,490,1);
    }
    ctx.globalAlpha=.8;
    for (const r of [42,68,224]) {
      ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.stroke();
    }
    ctx.lineWidth=3;
    ctx.strokeRect(-245,-245,490,490);
    for(let i=0;i<64;i++){
      ctx.fillRect(-1,-219,2,i%4?5:13);
      if(i%4===0)ctx.fillRect(-4,-63,8,12);
      ctx.rotate(tau/64);
    }
    ctx.font='35px Russo, Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    for(let i=0;i<4;i++){
      ctx.fillText((sign>0?'+':'−')+axisName[axis],0,-177,64);
      for(const s of [-1,1]){
        ctx.fillRect(44*s,-190,4,30);
        ctx.fillRect(51*s,-188,3,26);
        ctx.fillRect(58*s,-184,2,18);
        ctx.fillRect(111*s,-240,56*s,4);
      }
      ctx.rotate(tau/4);
    }
    ctx.restore();
  }
  batch.flush('Prism compass');
  // Draw markings over the optical glass, behind the opaque lattice and posters.
  for(const m of scene.children) {
    if(m.material===glass || m.material===inlay)m.castShadow=false;
    if(m.material===glass)m.renderOrder=-3;
    if(m.material===inlay)m.renderOrder=-2;
  }
}

// Remap every tread by its long axis. Keep the same spacing on all beam lengths.
export function prismBeam(w,h,d) {
  const dims=[w,h,d], axis=dims.indexOf(Math.max(...dims));
  const geometry=new THREE.BoxGeometry(w,h,d);
  const {normal,position,uv}=geometry.attributes;
  const n=new THREE.Vector3(),p=new THREE.Vector3();
  for(let i=0;i<uv.count;i++){
    n.fromBufferAttribute(normal,i);
    p.fromBufferAttribute(position,i);
    const face=[Math.abs(n.x),Math.abs(n.y),Math.abs(n.z)].indexOf(1);
    const u=axis===face?(face+1)%3:axis;
    const v=3-u-face;
    uv.setXY(i,p.getComponent(u),p.getComponent(v)/dims[v]);
  }
  return geometry;
}

export function prismFinish(options) {
  const { tex,repeat,...props }=options;
  const m=new THREE.MeshStandardMaterial({...props,roughness:.37,metalness:.48});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 laneUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nlaneUV=uv;');
    shader.fragmentShader='varying vec2 laneUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 route=diffuseColor.rgb;
      vec2 q=vec2(laneUV.x,abs(laneUV.y));
      vec2 aa=max(fwidth(q),vec2(.001));
      float trace=1.-smoothstep(.011,.011+aa.y,abs(q.y-.419));
      float tick=1.-smoothstep(.022,.022+aa.x,abs(mod(q.x+1.5,3.)-1.5));
      float score=abs(mod(q.x-q.y*.85+.42,4.)-2.);
      float stripe=(1.-smoothstep(.055,.055+aa.x,abs(score-.18)))*(1.-smoothstep(.18,.18+aa.y,q.y));
      float joint=1.-smoothstep(.012,.012+aa.x,abs(mod(q.x+.15,1.5)-.75));
      float side=smoothstep(.24,.32,q.y);
      vec3 ceramic=mix(vec3(.068,.084,.16),vec3(.019,.017,.055),side);
      diffuseColor.rgb=(ceramic+route*.046)*(1.-joint*.44);
      totalEmissiveRadiance+=route*(trace*1.4+tick*side*.47+stripe*.36+.015);
    `);
  };
  return m;
}

export const prismAxisColor = (w,h,d)=>axisColors[[w,h,d].indexOf(Math.max(w,h,d))];

// Shade the original circuit prints in canonical coordinates. All scales share these materials.
export function bloomFloor(world) {
  const m=new THREE.MeshBasicMaterial({map:atlasTexture('bloom'),vertexColors:true,side:THREE.DoubleSide});
  const pulse={value:0};
  world.anim.push(()=>{pulse.value=world._recursivePulse || 0;});
  m.onBeforeCompile=shader=>{
    shader.uniforms.recursion=pulse;
    shader.vertexShader='varying vec2 chart;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nchart=position.xz;');
    shader.fragmentShader='varying vec2 chart; uniform float recursion;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=abs(chart);
        float r=max(q.x,q.y), s=min(q.x,q.y);
        float stripe=4.*log(r/7.)/log(36./7.);
        float u=fract(stripe);
        float f=min(u,1.-u);
        float aa=min(.25,fwidth(stripe));
        vec3 copper=vec3(1.,.42,.083);
        float line=1.-smoothstep(.004,.006+aa,f);
        float groove=1.-smoothstep(.005,.006+aa,abs(f-.035));
        float wire=texture2D(map,vMapUv).r;
        float ticks=step(.5,fract(s*1.5))*(1.-smoothstep(.08,.10,f));
        float grain=.11+.53*(1.-smoothstep(.07,.19,f))+.35*smoothstep(.2,.3,wire);
        vec2 nearPillar=abs(q-14.);
        float base=max(nearPillar.x,nearPillar.y);
        float shade=mix(.38,1.,smoothstep(1.8,4.5,base))*mix(.56,1.,smoothstep(-.5,2.5,max(abs(r-24.)-6.,s-8.)));
        float surge=recursion*(1.-smoothstep(.005,.18,abs(stripe-4.+4.*recursion)));
        vec3 surface=diffuseColor.rgb*(.72+grain*wire*2.)+copper*(wire*grain*.28);
        diffuseColor.rgb=surface*shade+copper*(line*.66+groove*.23+ticks*.075+surge);
      `);
  };
  return m;
}

export function bloomPanel(m) {
  m.roughness=.58;m.metalness=.24;m.envMapIntensity=.25;
  m.normalScale.set(.16,.16);
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 pigment=diffuseColor.rgb;
        float trace=dot(texture2D(map,vMapUv).rgb,vec3(.3,.55,.15));
        vec2 edge=abs(fract(vMapUv)-.5);
        float border=smoothstep(.35,.48,max(edge.x,edge.y));
        float band=.086+.09*border;
        diffuseColor.rgb=vec3(.017,.019,.038)+pigment*(band+.041*trace);
        totalEmissiveRadiance+=pigment*(.014+trace*(.056+border*.17));
      `);
  };
  return m;
}

// Petal ribs, sliding-scale thresholds and brass masks stay attached to their own layer.
export function petalTrim(root,world,decks,totems) {
  const dark=0x281934, gold=0xc28634, bronze=0x784525;
  const metal=new Parts(), glow=new Parts();
  const light=c=>new THREE.Color(c).multiplyScalar(1.78);
  for (const {x,z,color} of decks) {
    const yaw=Math.atan2(x,z), sin=Math.sin(yaw), cos=Math.cos(yaw);
    const local=(u,y,d)=>[u*cos+d*sin,y,d*cos-u*sin];
    const box=(parts,c,u,y,d,w,h,l)=>parts.paint(new THREE.BoxGeometry(w,h,l).rotateY(yaw),c,...local(u,y,d));
    for(const d of [18,30]){
      box(metal,bronze,0,3.53,d,16.14,.68,.18);
      box(glow,light(color),0,3.64,d+(d===18?-.105:.105),16.06,.1,.045);
    }
    for(const s of [-1,1]) {
      box(metal,gold,s*7.92,3.54,24,.36,.95,12);
      box(glow,light(color),s*7.64,4.018,24,.14,.026,12);
      box(glow,light(color),s*8.13,3.42,24,.08,.14,11.98);
      metal.link(gold,local(s*3.91,.01,12),local(s*3.91,4,18),.105);
      glow.link(light(color),local(s*3.62,.02,12),local(s*3.62,4.03,18),.05);
      // Two rows of split arrowheads point up the ramp.
      for(let j=0;j<4;j++) {
        const y=.64+j*.84;
        glow.link(light(color),local(s*.96,y,y*1.5+11.96),local(0,y+.32,y*1.5+12.44),.063);
      }
      for(const d of [19,29]){
        box(metal,dark,s*6.9,2.88,d,.87,.24,1.2);
        box(glow,light(color),s*6.9,2.73,d,.71,.06,.88);
      }
      for(let i=0;i<3;i++) box(glow,light(color),s*(5.5+.43*i),3.47,17.874,.18,.83,.08);
    }
    for(const [r,t] of [[1.9,.08],[3.1,.05],[3.43,.08]]) {
      glow.paint(new THREE.TorusGeometry(r,t,4,32).rotateX(Math.PI/2),light(color),x,4.034,z);
    }
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      const petal=new THREE.TorusGeometry(1,.054,4,12).scale(.38,1.33,1).rotateX(-Math.PI/2).rotateY(a);
      metal.paint(petal,gold,x+Math.sin(a)*3.29,4.052,z+Math.cos(a)*3.29);
    }
  }
  for(const [x,z,color] of totems) {
    for(const [y,h,w,c] of [[.3,.6,3.84,bronze],[.66,.1,3.96,gold],[4.9,.56,3.86,gold],[5.33,.39,4.05,dark]]){
      metal.box(c,x,y,z,w,h,w);
    }
    for(const h of [.76,4.59,5.34]) glow.box(light(color),x,h,z,4.08,.075,4.08);
    for(const s of [-1,1])for(const t of [-1,1]){
      metal.box(gold,x+1.75*s,2.66,z+1.75*t,.16,3.59,.16);
    }
    for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2]) {
      if(a===Math.PI && z<0)continue;
      const place=(u,y,v)=>[x+u*Math.cos(a)+v*Math.sin(a),y,z-u*Math.sin(a)+v*Math.cos(a)];
      for (const s of [-1,1]) for(const t of [-1,1]) {
        metal.link(gold,place(0,2.7+s*1.6,1.83),place(1.3*t,2.7,1.83),.085);
        glow.link(light(color),place(0,2.7+s*.77,1.86),place(.63*t,2.7,1.86),.035);
      }
    }
    const yaw=Math.atan2(-x,-z);
    const loc=(u,y,d)=>[x+u*Math.cos(yaw)+d*Math.sin(yaw),y,z-u*Math.sin(yaw)+d*Math.cos(yaw)];
    metal.paint(new THREE.BoxGeometry(3.08,3.9,.34).rotateY(yaw),dark,...loc(0,2.74,2.37));
    for(const s of [-1,1]){
      glow.link(light(color),loc(s*1.42,.9,2.56),loc(s*1.42,4.66,2.56),.05);
      metal.link(gold,loc(0,2.3,2.63),loc(s*1.24,3.34,2.63),.11);
      metal.link(gold,loc(s*1.24,3.34,2.63),loc(0,4.36,2.63),.11);
    }
    glow.paint(new THREE.TorusGeometry(.69,.06,5,8).rotateY(yaw),light(color),...loc(0,3.34,2.65));
  }
  const frame=new THREE.Mesh(metal.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.62}));
  const inlay=new THREE.Mesh(glow.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  frame.name='Petal brass';inlay.name='Petal light';
  root.add(frame,inlay);
  world.matchLights=[inlay.material];
}
