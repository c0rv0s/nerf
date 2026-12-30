import * as THREE from 'three';
import { Relief } from './relief.js';
import { pi, noise, painted, sides, V } from './arena-kit.js';
import { runsX, runsZ, runHeight, snowHeight, onPiste } from './powder-slope.js';

export const navy=0x14244d, steel=0x365580, snow=0xd6edff, cyan=0x56eaff;
export const cherry=0xe31d57, amber=0xffb735, lamp=0xffdd81, gold=0xff782d, spruce=0x0e3454;

function aurora({scene,world}) {
  const rnd=noise(300);
  const stars=painted(2048,1024,(g,w,h)=>{
    g.fillStyle='#000';g.fillRect(0,0,w,h);
    for(let i=0;i<5400;i++) {
      const x=w*rnd(),y=h*rnd()*.48,r=.29+1.37*rnd()**10;
      g.globalAlpha=.23+rnd()*.74;
      g.fillStyle=i%4?'#d5f7ff':'#ffd7f4';
      g.beginPath();g.arc(x,y,r,0,pi*2);g.fill();
      if(r>1.29) {
        g.globalAlpha=.34;
        g.fillRect(x-.4,y-3.1,.8,6.2);g.fillRect(x-3,y-.4,6,.8);
      }
    }
  });
  const t={value:0};
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:{stars:{value:stars},night:t,surge:world.crowdEnergy},
    vertexShader:`varying vec3 viewDir; varying vec2 skyUV;
    void main() {
      viewDir=position; skyUV=uv;
      vec4 projected=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position=projected.xyww;
    }`,
    fragmentShader:`uniform sampler2D stars; uniform float night,surge;
    varying vec3 viewDir; varying vec2 skyUV;
    float lights(float a,float y,float h,float shift) {
      float line=h+.087*sin(a*4.+night+shift)+.052*sin(7.*a-2.*night)+.029*sin(12.*a+night*1.33);
      float d=y-line;
      float ray=.78+.18*sin(a*96.+sin(67.*a)+night)+.11*sin(172.*a+night*5.);
      return smoothstep(-.065,.025,d)*exp(-max(0.,d)*9.8)*ray;
    }
    void main() {
      vec3 v=normalize(viewDir);
      float h=clamp(v.y,0.,1.);
      float a=atan(v.x,v.z);
      float angle=a+sin(a*3.+night)*.36+.17*h+.034*sin(a*13.-night);
      vec3 sky=mix(vec3(.145,.294,.77),vec3(.003,.008,.076),smoothstep(.0,.44,h));
      sky+=vec3(.54,.15,.22)*exp(-abs(h-.042)*10.)*pow(.5+.5*v.x,2.);
      sky+=vec3(.012,.018,.132)*sin(angle*4.+.5)*.5;
      float glow=lights(angle,h,.31,0.)*(.62+.28*sin(a*2.+night));
      float veil=lights(angle+.31,h,.51,1.7)*(.55+.32*cos(a*3.+night));
      sky+=vec3(.003,.86,.42)*glow+mix(vec3(.06,.82,.7),vec3(.33,.04,.87),smoothstep(.41,.78,h))*veil;
      sky+=surge*(glow*vec3(.05,.3,.6)+veil*vec3(.92,.075,.59));
      sky+=texture2D(stars,skyUV).rgb*1.39*smoothstep(.05,.23,h);
      float r=distance(v,normalize(vec3(-.65,.57,-1.)));
      sky+=vec3(.68,.88,1.4)*(.065/(.03+pow(r*3.,2.))+1.-smoothstep(.039,.042,r));
      gl_FragColor=vec4(sky,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(460,64,40),material);
  sky.frustumCulled=false;sky.renderOrder=-10;sky.name='Aurora borealis';scene.add(sky);
  world.anim.push((dt,time)=>{t.value=time*.089;});
}

function mountains(scene) {
  const ridge=new Relief(),rnd=noise(451);
  const color=new THREE.Color(),normal=V(),a=V(),b=V(),sun=V(-.87,.28,.17).normalize();
  // Fold several independent ridges around the valley. Warm alpenglow only catches the crests.
  for(const [layer,radius,base,scale] of [[0,348,27,107],[1,224,8,79],[2,149,-11,55],[3,119,-22,43]]) {
    const count=240,rows=[];
    const peak=t=>.51+.17*Math.sin(7*t+layer*8)+.18*Math.sin(12*t+layer*6)+.13*Math.sin(19*t+layer*.8)+.11*Math.sin(37*t)+.18*(Math.cos(4*t)**8);
    for(let j=0;j<=8;j++) {
      const row=[];
      for(let i=0;i<count;i++) {
        const theta=pi*2*i/count, f=j/8;
        const offset=(1-f)*(.049*Math.sin(theta*14+layer)+.008*(rnd()-.5));
        const r=radius-(1-f)*(.23*radius)+Math.sin(i*1.6+layer)*6+rnd()*4;
        const y=base-26+f*(peak(theta)*scale+23)+(rnd()-.5)*(j===8?8:4.3);
        row.push([r*Math.sin(theta+offset),y,r*Math.cos(theta+offset)]);
      }
      rows.push(row);
    }
    function triangle(p,q,r,i,j) {
      a.fromArray(q).sub(b.fromArray(p));b.fromArray(r).sub(normal.fromArray(p));normal.crossVectors(a,b).normalize();
      const facing=normal.dot(sun);
      const depth=(p[1]+q[1]+r[1])/3;
      const cap=normal.y>.52-rnd()*.16 || j>6+rnd()*.6;
      const t=THREE.MathUtils.clamp(.26+facing*.62,0,1);
      color.setHex(cap?0x6184be:0x1e3563).lerp(new THREE.Color(cap?0xddecff:0x909cc7),t);
      if(facing>.42 && depth>44)color.lerp(new THREE.Color(0xff9d98),Math.min(.85,(depth-44)*.044)*facing);
      color.lerp(new THREE.Color(0x657fc5),.12+(3-layer)*.15);
      if(j<3)color.multiplyScalar(.67+j*.08);
      ridge.face(color,p,q,r);
    }
    for(let i=0;i<count;i++)for(let j=0;j<8;j++){
      const k=(i+1)%count,p=rows[j][i],q=rows[j][k],r=rows[j+1][k],s=rows[j+1][i];
      triangle(p,r,q,i,j);triangle(p,s,r,i,j);
    }
  }
  ridge.mount(scene,'Alpenglow',new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}));
}

function lakeIce() {
  const rnd=noise(332);
  return painted(768,768,(g,w,h)=>{
    g.fillStyle='#000';g.fillRect(0,0,w,h);
    function crack(x,y,angle,n) {
      const width=.31+n*.14;
      g.strokeStyle=n>6?'#adefff':'#439ebb';
      g.lineWidth=width;
      g.shadowColor='#00e5ff';g.shadowBlur=width*2;
      for(let i=0;i<n;i++){
        const turn=angle+(rnd()-.5)*1.16,d=8+rnd()*34;
        g.beginPath();g.moveTo(x,y);
        x+=Math.cos(turn)*d;y+=Math.sin(turn)*d;
        g.lineTo(x,y);g.stroke();
        if(n>5&&rnd()<.23)crack(x,y,turn+1.32,4);
      }
    }
    for(let i=0;i<18;i++)crack(rnd()*w,rnd()*h,rnd()*2*pi,6+Math.floor(rnd()*10));
    for(let i=0;i<3700;i++) {
      const s=rnd()*1.6;
      g.fillStyle=i%13?'#214070':'#97cacc';g.fillRect(rnd()*w,rnd()*h,s,s);
    }
  });
}

function pisteMaterial() {
  const m=new THREE.MeshStandardMaterial({color:0xf7fbff,map:lakeIce(),roughness:.73,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vSnow;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSnow=position;');
    s.fragmentShader='varying vec3 vSnow;\n'+s.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vSnow.xz;
      vec3 veins=vec3(0.);
      vec2 a=abs(p);
      float pipe=smoothstep(6.,13.,a.x)*(1.-smoothstep(14.,15.,a.x))*smoothstep(7.,18.,a.y)*(1.-smoothstep(37.,52.,a.y));
      float ridge=sin(8.*p.x+.037*p.y*p.y+sin(p.x)*3.)*.045+sin(2.*p.x+.081*p.y)*.042;
      float grain=fract(52.982*fract(dot(floor(vSnow.xz*68.),vec2(.068,.006))));
      float roll=sin(p.y*.64+p.x*.31+sin(p.x*.77));
      float cut=cos(a.x*5.+sin(p.y*.27)+.4*sin(a.x*17.+p.y*.6));
      vec3 ice=mix(vec3(.067,.241,.636),vec3(.56,.79,1.),.19+.11*roll+.13*cut+.48*smoothstep(10.7,14.,a.x));
      diffuseColor.rgb=mix(vec3(.45,.6,.93),ice,pipe)*(1.+ridge+.082*grain);
      float track=abs(p.x-3.6*sin(p.y*.108));
      float distanceXZ=length(p-cameraPosition.xz);
      float groove=1.-smoothstep(.001,.048,abs(track-.38));
      float rib=sin(p.x*25.+sin(p.y*.13)*1.6);
      diffuseColor.rgb*=.91+.075*sin(p.x*.47+p.y*.17+roll)+.035*rib*(1.-smoothstep(7.,25.,distanceXZ));
      diffuseColor.rgb*=1.-.28*groove*(1.-smoothstep(10.,28.,distanceXZ));
      diffuseColor.rgb*=1.-.23*exp(-abs(a.x-6.5)*.64)*smoothstep(8.,14.,a.y);
      if(a.y<44. && a.y>12. && abs(a.x-13.5)<.095) diffuseColor.rgb=vec3(.021,.193,.67);
      if(a.y<50. && a.y>9. && abs(a.x-5.)<.12 && mod(p.y,4.)<2.) diffuseColor.rgb=vec3(.075,.308,.74);
      float turn=abs(a.x-11.62);
      float mark=mod(p.y+turn*.98,18.);
      if(turn<1.52 && a.y>14. && a.y<42. && mark<5.6 && mod(mark,2.)<1.02)
        diffuseColor.rgb=vec3(.93,.017,.21);
      float shelter=smoothstep(27.,32.,a.x)*(1.-smoothstep(16.,21.,a.y));
      diffuseColor.rgb*=mix(vec3(1.),p.x>0.?vec3(.17,.42,.76):vec3(.16,.072,.09),shelter);
      if(p.x>27. && a.y<21.) {
        vec2 q=(p-vec2(27.,-21.))/vec2(34.,42.);
        veins=texture2D(map,q).rgb*shelter;
        float shine=.5+.5*sin(p.y*2.13+sin(p.x*.5)+sin(p.y*3.61)*.53);
        vec3 shelf=mix(vec3(.014,.062,.22),vec3(.03,.22,.36),shine*.53+.1*roll);
        diffuseColor.rgb=mix(diffuseColor.rgb,shelf,shelter);
      }
      if(p.x<-30. && a.y<16.73) {
        float board=floor(p.y*1.64);
        float plank=.74+.13*sin(board*98.12)+.075*sin(p.y*36.+sin(p.x*2.8)+cos(p.y*81.+p.x*.7));
        float seam=max(step(.965,fract(p.y*1.64)),step(.995,fract((p.x+board*2.3)/7.5)));
        diffuseColor.rgb=vec3(.42,.14,.046)*plank*(1.-.41*min(1.,seam));
      }
      float lip=1.-smoothstep(0.,.54,abs(a.x-14.5));
      diffuseColor.rgb+=vec3(.13,.28,.3)*lip*pipe;
      diffuseColor.rgb*=1.-.13*exp(-abs(a.x-15.)*.66);
      float inside=1.-smoothstep(48.,63.,a.x);
      diffuseColor.rgb*=.69+.31*inside;
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=mix(vec3(.008,.019,.046),vec3(.011,.025,.082),pipe)+.28*step(.987,grain)*max(0.,roll)*diffuseColor.rgb;
      float door=max(abs(p.x+44.)/8.,abs(a.y-16.)/12.);
      totalEmissiveRadiance+=vec3(.46,.16,.023)*(1.-smoothstep(0.,1.,door));
      totalEmissiveRadiance+=veins*.52;`);
  };
  return m;
}

export function snowfield(park,kit) {
  const {world,scene,body}=park;
  const grid=new Relief(),last=runsZ.length-1,end=runsX.length-1;
  const v=(i,j)=>{
    const x=runsX[i],z=runsZ[j];
    return [x,snowHeight(x,z),z];
  };
  const lower=p=>[p[0],-12,p[2]];
  const wall=(p,q)=>grid.face(snow,p,lower(p),lower(q),q);
  for(let j=0;j<last;j++)for(let i=0;i<end;i++) {
    const a=v(i,j),b=v(i,j+1),c=v(i+1,j+1),d=v(i+1,j);
    grid.face(snow,a,b,c,d);
    if(i===0)wall(a,b);
    if(i===end-1)wall(c,d);
    if(j===0)wall(d,a);
    if(j===last-1)wall(b,c);
  }
  grid.face(snow,lower(v(0,0)),lower(v(end,0)),lower(v(end,last)),lower(v(0,last)));
  const mesh=grid.mount(scene,'Competition snow',pisteMaterial());
  const field=kit.triangleMeshColliderFromMesh(mesh,mesh.name,true);
  field.heightAt=snowHeight;
  world.colliders.push(field);
  for(const s of sides) {
    body(s*61.05,20,0,2,92,154);
    body(0,20,77.04*s,122,92,2);
  }
}

function fir(m,x,y,z,height,rnd,near=false) {
  const p=m.at(x,y,z,rnd()*pi,0,0,height/10);
  if(near)p.drum(0x412e41,.37,.2,5,6);
  const n=near?9:6;
  for(let j=0;j<(near?5:3);j++){
    const t=j/(near?5:3),radius=(1-.74*t)*2.49,h=.87+t*8.39;
    const tier=p.at(0,h,0,j*1.67);
    const tips=[];
    for(let i=0;i<n;i++) {
      const a=i*pi*2/n,r=radius*(.74+.32*rnd());
      tips.push([r*Math.cos(a),rnd()*.5,r*Math.sin(a)]);
    }
    for(let i=0;i<n;i++) {
      const a=tips[i],b=tips[(i+1)%n],top=[0,3.6-.7*t,0];
      const u=[a[0]*.96,a[1]+.31+rnd()*.3,a[2]*.96],v=[b[0]*.96,b[1]+.43,b[2]*.96];
      tier.face(i%2?0x153461:0x163453,a,b,v,u);
      tier.face((i+j)%3?0xaccbf2:0xe2f5ff,u,v,top);
      if(near)tier.face(0x334b72,[0,.16,0],b,a);
    }
  }
}

export function pine(park,x,z,h) {
  const y=snowHeight(x,z);
  fir(park.solid,x,y-.44,z,h,noise(x*791+z*401),true);
  park.body(x,y+h*.33,z,h*.128,h*.71,h*.128);
  park.pool(x,y+.045,z,h*.99,h*.78,0);
}

function treeline({scene,solid:m}) {
  const rnd=noise(203);
  const back=new Relief();
  for(const s of sides) {
    for(let j=0;j<3;j++)for(let i=-11;i<11;i++) {
      const z=i*8.7+rnd()*3.6,x=s*(64+j*11+rnd()*6);
      const h=runHeight(z)-2.3+j*3;
      fir(back,x,h-2,z,6+rnd()*11,rnd);
    }
    for(let i=-10;i<=10;i++) {
      const z=s*(80+rnd()*13);
      fir(back,i*6+rnd()*4,runHeight(z)-2.3,z,8+rnd()*12,rnd);
    }
    for(let i=-9;i<=9;i++) {
      const x=s*(63.2+rnd()*2.9),z=i*8.5;
      const y=snowHeight(s*59,z);
      m.at(x,y-6.1,z,rnd()).turn([[5.86,0,0x344c7c],[4.15,6.42,0x6f9bd3],[3.51,7.52,snow],[0,8.03+rnd()*2.64]],7);
    }
    for(const z of [76.16*s]) {
      m.box(navy,0,runHeight(z)+.74,z,120.5,1.52,.28);
      m.box(snow,0,runHeight(z)+1.58,z,120.61,.31,.49);
    }
    for(let i=-7;i<=7;i++){
      m.at(i*8.65,runHeight(s*77)-6,s*86.5,rnd()).turn([[8,0,steel],[6.9,5,snow],[5,6.3,snow],[0,7.24+rnd()*3]],7);
    }
  }
  back.mount(scene,'Tree line',new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
}

function flurries({scene,world}) {
  const rnd=noise(412),n=1800,geo=new THREE.BufferGeometry();
  const p=[];
  for(let i=0;i<n;i++)p.push((rnd()-.5)*157,rnd()*64,(rnd()-.5)*182);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  const mat=new THREE.PointsMaterial({color:0xecffff,size:.077,transparent:true,opacity:.79,depthWrite:false});
  const clock={value:0};
  mat.onBeforeCompile=s=>{
    s.uniforms.drift=clock;
    s.vertexShader='uniform float drift;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.y=mod(position.y-drift*(2.+.7*cos(position.z)),64.);
      transformed.x+=2.6*sin(position.z+drift*.38)+1.3*sin(drift*.7+position.x);
      if(abs(transformed.x)>27. && abs(transformed.z)<19. && transformed.y<30.) transformed.y+=36.;`);
  };
  const flakes=new THREE.Points(geo,mat);
  flakes.frustumCulled=false;flakes.name='Snowfall';scene.add(flakes);
  world.anim.push((dt,t)=>clock.value=t);
}

// Follow the snow behind each skier, including the halfpipe walls.
function skiSpray({scene,world}) {
  const points=new THREE.BufferAttribute(new Float32Array(32*16*3),3);
  points.setUsage(THREE.DynamicDrawUsage);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',points);
  const map=painted(32,32,g=>{
    const falloff=g.createRadialGradient(16,16,0,16,16,16);
    falloff.addColorStop(0,'white');
    falloff.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=falloff;
    g.fillRect(0,0,32,32);
  });
  const spray=new THREE.Points(geometry,new THREE.PointsMaterial({
    map,size:.21,transparent:true,depthWrite:false,opacity:.74,toneMapped:false,
  }));
  spray.name='Ski spray';
  world.skiSpray=spray;
  spray.frustumCulled=false;
  spray.visible=false;
  scene.add(spray);
  world.anim.push((dt,t,characters)=>{
    let n=0;
    for(const ch of characters) {
      if(!ch.alive || !ch.grounded || ch.grind || ch.grinding || !onPiste(ch))continue;
      const v=ch.snapshotVel || ch.vel;
      const speed=Math.hypot(v.x,v.z);
      if(speed<5)continue;
      const dx=v.x/speed,dz=v.z/speed;
      const amount=Math.min(1,(speed-5)/16+Math.abs(ch.mesh?.runner?.bank || 0));
      for(let i=0;i<Math.ceil(32*amount) && n<points.count;i++) {
        const age=(t*4+i*.618)%1;
        const across=(i%2?1:-1)*(.2+age*amount*(.17+(i%5)*.11));
        const back=.48+age*speed*.092;
        const x=ch.pos.x-dx*back+dz*across,z=ch.pos.z-dz*back-dx*across;
        const rise=age*(1-age)*amount*(.76+(i%7)*.26);
        points.setXYZ(n++,x,snowHeight(x,z)+rise,z);
      }
    }
    spray.visible=n>0;
    geometry.setDrawRange(0,n);
    if(n)points.needsUpdate=true;
  });
}

export function winterNight(park) {
  aurora(park);mountains(park.scene);treeline(park);flurries(park);skiSpray(park);
}
