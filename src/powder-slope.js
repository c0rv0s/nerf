// The same triangulation drives rendering, skating and projectile collision.
export const runsX=[-61,-51,-40,-31,-27,-24,-21,-18,-16,-14,-13,-12,-11,-10,-9,-8,-7,-5,0,5,7,8,9,10,11,12,13,14,16,18,21,24,27,31,40,51,61];
export const runsZ=[-77,-66,-58,-52,-47,-42,-37,-32,-27,-22,-18,-15,-11,-7,0,7,11,15,18,22,27,32,37,42,47,52,58,66,77];
export const runHeight=z=>Math.max(0,Math.min(26,13-z*.25));

function shape(x,z) {
  const v=Math.abs(z),u=Math.abs(x);
  const base=runHeight(z);
  const bench=13-Math.sign(z)*Math.min(13,Math.max(0,v-18)*13/34);
  const edge=Math.min(1,Math.max(0,(u-18)/9));
  const rise=Math.min(1,Math.max(0,(u-5)/9))**2;
  const fade=Math.max(0,Math.min(1,(v-7)/11,(52-v)/15));
  return bench*edge+(1-edge)*(base+rise*5.85*fade);
}

const table=runsZ.map(z=>runsX.map(x=>shape(x,z)));
function cell(values,n) {
  let a=0,b=values.length-1;
  while(a+1<b) {
    const mid=(a+b)>>1;
    if(n<values[mid])b=mid;else a=mid;
  }
  return a;
}

export function snowHeight(x,z) {
  const i=cell(runsX,x),j=cell(runsZ,z);
  const u=(x-runsX[i])/(runsX[i+1]-runsX[i]),v=(z-runsZ[j])/(runsZ[j+1]-runsZ[j]);
  const a=table[j],b=table[j+1];
  return u<v ? a[i]*(1-v)+b[i]*(v-u)+b[i+1]*u : a[i]*(1-u)+a[i+1]*(u-v)+b[i+1]*v;
}

export function onPiste(ch) {
  const {x,y,z}=ch.pos;
  return Math.abs(y-snowHeight(x,z))<.14 && (Math.abs(x)<28 || Math.abs(z)>18);
}

// Project gravity down the local grade. Retain speed across a flat run-out,
// bleed it on the climb, and convert outward momentum into air at the coping.
export function carve(ch,dt) {
  if(!dt||ch.grappleAttached||ch.jetpack?.active||ch.dash?.active||ch.paralyzeT>0||!onPiste(ch))return;
  const {x,y,z}=ch.pos,v=ch.vel;
  const ax=Math.abs(x);
  if(ax>=13.48 && ax<14.57 && Math.abs(z)>17 && Math.abs(z)<38 &&
      v.x*Math.sign(x)>8.2 && !ch.grindLock) {
    v.y=Math.min(15,5.8+Math.abs(v.x)*.54);
    v.x*=.78;
    ch.grounded=false;
    return;
  }
  const dx=(snowHeight(x+.27,z)-snowHeight(x-.27,z))/.54;
  const dz=(snowHeight(x,z+.27)-snowHeight(x,z-.27))/.54;
  const speed=Math.hypot(v.x,v.z);
  if(speed>.38) {
    const pull=dt*33/(1+dx*dx+dz*dz);
    const downhill=dx*v.x+dz*v.z<0;
    const scale=downhill?1:Math.min(.61,Math.max(0,(speed-8)*.12));
    v.x-=dx*pull*scale;
    v.z-=dz*pull*scale;
    const k=Math.max(1,Math.hypot(v.x,v.z)/Math.max(25.5,speed));
    v.x/=k;v.z/=k;
  }
  const next=snowHeight(x+dt*v.x,z+dt*v.z);
  if(next<y)v.y=Math.max(-34,(next-y)/dt-.02);
}

const smooth=f=>f*f*(3-2*f);
export function slidePhase(time) {
  const cycle=Math.floor(time/44),t=time-cycle*44;
  const phase=t<10?'clear':t<15?'warning':t<20?'fall':t<36?'bank':'melt';
  const fill=smooth(Math.max(0,Math.min(1,(t-18)/2,(44-t)/8)));
  return {side:cycle%2?1:-1,phase,fill,front:-58+(t-15)*17,cycle};
}

// Each half-cycle pauses at the summit and the valley. The return cable
// carries another cabin at the same speed in the opposite direction.
export function cablePose(t,side,i) {
  const u=(t+(side>0?5:0)+i*9)%36;
  const leg=u%18,lane=u<18?1:-1;
  const travel=Math.max(0,(leg-3.85)/14.15);
  const z=lane*(63-126*travel);
  const shift=2*smooth(Math.min(1,leg/1.28))-1;
  const x=side*(20.7+3.05*lane*shift);
  const lift=Math.min(1,Math.max(0,(63-Math.abs(z))/31));
  const y=runHeight(z)+.09+(side<0?9.65:8.55)*smooth(lift);
  return {x,y,z,lane};
}
