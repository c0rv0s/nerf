import * as THREE from 'three';
import { painted, noise, pi, sides } from './arena-kit.js';

export const ink=0x231d42, cream=0xf4cbbe, gold=0xe3a464, plum=0x81416a;
export const pink=0xff459e, mint=0x40f7f0, ice=0xc4faff, sun=0xffdb88;

export function logo(title,fg,bg,style='bold') {
  return (g,w,h)=>{
    if(bg) {
      const band=g.createLinearGradient(0,0,0,h);
      band.addColorStop(0,bg);band.addColorStop(.55,bg);band.addColorStop(1,'#17122e');
      g.fillStyle=band;g.fillRect(0,0,w,h);
    }
    g.textAlign='center';g.textBaseline='middle';
    const neon=style==='neon';
    const fonts={neon:'italic 900 132px sans-serif',bold:'900 144px sans-serif',sport:'italic 900 144px sans-serif',
      film:'bold 132px Georgia,serif',pixel:'bold 142px monospace',script:'italic bold 146px Georgia,serif'};
    g.font=fonts[style];
    const n=Math.min(1,(w-42)/g.measureText(title).width);
    g.translate(w/2,h*.54);g.scale(n,1);
    g.fillStyle=fg;
    g.shadowColor=fg;
    g.shadowBlur=neon?26:11;
    g.fillText(title,0,0);
    g.shadowBlur=neon?10:0;
    if(neon) {
      g.strokeStyle='white';g.lineWidth=3/n;g.lineJoin='round';
      g.strokeText(title,0,0);
      g.fillStyle='#351440';g.fillText(title,0,0);
    } else g.fillText(title,0,0);
  };
}

// One static capture for all floors. Box-project the court for parallax while skating.
export function terrazzo(scene,world) {
  const reflection={value:null};
  let target;
  world.beforeRender=({renderer})=>{
    if(target || !renderer || renderer.xr.isPresenting)return;
    const room=new THREE.Scene();
    room.background=scene.background;
    room.environment=scene.environment;
    room.environmentIntensity=scene.environmentIntensity;
    const include=new Set(['Mall twilight','afterhours architecture','afterhours lights','Screen prints',
      'Breakaway screen','Channel 97','afterhours glass']);
    for(const item of scene.children) {
      if(include.has(item.name)||item.isLight)room.add(item.clone(false));
    }
    target=new THREE.WebGLCubeRenderTarget(384,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
    const cube=new THREE.CubeCamera(.2,350,target);
    cube.position.set(0,6.28,0);
    cube.update(renderer,room);
    reflection.value=target.texture;
  };
  const rnd=noise(1997);
  const flecks=painted(512,512,g=>{
    g.fillStyle='#a8a2b4'; g.fillRect(0,0,512,512);
    for(let i=0;i<34000;i++) {
      g.fillStyle=['#7f728d','#cdb7bc','#fef9ee','#bda1ad','#5a5065'][i%5];
      const x=rnd()*512,y=rnd()*512,r=rnd()**6*2.25+.2;
      g.fillRect(x,y,r*1.4,r);
    }
  });
  flecks.wrapS=flecks.wrapT=THREE.RepeatWrapping;
  world.dispose=()=>{target?.dispose();flecks.dispose();};
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.075});
  m.onBeforeCompile=s=>{
    s.uniforms.flecks={value:flecks};
    s.uniforms.court=reflection;
    s.vertexShader='varying vec3 vMall;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvMall=position;');
    s.fragmentShader='varying vec3 vMall; uniform sampler2D flecks; uniform samplerCube court;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 bounce=vec3(0.);
      if(abs(vMall.y-7.*floor(vMall.y/7.+.5))<.01) {
        vec2 p=vMall.xz;
        vec2 st=p*.5;
        vec2 seam=abs(fract(st)-.5);
        float edge=max(seam.x,seam.y);
        float dark=mod(floor(st.x)+floor(st.y),2.);
        vec3 grit=texture2D(flecks,p*.24).rgb;
        vec3 stone=mix(vec3(.65,.47,.53),vec3(.022,.015,.046),dark);
        float r=length(p);
        if(vMall.y<1.) {
          if(abs(r-6.)<1.4) stone=abs(r-6.)<.8?vec3(.05,.4,.44):vec3(.72,.14,.33);
          if(abs(r-6.)<.065||abs(abs(r-6.)-1.41)<.05)stone=vec3(.93,.66,.37);
          if(abs(p.x)>28. && abs(p.y)<20.1) {
            vec2 wave=sin(3.14*p+2.*sin(p.yx));
            stone=vec3(.032,.022,.068)+smoothstep(.94,.99,wave.x*wave.y)*vec3(.29,.038,.23);
            if(p.x>28.)stone=vec3(.215,.012,.043)+.048*wave.x*wave.y;
          }
        } else if(abs(p.x)>30.||abs(p.y)>30.) {
          stone=mix(vec3(.14,.09,.21),vec3(.45,.26,.36),dark);
        }
        diffuseColor.rgb=stone*(.73+.62*grit);
        diffuseColor.rgb*=1.-.54*smoothstep(.49,.498,edge);
        vec3 ray=normalize(vMall-cameraPosition);
        ray.y=max(-ray.y,.06);
        vec3 bounds=vec3(24.,25.,27.)+vec3(.7,0.,.7)*vMall.y;
        vec3 hit=(sign(ray)*bounds-vMall)/(ray+vec3(.00001));
        vec3 samplePos=vMall+ray*min(hit.x,min(hit.y,hit.z))-vec3(0.,6.28,0.);
        float blur=1.05+grit.g*1.25+ray.y*.78;
        vec3 reflected=textureLod(court,samplePos,blur).rgb;
        float fade=1.-smoothstep(0.,8.,max(abs(p.x)-20.,abs(p.y)-22.));
        bounce=reflected*(.088+.198*pow(1.-ray.y,2.))*(.63+.93*grit)*fade;
        float rim=min(abs(abs(p.x)-20.),abs(abs(p.y)-21.));
        bounce+=vec3(.48,.043,.28)*(.11/(.95+rim*rim));
        diffuseColor.rgb*=.85+.15*smoothstep(.28,3.5,min(52.-abs(p.x),42.-abs(p.y)));
      } else {
        vec2 p=vMall.xz;
        vec3 tile=vec3(.39,.24,.35);
        if(abs(p.x)>28. && abs(p.y)<20.1)tile=p.x<0.?vec3(.046,.017,.099):vec3(.159,.014,.049);
        vec2 seam=abs(fract(p*.25)-.5);
        diffuseColor.rgb=tile*(1.-.42*smoothstep(.49,.5,max(seam.x,seam.y)));
      }`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=bounce;');
  };
  return ()=>m;
}

function evening(park) {
  const rnd=noise(506);
  const map=painted(1536,768,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h);
    for(const [v,c] of [[0,'#090933'],[.22,'#25216b'],[.34,'#58459e'],[.44,'#cf5c9a'],[.51,'#ffad82'],[1,'#ea67ab']])sky.addColorStop(v,c);
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<1350;i++) {
      const r=rnd()**5*1.75+.35;
      g.fillStyle='rgba(236,246,255,'+rnd()+')';
      g.fillRect(rnd()*w,rnd()*h*.43,r,r);
    }
    for(let i=0;i<140;i++) {
      g.fillStyle='rgba(255,144,196,.08)';
      g.beginPath();g.ellipse(rnd()*w,230+rnd()*130,rnd()*120,1+rnd()*4,-.038,0,pi*2);g.fill();
    }
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(260,48,24),
    new THREE.MeshBasicMaterial({side:THREE.BackSide,map,fog:false,depthWrite:false,toneMapped:false}));
  dome.name='Mall twilight';dome.renderOrder=-5;
  park.scene.add(dome);
}

export function skylight(park) {
  const {solid:m,lit:l,glass,pool,body}=park;
  evening(park);
  // The barrel springs from the third floor shop soffits.
  const n=24;
  const arc=(i,z,offset=0)=>[-(25.5+offset)*Math.cos(i*pi/n),22+(12+offset)*Math.sin(i*pi/n),z];
  for(let i=0;i<n;i++) {
    glass.face(i%4<2?0x6d91ff:0xb3c4ff,arc(i,-30),arc(i+1,-30),arc(i+1,30),arc(i,30));
    m.rod(ink,arc(i,-30),arc(i,30),.107,.107,5);
    if(i%6===3)l.rod(i===3||i===21?pink:0x9993ff,arc(i,-30,-.16),arc(i,30,-.16),.068);
  }
  for(let j=-5;j<=5;j++) {
    const z=j*6;
    for(let i=0;i<n;i++){
      const a=arc(i,z,-.08),b=arc(i+1,z,-.08);
      m.rod(0x43325d,a,b,.24,.24,6);
      if(j%3===0)l.rod(pink,arc(i,z,-.35),arc(i+1,z,-.35),.065);
    }
    if(Math.abs(j)===5)for(let i=1;i<n;i++) {
      const a=arc(i,z);
      if(i%2===0)m.rod(ink,[a[0],21.94,z],a,.135);
      glass.face(0x5755ac,[a[0],22,z],a,arc(i+1,z),[arc(i+1,z)[0],22,z]);
    }
  }
  for(const s of sides) {
    m.box(0x724872,38.8*s,22.4,0,26.6,.86,84);
    m.box(0x724872,0,22.4,36*s,51,.86,12);
    m.box(cream,25.66*s,21.65,0,1.2,.74,60.4);
    l.box(pink,25.01*s,21.62,0,.16,.23,60.22);
    m.box(cream,0,21.65,30.45*s,49.99,.74,1.1);
    l.box(mint,0,21.62,29.855*s,49.62,.23,.15);
    for(const x of [-45,-35,-25,-15,-5,5,15,25,35,45])for(const y of [6.27,13.27,21.91]){
      if(y<7&&Math.abs(x)<6)continue;
      for(const z of [31,38]) {
        l.at(x,y,z*s).drum(sun,.52,.6,.085,12);
        pool(x,y-.095,z*s,5,5,0xd6734e,0,pi/2);
      }
    }
    for(const z of [-18,-12,-6,0,6,12,18])for(const [x,y] of [[24,6.27],[27,13.27],[34,21.91]]){
      l.at(s*x,y,z).drum(sun,.45,.53,.09);
      pool(s*x,y-.09,z,4,4,0xcd6359,0,pi/2);
    }
  }
  body(0,34.2,0,104,.5,84);
}

export function column(park,x,z,h=22) {
  const {solid,lit,body,pool}=park;
  const m=solid.at(x,0,z);
  body(x,h/2,z,1.25,h,1.25);
  pool(x,.027,z,4.2,4.2,0);
  m.turn([[0,.01,ink],[1,.01,plum],[1,.31,gold],[.88,.44,cream],[.74,.59,cream],
    [.71,h-.9,gold],[.87,h-.67,ink],[.97,h-.44,cream],[1.45,h+1.1]],14);
  for(const y of [1.2,5.05,8.16,12.1,15.1,20.28]) {
    if(y>h-.5)continue;
    for(let i=0;i<14;i++) {
      const a=pi*2*i/14;
      const part=m.at(Math.sin(a)*.726,y,Math.cos(a)*.726,a);
      for(let j=0;j<2;j++)part.box((i+j)%2?ink:0xffeee0,0,.316*j,0,.311,.314,.06);
    }
    m.at(0,y-.22,0).ring(gold,.747,.08,.1,14);
    lit.at(x,y+.546,z).ring(y>6?mint:pink,.747,.07,.105,14);
  }
}

export function palm(park,x,y,z,h,phase) {
  const {solid,lit,body,pool}=park;
  const m=solid.at(x,y,z);
  pool(x,y+.028,z,5.6,5.6,0);
  body(x,y+.54,z,2.26,1.08,2.26);
  body(x,y+h*.5,z,.72,h,.72);
  m.turn([[0,.01,ink],[1.04,.01,plum],[1.14,.2,cream],[1.36,.99,gold],[1.44,1.03,cream],
    [1.44,1.22,cream],[1.19,1.22,ink],[1.14,1.07,0x482738],[0,1.07]],12);
  lit.at(x,y+.26,z).ring(mint,1.155,.05,.082,12);
  const levels=[[.41,1.08,0x62352d]];
  for(let i=0;i<Math.floor((h-1.3)*2.4);i++) {
    const r=.36-.11*i/(h*2.4),b=1.17+i*.41;
    levels.push([r*.95,b,0x965242],[r+.016,b+.079,i%3?0xb57250:0x9f5d49]);
  }
  levels.push([.24,h,0x736348],[0,h+.51]);
  m.turn(levels,8);
  const rnd=noise(101+phase*12);
  for(let i=0;i<15;i++) {
    const length=(3.49+rnd()*1.94)*(i>10?.77:1);
    const a=m.at(0,h-.25,0,i*2.4+phase,-.045*i,0,h<6?.56:1);
    const curve=t=>[0,1.94*Math.sin(t*2.64)-2.19*t,length*t];
    const color=[0x129b71,0x4fc871,0x13857a,0x36c987,0x187160][i%5];
    for(let j=0;j<12;j++) {
      const t=j/12,p=curve(t),q=curve(t+1/12);
      for(const s of sides) {
        const width=(.21+Math.sin(pi*t)*.68)*(1.08-t*.53);
        const mid=(p,z)=>[s*(.024+.069*(1-z)),p[1]-.042,p[2]];
        const root=mid(p,t),tip=mid(q,t+1/12);
        a.face(i%2?0x6dc273:0x439b62,p,q,tip,root);
        const end=curve(t+.147);
        a.face(color,root,tip,[s*width*.74,end[1]-.15,end[2]],[s*width,q[1]-.32,q[2]+.11]);
      }
    }
    const f=m.at(0,1.02,0,i*2.4+phase);
    f.face(color,[0,0,0],[.28,.92,.75],[0,.57,1.56],[-.28,.92,.75]);
    f.face(0x83c856,[0,0,0],[.12,.6,.55],[0,1.12,.97],[-.16,.64,.55]);
  }
}
