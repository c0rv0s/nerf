import * as THREE from 'three';
import { BOT_NAMES } from './map-rules.js';
import { Relief } from './relief.js';
import { pi, sides, painted, noise, V, switchPassage } from './arena-kit.js';
import { mint, pink, ice, ink, sun, gold, cream, plum, logo } from './after-hours-art.js';

const red=0xb91542;
const glow=(g,text,y,color,font,width)=>{
  g.fillStyle=color;g.font=font;
  g.shadowColor=color;g.shadowBlur=14;
  g.fillText(text,256,y,width); g.shadowBlur=0;
};
function leaderWall({solid:m,lit:l,scene,pool,world}) {
  const x=-51.2;
  m.box(ink,x,6.64,0,1.5,11.96,17.22);
  l.box(pink,x+.77,6.67,0,.14,11.76,17.07);
  const sheet=new Image();
  sheet.src='./assets/skaters.webp';
  const map=painted(768,504,()=>{});
  const g=map.image.getContext('2d');
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(16.7,11),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  mesh.rotation.y=pi/2;
  mesh.position.set(x+.9,6.67,0);
  mesh.name='Channel 97';
  scene.add(mesh);
  for(let i=0;i<=4;i++)m.box(0x0e102b,x+.94,6.67,-8.35+i*4.175,.18,11.28,.098);
  for(let j=0;j<=3;j++)m.box(0x161531,x+.95,1.17+j*11/3,0,.2,.115,16.89);
  pool(-48,.05,0,16,23,0xa12f91);
  let last='',stamp=-1;
  function draw(dt,t,chars) {
    if(stamp===Math.floor(t*4))return;
    stamp=Math.floor(t*4);
    let top;
    for(const c of chars)if(!top||c.score>top.score||c.score===top.score&&c.kills>top.kills)top=c;
    const name=top?.name||'ARCADE',index=BOT_NAMES.indexOf(top?.design);
    const key=[name,index,top?.score,sheet.naturalWidth].join('/');
    if(last===key)return;
    last=key;
    const bg=g.createLinearGradient(30,20,690,378);
    bg.addColorStop(0,'#1d0b54');bg.addColorStop(.42,'#830bbb');bg.addColorStop(1,'#1a1491');
    g.fillStyle=bg;g.fillRect(0,0,768,504);
    for(let i=0;i<12;i++){
      g.strokeStyle='#ea40aa';g.lineWidth=5;
      g.beginPath();g.moveTo(70*i,0);g.lineTo(70*i-350,504);g.stroke();
    }
    if(index>=0&&sheet.naturalWidth>0) {
      const w=sheet.naturalWidth/4,h=sheet.naturalHeight/4;
      g.drawImage(sheet,w*(index%4),h*Math.floor(index/4),w,h,12,28,356,446);
    }
    g.textBaseline='middle';g.textAlign='left';
    g.font='italic 900 63px sans-serif';g.fillStyle='#feed4e';g.fillText('★ LEADER',399,94,345);
    g.font='italic 900 96px sans-serif';g.fillStyle='#fff';g.fillText(name.toUpperCase(),400,253,342);
    g.font='900 68px monospace';g.fillStyle='#63fffd';g.fillText((top?.score||0)+' PTS',398,417,343);
    g.fillStyle='rgba(6,2,34,.3)';
    for(let i=0;i<504;i+=4)g.fillRect(0,i,768,1.25);
    map.needsUpdate=true;
  }
  draw(0,0,[]);
  world.anim.push(draw);
}

function starRaid(g,w,h) {
  const rnd=noise(44);
  g.fillStyle='#160b39';g.fillRect(0,0,w,h);
  for(let i=0;i<174;i++) {
    const r=1+rnd()*3;
    g.fillStyle=i%4?'#593aa2':'#c3f9ff';g.fillRect(rnd()*w,rnd()*h,r,r);
  }
  const ship=['       #       ','      ###      ','      #o#      ','  #  ##o##  #  ',
    '  #  ##o##  #  ','  ###########  ',' ###xx###xx### ','###xxx###xxx###',
    '##   ## ##   ##','     ** **     ','      * *      '];
  g.shadowBlur=13;
  for(const [i,tint] of ['#00efec','#ffaf1a','#ff2794'].entries()){
    const unit=i===1?14:7;
    ship.forEach((row,j)=>[...row].forEach((symbol,k)=>{
      if(symbol===' ')return;
      g.fillStyle=g.shadowColor=({o:'#07eaff',x:'#fff', '*':'#ff5648'})[symbol]||tint;
      g.fillRect(256+(i-1)*183+(k-7.5)*unit,(j-5.5)*unit+98,unit-.5,unit-.5);
    }));
  }
  g.shadowBlur=0;
  for(let j=0;j<h;j+=4){g.fillStyle='#0e092955';g.fillRect(0,j,w,1);}
}

export function arcade(park) {
  const {solid:m,lit:l,body,sign,pool}=park;
  leaderWall(park);
  body(-51,6.45,0,2,12.9,17.4);
  const rnd=noise(87);
  const games=['STAR RAID','K.O. 97','DRIFT FX','BUGS!'].map((name,i)=>(g,w,h)=>{
    const color=['#ffa617','#1df5fa','#ff43c9','#82fddb'][i];
    g.fillStyle='#150936';g.fillRect(0,0,w,h);
    g.fillStyle=color;
    for(let j=0;j<70;j++)g.fillRect(rnd()*w,rnd()*h,4,1.65);
    for(let j=0;j<4;j++)for(let r=0;r<5;r++) {
      g.fillStyle=['#fdb849','#ff5d85','#5ddafa','#b6ff59'][j];
      const x=65+r*82,y=76+j*21;
      g.fillRect(x,y,41,11);g.fillRect(x+6,y-4,28,4);
      g.fillStyle='#241233';g.fillRect(x+10,y+2,6,4);g.fillRect(x+27,y+2,6,4);
    }
    g.textAlign='center';glow(g,name,56,color,'900 58px monospace',454);
    g.fillStyle='#fff';g.fillRect(224,175,54,7);g.fillRect(242,165,17,14);
  });
  function machine(x,z,dir,i) {
    const a=m.at(x,0,z,dir),b=l.at(x,0,z,dir);
    const col=[pink,mint,sun,0xb455f4][i%4];
    body(x,1.67,z,1.95,3.34,1.97);
    a.box(0x291345,0,1.52,-.24,1.96,3.04,1.38);
    a.box(ink,0,.62,.48,1.91,1.23,1.03);
    a.box(0x130e28,0,1.28,.55,2,.19,1.26);
    a.box(plum,0,3.2,0,2.06,.65,1.98);
    b.box(col,0,3.22,1.004,1.83,.38,.05);
    b.box(ice,0,3.2,1.044,1.29,.078,.057);
    for(const k of sides) {
      b.box(col,k*.984,1.63,.435,.062,2.95,.127);
      b.box(col,k*.986,.65,.97,.038,1.28,.12);
      a.at(k*1.015,0,0,pi/2).slab(col,[[-.21,.25],[.56,1.6],[.14,1.52],[.61,2.71],[-.69,1.36],[-.26,1.42]],0,.056);
    }
    a.at(-.43,1.37,.87).drum(0xc9bbcc,.046,.046,.21,6);
    a.at(-.43,1.55,.87).drum(red,.113,.083,.13,8);
    for(let j=0;j<3;j++)b.at(.17+j*.24,1.39,.84).drum(j%2?pink:mint,.084,.09,.085,7);
    a.box(0x151434,0,.83,1.014,.46,.47,.074);
    b.box(sun,0,.85,1.063,.26,.053,.045);
    sign(games[i%4],x+Math.sin(dir)*.53,2.17,z+Math.cos(dir)*.53,1.71,1.33,dir);
    pool(x,.028,z,4,4,0);
    pool(x+Math.sin(dir),.046,z+Math.cos(dir),3.3,5,col,dir);
  }
  for(const s of sides) {
    const rear=m.at(-51.97,6.53,s*14.35,pi/2);
    rear.box(ink,0,0,0,10.72,10.08,.32);
    sign(starRaid,-51.76,6.63,s*14.35,10.37,5.55,pi/2);
    for(const k of sides) {
      const a=l.at(-51.72,6.62,s*14.35,pi/2);
      a.box(k>0?mint:pink,0,k*3.06,0,10.31,.129,.12);
      for(let i=0;i<4;i++) {
        const x=k*(.84+i*1.16);
        a.rod([pink,sun,mint,ice][i],[x,3.43,0],[x+k*.85,4.32,0],.079);
      }
      pool(-51.49,6.62+k*3.04,s*14.35,12,6,k>0?mint:pink,pi/2,0);
    }
    for(let i=0;i<7;i++)machine(-49.5+i*2.36,s*18.6,s<0?0:pi,i);
    for(const x of [-42,-33])for(let j=-1;j<=1;j++)machine(x,s*9.7+j*2.19,x===-42?pi/2:-pi/2,j+2+(s>0?1:0));
    for(let j=0;j<3;j++) {
      const col=[pink,mint,0x9549fe][j];
      l.box(col,-40,12.83,s*(7.1+j*3.69),22.1,.146,.19);
      pool(-40,13.24,s*(7.1+j*3.69),22,7,col,0,pi/2);
    }
  }
  m.box(ink,-27.55,5.06,0,1.2,2.65,18.1);
  sign(logo('ARCADE','#ff47ce','#320b49','neon'),-26.9,5.08,0,16.2,2.38,pi/2);
  for(const s of sides) {
    const a=l.at(-26.79,5,s*9.98,pi/2);
    a.rod(pink,[-1.45,-.86,0],[0,.92,0],.13);
    a.rod(mint,[0,.92,0],[1.45,-.86,0],.13);
  }
  pool(-26,.052,0,13,22,0x962088);
  pool(-26.7,5,0,21,6,0x8f1b7f,pi/2,0);
}

function filmScreen(park) {
  const {scene,world,lit:l,solid:m,block,pool}=park;
  const art=painted(1024,512,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#21104e');sky.addColorStop(.6,'#fb5788');sky.addColorStop(1,'#36b8f9');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    g.fillStyle='#ffdf77';g.beginPath();g.arc(510,271,187,0,pi*2);g.fill();
    g.fillStyle='#432369';
    for(let j=0;j<8;j++)g.fillRect(296,310+j*19,425,j+2);
    const r=noise(789);
    g.fillStyle='#291743';
    for(let j=0;j<47;j++) {
      const h0=30+r()*122;g.fillRect(j*23,h-h0,25,h0);
    }
    g.translate(256,0);g.textAlign='center';
    glow(g,'M I D N I G H T',182,'#ffecfd','900 78px sans-serif',840);
    g.lineWidth=19;g.strokeStyle='#671873';g.font='italic 900 164px sans-serif';
    g.strokeText('OVERDRIVE',337,900);
    glow(g,'OVERDRIVE',337,'#74ffff','italic 900 164px sans-serif',900);
    glow(g,'S T A R R I N G    T H E    A R E N A    A L L – S T A R S',469,'#fff','bold 25px sans-serif',860);
  });
  // The projection room and the aisles are connected through a tear-away screen.
  const n=16,geo=new THREE.PlaneGeometry(16,9,n,3);
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:art,side:THREE.DoubleSide,toneMapped:false}));
  mesh.position.set(45,4.6,0);mesh.rotation.y=-pi/2;
  mesh.name='Breakaway screen';
  scene.add(mesh);
  let open=0,hold=0,dir=1;
  world.anim.push((dt,t,chars)=>{
    const runner=chars.find(c=>c.alive&&Math.abs(c.pos.x-45)<1.93&&Math.abs(c.pos.z)<7.9&&c.pos.y<9);
    if(runner) {
      if(open<.05) dir=runner.pos.x>45?-1:1;
      hold=1.17;
    } else hold=Math.max(0,hold-dt);
    const next=THREE.MathUtils.clamp(open+(hold>0?dt*7:-dt*1.4),0,1);
    if(next===open)return;
    open=next;
    for(let j=0;j<=3;j++)for(let i=0;i<=n;i++){
      const factor=(j/3)**.65*(1-Math.abs(i-8)/8)**.32;
      const a=open*factor*1.65;
      geo.attributes.position.setXYZ(j*(n+1)+i,i-8,4.5-3*j*Math.cos(a),-dir*Math.sin(a)*j*1.87);
    }
    geo.attributes.position.needsUpdate=true;
  });
  for(const s of sides) {
    block(0x601239,45,5.35,11.66*s,.84,10.7,7.28);
    for(let i=0;i<9;i++){
      m.at(44.4,.02,s*(8.32+i*.82)).drum(i%2?red:0x8a1339,.6,.44,10.43,8);
    }
    l.box(sun,44.35,4.8,s*8,.21,9.57,.12);
  }
  block(ink,45,11.15,0,.95,3.91,16.02);
  l.box(sun,44.45,9.38,0,.24,.16,16.48);
  block(ink,50.5,1,0,2,2,2.9);
  for(const s of sides) {
    const booth=m.at(51.63,4.86,8.75*s,-pi/2);
    booth.box(plum,0,0,0,9.72,9.64,.51);
    park.body(51.5,4.86,8.75*s,1.03,9.64,9.72);
    for(let j=0;j<5;j++) {
      booth.box(ink,0,3.11-j*1.5,.29,9.31,1.16,.31);
      for(let i=0;i<14;i++) {
        const col=[0xd55651,gold,0x8655c7,0x237c91][(j+i*3)%4];
        booth.box(col,(i-6.5)*.61,3.12-j*1.5,.54,.54,1.08,.22);
      }
    }
    l.rod(sun,[51.12,.4,3.73*s],[51.12,9.73,3.73*s],.09);
    pool(50.96,4.5,3.73*s,4.9,10,0xff9941,-pi/2,0);
  }
  for(const z of [-.67,.67]) {
    m.rod(0xd7a59c,[50,2.94,z],[51.13,2.94,z],.99,.99,16);
    m.rod(ink,[49.97,2.94,z],[49.87,2.94,z],.6,.6,16);
  }
  l.rod(ice,[49.52,1.67,0],[48.81,1.67,0],.39,.48,12);
  pool(42,.04,0,18,24,0xbf4488);
}

export function cinema(park) {
  const {solid:m,lit:l,pool,sign,body}=park;
  filmScreen(park);
  for(const s of sides) {
    for(let j=0;j<3;j++)for(let i=0;i<4;i++) {
      const x=32.25+j*3.9,z=s*(4.32+i*1.93);
      const a=m.at(x,0,z,-pi/2);
      a.box(ink,0,.41,0,1.71,.8,1.39);
      a.box(red,0,.84,0,1.6,.32,1.43);
      a.at(0,1.31,.58,0,.15).box(0xb51536,0,0,0,1.69,1.72,.394);
      a.box(0xe33243,0,2.03,.715,1.42,.45,.43);
      for(const k of sides)a.box(gold,k*.854,1,.01,.144,.38,1.45);
      body(x,1.01,z,1.65,2.02,1.82);
    }
    for(const z of [3.09,10.96,15.84])l.box(sun,36.25,.043,z*s,12.7,.06,.11);
    for(const x of [30,42,48]) {
      m.box(0x591339,x,9.82,19.94*s,x===30?5.2:5.91,6.81,.49);
      m.box(red,x,9.8,19.69*s,.87,6.78,.23);
      l.box(0xff9e59,x,8.65,19.6*s,.26,6.2,.32);
      pool(x,8.8,19.42*s,7,11,0xfd5f31,s>0?pi:0,0);
    }
  }
  // Cantilevered bulb marquee with a striped tub above the canopy.
  const a=m.at(26,0,0,-pi/2),b=l.at(26,0,0,-pi/2);
  a.box(0x8a162a,0,4.95,0,19,2.49,4.28);
  a.box(gold,0,3.69,0,19.48,.23,4.54);
  b.box(0xffd081,0,3.523,0,18.96,.12,4.08);
  b.box(sun,0,6.23,0,19.35,.14,4.38);
  sign(logo('CINEMA','#ffeab5','#ba191d','film'),23.81,4.96,0,16,1.88,-pi/2);
  for(const s of sides) {
    for(let i=0;i<=32;i++)b.rod(0xfff4c1,[-9.15+i*.57,4.98+s*1.098,2.15],[-9.15+i*.57,4.98+s*1.098,2.34],.119,.094,8);
    for(let i=0;i<6;i++)a.box(plum,s*(.32+i*.5),3.43,0,.066,.11,4.129);
    a.box(ink,s*8.77,2.12,-1.53,1.39,4.24,1.09);
    body(27.53,2.12,8.77*s,1.09,4.24,1.39);
    b.box(sun,8.77*s,2.08,-.946,.18,3.22,.128);
  }
  const p=m.at(24.65,6.35,0,pi/18,0,.15);
  for(let i=0;i<20;i++){
    const u=pi*i/10,v=pi*(i+1)/10;
    p.face(i%2?0xffefcc:0xd91f34,[1.18*Math.cos(u),0,1.18*Math.sin(u)],[1.18*Math.cos(v),0,1.18*Math.sin(v)],
      [1.77*Math.cos(v),3,1.77*Math.sin(v)],[1.77*Math.cos(u),3,1.77*Math.sin(u)]);
  }
  p.at(0,2.93,0).ring(gold,1.79,.18,.19,20);
  const rnd=noise(88);
  for(let i=0;i<57;i++) {
    const r=1.56*Math.sqrt(rnd()),t=i*2.4;
    const k=p.at(r*Math.sin(t),3.55-.28*r*r+rnd()*.35,r*Math.cos(t),t,.52);
    k.turn([[0,-.25,0xffba43],[.43,.05,i%3?0xffde86:0xfff8c1],[.35,.37,0xffee9a],[0,.48]],6);
  }
  pool(23.6,4.65,0,21,5,0xee651f,-pi/2,0);
  pool(24,.047,0,13,24,0xda6137);
}

function switchGate(park,s) {
  const {scene,world,solid:m,lit:l,body,material,lamps,block,sign}=park;
  const z=s*27,x=s*7.68;
  const target={
    id:'target-poster-'+world.scoreTargets.length,kind:'score-poster',pos:V(x,2.43,z),radius:1.21,
    points:100,active:true,cooldown:0,cooldownDuration:12,receivesSplash:false,
    setCooldown(sec) {
      this.cooldown=THREE.MathUtils.clamp(Number(sec)||0,0,this.cooldownDuration);
      this.active=this.cooldown<=0;
    },
  };
  world.scoreTargets.push(target);
  const lamp=new THREE.MeshBasicMaterial({color:0xff4738});
  const rings=new Relief();
  for(const k of sides) {
    const p=m.at(x,2.43,z,k>0?0:pi);
    p.rod(ink,[0,0,.5],[0,0,.72],1.15,1.07,16);
    p.rod(cream,[0,0,.72],[0,0,.8],.94,.94,16);
    const r=rings.at(x,2.43,z,k>0?0:pi);
    r.rod(0xffffff,[0,0,.801],[0,0,.827],.76,.76,16);
    p.rod(cream,[0,0,.83],[0,0,.87],.52,.52,16);
    r.rod(0xffffff,[0,0,.87],[0,0,.905],.298,.298,16);
  }
  lamp.vertexColors=true;
  rings.mount(scene,'Security switch',lamp);
  sign(logo('SWITCH','#fcf7cb','#50153b','pixel'),x,4.37,z-s*.608,5.21,1.14,s<0?0:pi);
  const reroute=switchPassage(park,[16*s-4.4,-.1,z-.64],[16*s+4.4,4.99,z+.64],[0,0,24*s],[0,0,32*s]);
  const gates=[];
  for(const offset of [0,s*16]) {
    const a=new Relief(),b=new Relief(),g=new THREE.Group();
    a.box(0x5c4864,0,2.5,0,7.99,5,.43);
    for(let j=0;j<13;j++)a.box(0x9b789a,0,.25+j*.38,0,7.96,.29,.52);
    b.box(0xff445f,0,.13,0,7.88,.19,.58);
    for(const k of sides)for(const j of sides) {
      const h=b.at(0,0,k*.302,k>0?0:pi);
      h.rod(pink,[j*2.3,1.52,0],[0,2.38,0],.092);
      h.rod(pink,[j*2.3,2.48,0],[0,3.34,0],.092);
    }
    a.mount(g,'Shutter',material);b.mount(g,'Security lamps',lamps);
    g.position.set(offset,offset?5:0,z);
    scene.add(g);
    const door=body(offset,g.position.y+2.5,z,8,5,.52,true);
    gates.push({offset,g,door});
  }
  for(const dx of [-1,1]) {
    block(0x8d4367,dx*8,2.5,z,8,5,1.12);
    block(0x8d4367,dx*24,2.5,z,8,5,1.12);
    for(const k of sides) {
      const u=8*dx+3.72*k;
      l.box(s>0?mint:pink,u,2.55,z,.18,4.75,1.24);
      m.box(gold,24*dx+3.7*k,2.55,z,.28,4.93,1.15);
    }
  }
  block(cream,0,5.64,z,56,1.28,1.21);
  world.anim.push((dt,t,chars)=>{
    if(!target.active)target.setCooldown(target.cooldown-dt);
    lamp.color.setHex(target.active?0xff2638:target.cooldown<2&&Math.sin(t*17)>0?0xff9d33:0x35ff9d);
    for(const {g,door,offset} of gates) {
      let raise=offset?target.active:!target.active;
      if(!raise&&g.position.y>0)raise=chars.some(c=>c.alive&&c.pos.y<5&&Math.abs(c.pos.x-offset)<4.5&&Math.abs(c.pos.z-z)<1.17);
      g.position.y=THREE.MathUtils.clamp(g.position.y+(raise?1:-1)*dt*8.2,0,5.08);
      g.visible=g.position.y<5;
      g.scale.y=(5.56-g.position.y)/5;
      door.min.y=Math.min(5,g.position.y);door.max.y=5;
    }
    reroute(gates[1].door.min.y<2.16,gates[0].door.min.y>2.16,chars);
  });
}

export function foodCourt(park) {
  const {solid:m,lit:l,body,sign,pool}=park;
  switchGate(park,-1);
  const brands=[['TACOBOX','#ffcb3d',pink],['Slice City','#fb6274',red],['BIG BUN','#ff9c37',gold],
    ['Cool Cow','#53fff2',0x3f91d4],['WOK 2 GO','#fc4b43',plum]];
  for(const [i,[title,color,accent]] of brands.entries()) {
    const x=(i-2)*20;
    const a=m.at(x,0,-40),b=l.at(x,0,-40);
    a.box(ink,0,3,-1.4,19.84,5.93,.9);
    a.box(accent,0,.81,0,15.9,1.65,2.09);
    a.box(cream,0,1.64,0,16.32,.25,2.28);
    body(x,.88,-40,16.29,1.76,2.28);
    a.box(accent,0,5,0,19.52,2.32,2.36);
    b.box(sun,0,3.81,0,18.97,.16,2.19);
    for(let j=-11;j<=11;j++)a.box(j%2?cream:accent,j*.82,3.64,1.01,.816,.44,.49);
    sign(logo(title,color,'#37122a',i%2?'script':'sport'),x,5.07,-38.74,14,1.73);
    for(const j of [-2,0,2]){
      a.box(plum,j*2.2,2.07,.35,.98,.72,.65);
      b.box(mint,j*2.2,2.18,.697,.61,.265,.077);
      for(let k=0;k<7;k++)b.box(k%2?sun:cream,j*2.15+.35,2.17+k*.19,-.9,3.29-k*.13,.067,.134);
    }
    pool(x,.038,-38,18,9,accent);
  }
  for(const x of [-41,-26,-11,11,26,41]) {
    const a=m.at(x,0,-33.15);
    a.drum(ink,.39,.16,1.12);
    a.at(0,1.12,0).drum(cream,1.74,1.8,.21);
    a.at(0,1.32,0).drum(gold,.089,.069,2.69);
    body(x,.638,-33.15,3.06,1.28,3.06);
    for(const d of sides) {
      a.box(plum,d*2.12,.42,0,.87,.84,3.53);
      a.box(red,d*2.12,.91,0,.93,.24,3.61);
      a.box(0x954062,d*2.57,1.01,0,.26,1.44,3.58);
      body(x+d*2.12,.858,-33.15,1.1,1.72,3.58);
    }
    for(let i=0;i<12;i++) {
      const u=i*pi/6,v=(i+1)*pi/6;
      const c=i%2?cream:x<0?pink:0x27bdb7;
      const p=[2.91*Math.cos(u),3.23,2.91*Math.sin(u)],q=[2.91*Math.cos(v),3.23,2.91*Math.sin(v)];
      a.face(c,p,q,[0,4.23,0]);
      a.face(c,p,q,[q[0],3,q[2]],[p[0],3,p[2]]);
    }
    pool(x,.03,-33.15,8,7,0);
  }
  sign(logo('FOOD COURT','#fff1bb','#ad3153','sport'),0,5.62,-26.333,18,1.17);
}

function skatePrint(g,w,h) {
  g.fillStyle='#2c1863';g.fillRect(0,0,w,h);
  const bolt=[[15,154],[203,16],[143,103],[331,14],[248,108],[499,28],[285,169],[320,101],[136,185],[184,100]];
  const color=['#09f8ed','#fe9a27','#ff249d'];
  for(let i=2;i>=0;i--) {
    g.fillStyle=color[i];g.beginPath();
    for(const [x,y] of bolt)g.lineTo(x+6*i,y+6*i);
    g.fill();
  }
  g.textAlign='center';g.lineJoin='round';g.lineWidth=19;
  g.font='italic 1000 101px sans-serif';g.strokeStyle='#170835';
  g.strokeText('THRASH',192,134,319);
  g.font='italic 1000 80px sans-serif';g.strokeText('97',411,102,109);
  g.fillStyle='#ffffda';g.font='italic 1000 101px sans-serif';g.fillText('THRASH',192,134,319);
  g.font='italic 1000 80px sans-serif';g.fillStyle='#ffdc38';g.fillText('97',411,102,109);
}

export function skateHall(park) {
  const {solid:m,lit:l,sign,world,body,pool}=park;
  switchGate(park,1);
  sign(logo('SKATE PARK','#86fcff','#392278','sport'),0,5.65,26.33,17.8,1.13,pi);
  world.groundMotion=ch=>{
    const {x,y,z}=ch.pos,v=ch.vel;
    if(z<30||z>39.5||y<2.16||y>2.62||ch.grindLock||ch.dash?.active||ch.grappleAttached)return;
    const u=x-Math.sign(x)*31;
    if(Math.abs(u)<13.22||Math.abs(u)>13.98||Math.sign(u)*v.x<9.2)return;
    v.y=Math.min(7.85,3.9+Math.abs(v.x)*.24);
    v.x*=.88;
    ch.grounded=false;
  };
  for(const s of sides) {
    const x=31*s;
    for(const k of sides) {
      const left=x+k*9,right=x+k*14;
      world.ramps.push({oriented:true,solidToGround:true,centerX:left+k*2.28,centerZ:34.75,
        length:4.56,width:9.5,yaw:k<0?pi:0,h0:0,h1:2.6,supportPad1:.46});
      m.slab(0xdd9353,[[left,-.03],[right,-.03],[right,2.6]],34.75,9.5,0xe2ab63);
      const art=m.at(left,.043,34.75,k<0?pi:0,0,Math.atan2(2.6,5));
      for(let j=0;j<8;j++)art.box(0xb4733c,.37+j*.671,0,0,.028,.013,9.46);
      for(const d of sides){
        art.box(0x117c88,2.83,.014,4.1*d,5.57,.021,.94);
        art.box(0xdb255f,2.82,.033,3.43*d,5.52,.018,.34);
        for(let j=0;j<3;j++){
          const x=.92+j*1.24;
          art.face(ink,[x,.04,1.71*d],[x+.62,.04,1.71*d],[x+1.56,.04,0],[x+.94,.04,0]);
        }
      }
      m.box(plum,right+k*.95,1.27,34.75,1.9,2.66,9.51);
      body(right+k*.95,1.3,34.75,1.9,2.6,9.5);
      l.rod(mint,[right,2.68,30],[right,2.68,39.5],.088);
      l.rod(pink,[left,.12,29.97],[right,2.72,29.97],.11);
    }
    sign(skatePrint,51.91*s,3.02,34.84,13.52,5.92,-s*pi/2);
    l.box(mint,51.79*s,5.97,34.8,.21,.18,13.75);
    pool(50.98*s,3.35,34.8,14,7,0x7c3893,-s*pi/2,0);
    m.box(ink,x,3.17,41.83,24.77,6.26,.27);
    for(const k of sides){
      l.box(k<0?mint:pink,x,3.15+k*2.76,41.63,24.71,.19,.134);
      pool(x,3.15+k*2.76,41.59,29,5,k<0?0x22787f:0xc72861,pi,0);
      m.box(ink,x+12.54*k,3.15,41.69,.63,6.3,.57);
    }
    pool(x,.045,35,16,12,0xa64fad);
    for(let i=0;i<7;i++) {
      const a=m.at(x-9+i*3,3,41.46,0,0,.42);
      const col=[pink,sun,mint,red][i%4];
      a.slab(col,[[-.6,-1.6],[-.48,-2],[0,-2.15],[.48,-2],[.6,-1.6],[.6,1.6],[.46,2],[0,2.16],[-.45,2],[-.6,1.6]],0,.16);
      for(const k of sides) {
        a.box(ink,0,1.37*k,-.21,1.03,.17,.38);
        for(const j of sides)a.box(cream,.49*j,1.37*k,-.36,.22,.38,.32);
      }
    }
  }
  const banner=logo('HALF CAB','#fffffd','#3431a3','sport');
  sign(banner,0,3.2,41.65,23,4,pi);
}
