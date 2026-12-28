import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HORSE_HEIGHT_DELTA } from './mount.js';
import { keepResource } from './render-resources.js';
import { Parts } from './toy-parts.js';

const coat = 0xb34e25, copper = 0xdc7536, mane = 0x341923, ink = 0x160e20;
const white = 0xffefd0, leather = 0x512134, trim = 0xffba25, blanket = 0x038c92;
const shoulder = .9 + HORSE_HEIGHT_DELTA;
const legs = [[-.285,-.63,0],[.285,-.63,Math.PI],[-.285,.61,Math.PI],[.285,.61,0]];
let mold;

// Each painted piece is rigidly bound to one joint. One draw for the whole mount.
function horseGeometry() {
  const m = new Parts(), batches = [];
  function bind(index) {
    const g = m.geometry(), n = g.attributes.position.count;
    const ids = new Uint16Array(n*4), weights = new Float32Array(n*4);
    for (let i=0; i<n*4; i+=4) { ids[i]=index; weights[i]=1; }
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    batches.push(g);
  }
  const h = shoulder;
  m.oval(coat,0,h,0,.425,.447,1.021,12);
  m.oval(coat,0,h+.021,-.628,.441,.455,.495);
  m.oval(copper,0,h+.058,.626,.422,.464,.456);
  m.oval(coat,0,h+.05,.602,.417,.446,.471);
  m.oval(blanket,0,h+.28,-.067,.481,.19,.586,12);
  m.oval(trim,0,h+.334,-.066,.472,.143,.575,12);
  m.oval(leather,0,h+.416,-.058,.448,.114,.465);
  m.link(leather,[-.29,h+.48,-.465],[.29,h+.48,-.465],.086);
  m.link(leather,[0,h+.44,.297],[0,h+.622,.345],.062,.043);
  m.oval(trim,0,h+.631,.349,.064,.044,.059,7);
  for (const s of [-1,1]) {
    m.box(blanket,s*.427,h+.139,-.136,.068,.392,.815);
    m.box(trim,s*.435,h-.047,-.136,.072,.048,.819);
    m.box(leather,s*.45,h+.011,.045,.069,.642,.091);
    m.oval(trim,s*.487,h+.225,.041,.032,.066,.066,7);
    m.box(leather,s*.422,h+.014,-.382,.095,.19,.19,Math.PI/4);
    m.box(trim,s*.431,h+.014,-.382,.091,.114,.114,Math.PI/4);
    for (let n=0;n<3;n++) m.oval(white,s*(.438-n*.029),h+.101*n,-.657-n*.09,.018,.064,.067,6);
  }
  bind(0);

  // Arched neck, cropped mane and star blaze.
  m.link(coat,[0,h+.086,.63],[0,h+.884,1.136],.365,.202,11);
  for(let i=0;i<6;i++){
    const y=h+.423+i*.108, z=.464+i*.106;
    m.link(mane,[0,y,z+.161],[0,y+.096,z-.094],.129,.028,7);
    m.oval(mane,0,y,z+.05,.126,.116,.164,7);
  }
  m.oval(copper,0,h+.842,1.231,.243,.282,.294,11);
  m.link(copper,[0,h+.87,1.259],[0,h+.548,1.76],.249,.169,10);
  m.link(leather,[0,h+.626,1.608],[0,h+.586,1.674],.215,.205,10);
  m.oval(0x693539,0,h+.517,1.769,.204,.167,.181,9);
  m.oval(mane,0,h+.423,1.769,.153,.098,.132);
  m.link(white,[0,h+1.05,1.398],[0,h+.798,1.735],.087,.026,7);
  for (const s of [-1,1]) {
    m.link(coat,[s*.114,h+1.001,1.184],[s*.17,h+1.314,1.12],.093,.014,7);
    m.link(mane,[s*.112,h+1.076,1.243],[s*.163,h+1.263,1.159],.046,.009,7);
    m.oval(ink,s*.214,h+.901,1.388,.059,.074,.06);
    m.oval(white,s*.253,h+.931,1.418,.022,.027,.026,6);
    m.oval(ink,s*.114,h+.541,1.9,.043,.034,.025,7);
    m.link(leather,[s*.222,h+.969,1.094],[s*.2,h+.603,1.642],.024);
    m.oval(trim,s*.204,h+.61,1.648,.045,.052,.056,7);
    m.link(mane,[s*.213,h+.591,1.637],[s*.361,h+.328,.759],.018);
    m.link(mane,[s*.361,h+.328,.759],[s*.175,h+.647,.287],.017);
  }
  bind(1);
  m.link(mane,[0,h+.227,-.993],[0,h-.09,-1.352],.102,.15,9);
  m.link(mane,[0,h-.081,-1.344],[0,h-.88,-1.472],.163,.052,9);
  m.link(ink,[.071,h-.1,-1.31],[.114,h-.724,-1.57],.08,.028,7);
  m.link(trim,[0,h+.096,-1.133],[0,h+.057,-1.176],.142,.144,9);
  bind(2);
  for(const [i,[x,z]] of legs.entries()){
    const knee=z+(z<0?-.079:.031);
    m.oval(coat,x,h-.102,z,.142,.311,.193,8);
    m.link(coat,[x,h-.09,z],[x,.58,knee],.144,.083);
    m.oval(coat,x,.591,knee,.102,.123,.109,7);
    bind(3+i*2);
    m.link(coat,[x,.603,knee],[x,.212,z],.085,.069);
    m.link(white,[x,.353,(z+knee)/2],[x,.116,z],.079,.087);
    m.link(ink,[x,.017,z+.021],[x,.154,z],.125,.094,9);
    m.oval(ink,x,.049,z+.057,.107,.051,.13,7);
    bind(4+i*2);
  }
  return keepResource(mergeGeometries(batches));
}

export function buildHorseVisual() {
  const horse = new THREE.Group(), horseLegs = [], bones = [];
  const joint = (parent,x,y,z) => {
    const b = new THREE.Bone();
    b.position.set(x,y,z);
    parent.add(b);
    bones.push(b);
    return b;
  };
  joint(horse,0,0,0);
  horse.neck = joint(horse,0,shoulder+.16,.62);
  horse.tail = joint(horse,0,shoulder+.227,-.993);
  for (const [x,z,phase] of legs) {
    const upper = joint(horse,x,shoulder,z);
    upper.userData.gaitPhase = phase;
    joint(upper,0,.59-shoulder,z<0?-.079:.031);
    horseLegs.push(upper);
  }
  mold ||= horseGeometry();
  const skin = new THREE.SkinnedMesh(mold,new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.72 }));
  horse.updateMatrixWorld(true);
  skin.bind(new THREE.Skeleton(bones));
  skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1.25,.086),2.55);
  skin.castShadow = skin.receiveShadow = true;
  horse.add(skin);
  return { horse, horseLegs };
}

export function ride(horse, legs, gait, pace) {
  for (const leg of legs) {
    const t = gait + leg.userData.gaitPhase;
    const fold = Math.max(0, Math.cos(t)) * pace * (leg.position.z > 0 ? .76 : -.61);
    leg.rotation.x = -Math.sin(t) * .435 * pace - fold * .56;
    leg.children[0].rotation.x = fold;
  }
  horse.neck.rotation.x = Math.cos(2*gait)*.038*pace;
  horse.tail.rotation.x = pace * (.24 + .101*Math.cos(gait));
  horse.tail.rotation.z = Math.sin(gait*.45) * (.045 + .129*pace);
}
