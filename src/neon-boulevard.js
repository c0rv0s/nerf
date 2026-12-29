import { Parts } from './toy-parts.js';
import { radialFog } from './horizon.js';
import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';

const art = new Map();
function texture(name) {
  if (!art.has(name)) {
    const t = new THREE.TextureLoader().load(new URL('../textures/' + name + '.webp', import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    art.set(name, t);
  }
  return art.get(name);
}

export function citySky(scene, world) {
  const sky = texture('neon-night-skyline');
  sky.wrapS = THREE.MirroredRepeatWrapping;
  sky.wrapT = THREE.ClampToEdgeWrapping;
  const night = new THREE.Mesh(new THREE.SphereGeometry(510,64,40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false,
    uniforms:{sky:{value:sky}},
    vertexShader:`
      varying vec2 st;
      varying vec3 direction;
      void main(){
        direction=position;
        st = vec2(.5 + uv.x * 3., .31 + (uv.y-.5)*4.4);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec3 direction;
      uniform sampler2D sky;
      void main(){
        vec3 city = texture2D(sky,st).rgb;
        city = mix(vec3(.006,.005,.051), city, 1.-smoothstep(.76,1.,st.y));
        city = mix(vec3(.067,.028,.155),city,.46+.54*smoothstep(.21,.82,st.y));
        vec3 ray=normalize(direction);
        float r=length(ray-normalize(vec3(-1.,.244,.095)));
        city+=vec3(.32,.02,.067)*exp(-r*r*12.);
        if(r<.173) {
          float line=smoothstep(.085,.41,ray.y);
          float gap=smoothstep(.28*(1.-line),.31*(1.-line)+.015,fract(ray.y*45.));
          vec3 sun=mix(vec3(.94,.014,.18),vec3(1.6,.72,.085),line);
          city=mix(city,sun,gap*smoothstep(.077,.164,ray.y));
        }
        gl_FragColor = vec4(city,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  night.frustumCulled=false;
  night.renderOrder=999;
  night.name='Neon afterglow';
  scene.add(night);

  const time={value:0};
  const bay=new THREE.Mesh(new THREE.CircleGeometry(560,64).rotateX(-Math.PI/2), new THREE.ShaderMaterial({
    uniforms:{sky:{value:sky},time},
    vertexShader:`
      varying vec3 water;
      void main(){
        water = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: noise + `
      varying vec3 water;
      uniform sampler2D sky;
      uniform float time;
      void main(){
        vec3 ray=normalize(water-cameraPosition);
        float d=length(water-cameraPosition);
        float fade=smoothstep(35.,210.,d);
        vec2 ripple=vec2(water.z*.19+time*.56,water.x*.83-time*.74);
        float n=cityNoise(ripple);
        float a=atan(ray.z,-ray.x);
        float u=.5+fract(a*.159155)*3. + (n-.5)*.021;
        vec3 lights=texture2D(sky,vec2(u,.26-.24*ray.y + .092*n)).rgb;
        vec3 c=mix(vec3(.009,.008,.055),vec3(.023,.016,.08),n) + lights*(.14+.26*n*n);
        float warm=1.-smoothstep(.09,.28,abs(a-.095)+(n-.5)*.18);
        float bridge=1.-smoothstep(0.,25.,abs(water.x+136.+5.*n));
        c += (warm*vec3(.48,.085,.135)+bridge*vec3(.012,.21,.32))*n*n;
        gl_FragColor=vec4(mix(c,vec3(.056,.023,.129),fade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  bay.position.y=-8.8;
  bay.name='Mirror Bay';
  scene.add(bay);
  world.anim.push((dt,t)=>{ time.value=t; });
}

export function waterfront(scene,world,addBox) {
  world.updraft={ x:86.5,z:65.5 };
  const slab=(x,y,z,w,h,d,c)=>addBox(scene,world,x,y,z,w,h,d,c,{tex:'neonwall'});
  const p = new Parts();
  const cyan = new THREE.Color(0x3affff).multiplyScalar(2.25), pink = new THREE.Color(0xff2593).multiplyScalar(2);
  const dark = 0x0a112c;
  // Seawalls, with a separate physical mount behind each billboard.
  for (const s of [-1,1]) {
    slab(0,-4.11,s*65.4,176,10.38,2.8,0x2c3955);
    slab(86.42*s,-4.11,0,2.84,10.38,128,0x1d2433);
    const light = s>0 ? cyan : pink;
    for (const h of [.34,1.08]) {
      p.box(light,0,h,s*64.26,174,.078,.7);
      p.box(light,85.26*s,h,0,.7,.078,127.94);
    }
    for (let n=-80;n<82;n+=8) {
      p.box(dark,n,.82,64.26*s,.59,1.62,.86);
      p.box(cyan,n,1.61,64.26*s,.39,.13,.72);
    }
    for (let n=-60;n<61;n+=8) {
      p.box(dark,85.28*s,.83,n,.86,1.62,.59);
      p.box(pink,85.28*s,1.63,n,.72,.12,.39);
    }
  }
  for (const [x,z,w,h] of [[-40,-67,15.7,22],[40,-67,14,21],[0,67,18,21.5],[88,20,14,19.1]]) {
    const east = x === 88;
    slab(x,(h+1.08)/2,z,east?6:w,h-1.08,east?w:6,0x333261);
    p.box(pink,x,h+.09,z,east?6.35:w+.2,.18,east?w+.2:6.35);
  }

  // A suspended expressway leaves a broad stretch of open water to the west.
  const steel=0x282059, span=75;
  p.box(steel,-136,1,0,9,2,300);
  for (const side of [-1,1]) {
    const x = -136+side*4.35;
    p.box(side>0 ? cyan : pink,x,2.06,0,.22,.19,300);
    for (const z of [-span,span]) {
      p.box(steel,x,14,z,2.5,49,4.2);
      p.box(pink,x+1.29,19,z,.14,38,3.32);
      p.box(cyan,x,38.69,z,2.66,.29,4.33);
      if (side===1) for (const y of [8,26,36]) p.box(steel,-136,y,z,9,2.56,3.2);
    }
    for (let z=-150;z<150;z+=5) {
      const height = t => 6 + 31 * (Math.min(Math.abs(t),150-Math.abs(t))/span)**2;
      p.link(cyan,[x,height(z),z],[x,height(z+5),z+5],.134,.134,4);
      p.box(steel,x,1+height(z)/2,z,.15,height(z)-2,.15);
    }
  }
  const promenade=new THREE.Mesh(p.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  promenade.name='Mirror Bay causeway';
  promenade.material.onBeforeCompile = radialFog;
  scene.add(promenade);
  const traffic=new THREE.InstancedMesh(new THREE.BoxGeometry(.81,.29,3.4),new THREE.MeshBasicMaterial(),48);
  const matrix = new THREE.Matrix4();
  for (let i=0; i<traffic.count; ++i) traffic.setColorAt(i,i%2 ? new THREE.Color(3,.24,.41) : new THREE.Color(3.4,2.9,1.65));
  traffic.frustumCulled=false;
  traffic.name='Express lanes';
  traffic.material.onBeforeCompile = radialFog;
  scene.add(traffic);
  world.anim.push((dt,t)=>{
    for (let i=0; i<traffic.count; i++) {
      const dir=i%2 ? 1:-1;
      const z=((i*79.371 + t*(21+i%4))%300-150)*dir;
      traffic.setMatrixAt(i,matrix.makeTranslation(-136+dir*(i%4<2 ? 1.11:2.8),2.48,z));
    }
    traffic.instanceMatrix.needsUpdate=true;
  });
}
const noise = `
float cityHash(vec2 p) { return fract(sin(dot(mod(p,997.),vec2(12.9898,78.233)))*4375.5453); }
float cityNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(cityHash(i),cityHash(i+vec2(1,0)),f.x),mix(cityHash(i+vec2(0,1)),cityHash(i+1.),f.x),f.y);
}`;
const rooms = `
vec3 p=vCityPos; vec3 n=normalize(vCityNormal);
if(abs(n.y)<.5){
  vec2 wall=vec2(abs(n.x)>.5?p.z:p.x,p.y);
  vec2 tile=wall/vec2(3.15,2.8), st=fract(tile);
  float id=cityHash(floor(tile)+floor(dot(p.xz,n.xz))*1.71);
  float rim=smoothstep(.13,.16,st.x)*(1.-smoothstep(.83,.86,st.x))*smoothstep(.24,.28,st.y)*(1.-smoothstep(.79,.83,st.y));
  float slat=1.-.55*smoothstep(.012,.025,.04-abs(st.x-.49));
  float blind=.65+.35*smoothstep(.015,.06,fract(st.y*6.));
  vec3 tint=mix(vec3(.05,.40,.54),vec3(.97,.45,.17),step(.58,id));
  tint=mix(tint,vec3(.88,.15,.36),step(.89,id));
  diffuseColor.rgb=vec3(.018,.024,.049)+diffuseColor.rgb*.17+vec3(.018,.014,.029)*smoothstep(.80,.84,st.y);
  float curtain=.43+.57*smoothstep(.05,.58,abs(sin((st.x+.13*id)*9.4)));
  cityLight=rim*slat*blind*curtain*tint*(id>.64?.08+.42*id:.012);
  if(p.x>=-24.02 && p.x<=.02 && p.z>=-50.02 && p.z<=-25.98 && p.y<=20.01){
    diffuseColor.rgb=vec3(.068,.021,.071)+vec3(.018,.011,.024)*cityNoise(wall*.24);
    cityLight*=.07;
  }
} else {
  vec2 tile=p.xz/2.4, st=abs(fract(tile)-.5);
  float aa=max(fwidth(tile.x),fwidth(tile.y));
  float joint=(1.-smoothstep(.006,.012+aa,.5-max(st.x,st.y)))*(1.-smoothstep(.02,.12,aa));
  float puddle=cityNoise(p.xz*.43)*.74+.26*cityNoise(p.xz*vec2(.95,3.));
  float wet=smoothstep(.48,.78,puddle);
  float grain=cityHash(floor(tile));
  vec2 ray=reflect(normalize(vCityPos-cameraPosition),vec3(0,1,0)).xz;
  vec2 d=p.xz+2.2*ray+vec2(.43,.07)*(puddle-.5);
  float edge=abs(max(abs(d.x-32.),abs(d.y+35.))-12.35);
  float lamp=abs(max(abs(d.x+58.),abs(d.y-33.))-10.31);
  diffuseColor.rgb=(vec3(.042,.047,.073)+.078*diffuseColor.rgb)*(.61+.27*puddle+.18*grain)*(1.-.47*joint);
  cityLight=wet*(vec3(.012,.024,.056)+vec3(.02,.43,.54)/(1.+edge*edge*8.)
    +vec3(.48,.021,.31)/(1.+lamp*lamp*8.));
}`;
const street = `
vec2 p=vCityPos.xz;
float pools=cityNoise(p*vec2(.24,.60));
float ripple=cityNoise(p*vec2(1.7,9.0));
vec3 ray=reflect(normalize(vCityPos-cameraPosition),vec3(0,1,0));
vec2 r=ray.xz/max(.085,ray.y);
vec2 jitter=vec2(ripple-.5,pools-.5)*1.8;
vec2 a=(p+14.0*r+jitter-vec2(-12,-26))/vec2(11,3.8);
vec2 b=(p+5.0*r+jitter-vec2(.2,-33))/vec2(3.2,10.);
vec2 c=(p+7.0*r+jitter-vec2(-22,0))/vec2(26.,3.3);
vec2 grid = abs(fract((p+vec2(1.5*mod(floor(p.y/2.8),2.),0.))/vec2(3.,2.8)+.5)-.5);
float joint=smoothstep(.0,.014,min(grid.x,grid.y));
float wet=smoothstep(.20,.79,pools)*(.10+1.42*ripple*ripple)*(.55+.45*joint);
vec2 pad=(p+1.1*r+jitter*.36-vec2(4.,-13.))/vec2(2.2,1.5);

diffuseColor.rgb=vec3(.024,.032,.060)*(.32+.48*pools+.14*ripple)*(.62+.38*joint);
cityLight=wet*(vec3(.015,.64,.85)/(1.+dot(pad,pad))+vec3(.95,.028,.23)/(1.+dot(a,a))+vec3(.19,.25,.95)/(1.+dot(b,b))+vec3(.015,.52,.67)/(1.+dot(c,c)));
`;

export function citySurface(kind, options={}) {
  const {tex, repeat, ...props} = options;
  const m=new THREE.MeshStandardMaterial({color:0xffffff, roughness:kind==='road'?.48:.8, ...props});
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vCityPos, vCityNormal;\n'+s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCityPos=(modelMatrix*vec4(transformed,1.)).xyz; vCityNormal=mat3(modelMatrix)*normal;');
    s.fragmentShader='varying vec3 vCityPos, vCityNormal;\n'+noise+'\n'+s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nvec3 cityLight=vec3(0.);\n'+(kind==='road'?street:rooms)).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=cityLight;');
  };
  m.customProgramCacheKey=()=>'neon-city-'+kind;
  return m;
}

const signs = new Map();
function marquee(blade) {
  if(signs.has(blade)) return signs.get(blade);
  const c=document.createElement('canvas'); c.width=blade?192:1024; c.height=blade?896:256;
  const g=c.getContext('2d'), w=c.width,h=c.height;
  const gradient=g.createLinearGradient(0,0,w,h); gradient.addColorStop(0,'#312039'); gradient.addColorStop(.46,'#120e24'); gradient.addColorStop(1,'#49253d');
  g.fillStyle=gradient;g.fillRect(0,0,w,h);
  for (const [k,color] of [[5,'#5c9fa8'],[12,'#ff8bbd'],[21,'#8d4565']]) {
    g.strokeStyle=color;g.lineWidth=k===12?3:2;g.strokeRect(k,k,w-2*k,h-2*k);
  }
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  const letters=(txt,x,y,size)=>{
    g.font='italic 900 '+size+'px Arial, sans-serif';g.shadowColor='#ff247f';g.shadowBlur=17;
    g.strokeStyle='#ff498b';g.lineWidth=7;g.strokeText(txt,x,y);g.shadowBlur=0;
    g.fillStyle='#793253';g.fillText(txt,x,y);g.lineWidth=1.8;g.strokeStyle='#fff0de';g.strokeText(txt,x,y);
  };
  if(blade) Array.from('ARCADE').forEach((s,i)=>letters(s,w/2,99+i*137,115));
  else {
    for (const side of [-1,1]) for(let j=0;j<3;j++) {
      g.fillStyle=j===1?'#ffabc8':'#4ababc';g.fillRect(w/2+side*403-(side===1?0:64),119+j*10,64-j*8,3);
    }
    g.fillStyle='#79e9e2';g.font='bold 26px Arial';g.fillText('M I D N I G H T',w/2,49);
    letters('ARCADE',w/2,153,153);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  const m=new THREE.MeshBasicMaterial({map:t,toneMapped:false});signs.set(blade,m);return m;
}

export function arcadeFront(scene) {
  const batch=new EnvironmentBatch(scene);
  const panel=new THREE.MeshBasicMaterial({map:texture('neon-prize-windows')});
  const ink=new THREE.MeshStandardMaterial({color:0x322638,metalness:.35,roughness:.45});
  const pink=new THREE.MeshBasicMaterial({color:0xff87b5,toneMapped:false});
  const mint=new THREE.MeshBasicMaterial({color:0x71cfcc,toneMapped:false});
  function face(x,y,z,w,h,yaw,material,tile) {
    const g=new THREE.PlaneGeometry(w,h);
    if(tile!==undefined) {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setX(i,(tile+.006+.988*uv.getX(i))/3);
    }
    g.rotateY(yaw);g.translate(x,y,z);batch.add(g,material);
  }
  function display(x,y,z,w,h,yaw,tile) {
    batch.box(x,y,z,w+.15,h+.17,.09,ink,yaw);
    face(x+Math.sin(yaw)*.06,y,z+Math.cos(yaw)*.06,w,h,yaw,panel,tile);
  }
  batch.box(-12,12.14,-25.82,20.6,3.55,.32,ink);
  face(-12,12.14,-25.64,20.4,3.48,0,marquee(false));
  batch.box(.58,11.5,-28.4,.99,12.5,2.48,ink);
  face(1.09,11.5,-28.4,2.43,12.38,Math.PI/2,marquee(true));
  for(const [y,m] of [[4.35,mint],[4.58,pink],[14.48,mint],[17.58,pink],[17.84,mint],[19.60,pink]]) {
    batch.box(-12,y,-25.87,24,.085,.22,m);
    batch.box(.13,y,-38,.22,.085,24,m);
  }
  // Ribbon windows flank the actual sniper opening.
  for(const x of [-20,-4]) {
    display(x,7.96,-25.90,7.65,2.03,0,2);
    for(const dx of [-2,0,2]) batch.box(x+dx,7.96,-25.78,.07,2.12,.1,ink);
  }
  for(const z of [-30,-38,-46]){
    display(.06,7.96,z,7.70,2.03,Math.PI/2,2);
    for(const dz of [-2,0,2])batch.box(.15,7.96,z+dz,.09,2.12,.07,ink);
  }
  for(const x of [-1,.8,2.6,4.4])batch.box(x,11.38,-20,.07,.03,5.6,pink);
  for(const x of [-23.66,-.34])for(const dx of [-.13,.13])batch.box(x+dx,16.8,-25.85,.095,5.24,.16,mint);
  for(const [x,w,t] of [[-22,3.45,0],[-12,6.9,1],[-2,3.45,0]]) display(x,2.17,-25.92,w,3.38,0,t);
  for(const [z,t] of [[-30.8,0],[-36.8,1],[-47.0,1]])display(.06,2.24,z,4.9,3.65,Math.PI/2,t);
  for(const x of [24,32,40])display(x,3.0,-21.93,7.0,4.9,0,2);
  for(const [x,t] of [[-23,0],[-12,2],[-1,1]])display(x,2.0,21.93,x===-12?7:4.2,3.15,Math.PI,t);
  for(const [x,z,t] of [[-26,5,1],[28,-14,0],[42,13,2],[-65,12,1]])display(x,.72,z+1.06,6.6,1.12,0,t);
  batch.flush('neon-shopfronts');
}

export function palmFeather(curve,angle,scale){
  const pts=[], side=new THREE.Vector3(-Math.sin(angle),0,Math.cos(angle));
  const tri=(a,b,c)=>pts.push(...a.toArray(),...b.toArray(),...c.toArray());
  for(let i=0;i<11;i++){
    const t=i/11, a=curve.getPoint(t), b=curve.getPoint((i+1)/11);
    for(const sign of [-1,1]){
      const width=(.12+.46*Math.sin(Math.PI*(.10+.87*t)))*scale;
      const tip=curve.getPoint(Math.min(1,t+.18)).addScaledVector(side,sign*width);tip.y-=width*.6;
      tri(a,b,tip);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.computeVertexNormals();return g;
}
