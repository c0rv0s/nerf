import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const up = v(0, 1, 0);

// A batch needs a consistent index format. Preserve shared vertices on
// molded parts and add a sequential index only to flat triangle lists.
export function indexedShape(g) {
  if (g.index) return g;
  const count = g.attributes.position.count;
  const indices = count < 65535 ? new Uint16Array(count) : new Uint32Array(count);
  for (let i=0; i<count; i++) indices[i] = i;
  return g.setIndex(new THREE.BufferAttribute(indices, 1));
}

// Bake the paint into the vertices so all molded details share a draw.
export class Parts {
  shapes = [];
  paint(geo, color, x, y, z) {
    const g = geo.index ? new THREE.BufferGeometry().copy(geo) : indexedShape(geo);
    g.translate(x, y, z);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.shapes.push(g);
  }
  box(color, x, y, z, w, h, d, pitch = 0, roll = 0) {
    this.paint(new THREE.BoxGeometry(w, h, d).rotateX(pitch).rotateZ(roll), color, x, y, z);
  }
  oval(color, x, y, z, w, h, d, sides = 10) {
    this.paint(new THREE.SphereGeometry(1, sides, Math.ceil(sides * .6)).scale(w, h, d), color, x, y, z);
  }
  tube(color, x, y, z, start, end, length, sides = 12) {
    this.paint(new THREE.CylinderGeometry(end, start, length, sides).rotateX(Math.PI / 2), color, x, y, z);
  }
  link(color, start, end, r0, r1 = r0, sides = 8) {
    const a = v(...start), b = v(...end), dir = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r1, r0, dir.length(), sides);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    const center = a.lerp(b, .5);
    this.paint(geo, color, center.x, center.y, center.z);
  }
  // Paint is in vertex colors. Each piece follows exactly one joint.
  rigid(index) {
    const g = this.geometry();
    const ids = new Uint8Array(g.attributes.position.count*4);
    const weights = new Uint8Array(ids.length);
    for (let i=0; i<ids.length; i+=4) {
      ids[i] = index;
      weights[i] = 1;
    }
    g.deleteAttribute('uv');
    g.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    return g;
  }
  geometry() {
    const merged = mergeGeometries(this.shapes, false);
    this.shapes.length = 0;
    return merged;
  }
}

const navy = 0x11132d, rubber = 0x252452, gold = 0xffc113, orange = 0xff5210;
const blue = 0x154bcd, teal = 0x10dce4, white = 0xfff2db;
const finish = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .37, metalness: .08, envMapIntensity: .62,
});

function buildTrim(id, color) {
  const m = new Parts();
  if (id === 'blaster') {
    // Six vented sleeves, breech lock, thumb slide and fiber sight.
    m.tube(navy, 0, .017, -.29, .167, .172, .052, 20);
    m.tube(orange, 0, .017, -.32, .178, .172, .052, 20);
    m.tube(blue, 0, .017, -.519, .163, .17, .107, 20);
    m.tube(teal, 0, .017, -.567, .164, .164, .038, 20);
    m.tube(navy, 0, .017, -.594, .132, .156, .023, 20);
    m.tube(orange, 0, .017, -.061, .146, .13, .39, 18);
    m.tube(navy, 0, .017, .227, .14, .129, .179, 18);
    m.tube(blue, 0, .017, .252, .144, .14, .11, 18);
    m.tube(teal, 0, .017, .311, .13, .129, .024, 18);
    m.tube(navy, 0, .017, .332, .121, .106, .036, 18);
    m.tube(gold, 0, .017, .353, .061, .057, .035);
    m.tube(orange, 0, .017, .374, .047, .04, .024);
    m.box(blue, 0, .155, .026, .142, .054, .514);
    m.box(navy, 0, .19, .043, .11, .025, .455);
    m.box(teal, 0, .208, .068, .023, .01, .303);
    for (const sign of [-1, 1]) {
      m.box(blue, .127 * sign, .03, -.016, .039, .113, .38);
      m.box(teal, .148 * sign, .063, -.073, .012, .019, .222);
      m.box(navy, .10 * sign, .094, .15, .045, .055, .28, -.36);
      m.box(gold, .121 * sign, .098, .18, .014, .025, .12, -.36);
      for (let j = 0; j < 4; j++) m.box(gold, .15 * sign, .004, .06 - j * .062, .01, .056, .028, -.4);
      m.box(orange, .041 * sign, .224, .184, .029, .063, .053, -.21);
      m.box(white, .041 * sign, .243, .214, .014, .014, .009);
    }
    m.box(navy, 0, .19, -.51, .04, .051, .073);
    m.box(gold, 0, .211, -.505, .016, .021, .077);
    for (let j = 0; j < 5; ++j) m.box(rubber, 0, .204, -.18 + j * .047, .098, .021, .025);
    // The short dark ribs are proud of the bright orange muzzle.
    for (let i = 0; i < 8; ++i) {
      const a = Math.PI * i / 4;
      m.box(gold, Math.cos(a) * .172, .017 + Math.sin(a) * .172, -.314, .017, .05, .049, 0, a);
    }
  } else {
    const wide = ['whomper', 'zooka', 'loophole'].includes(id);
    const radius = wide ? .165 : .1;
    const rear = { scatter: .404, pulsar: .308, sidewinder: .35, hyper: .442,
      parasite: .39, whomper: .41, loophole: .47, thunderbolt: .43, zooka: .55, refractor: .444 }[id];
    m.tube(navy, 0, .01, rear, radius * 1.1, radius, .089);
    m.tube(color, 0, .01, rear + .043, radius, radius * .92, .034);
    m.tube(navy, 0, .01, rear + .071, radius * .86, radius * .74, .045);
    for (const side of [-1, 1]) {
      m.box(navy, radius * side, .03, .045, .036, .125, .398);
      m.box(color, (radius + .019) * side, .065, .045, .017, .028, .356);
      for (let j = 0; j < 5; j++)
        m.box(j === 4 ? gold : white, (radius + .02) * side, .003, .177 - j * .064, .014, .053, .029, -.45);
    }
    if (id === 'hyper') {
      m.tube(navy, 0, .18, .12, .079, .076, .09);
      m.tube(teal, 0, .18, .172, .058, .059, .014);
      for (let i = 0; i < 4; ++i) m.tube(rubber, 0, .18, -i * .04, .065, .065, .024);
    } else if (id === 'sidewinder') {
      m.tube(navy, 0, .084, .164, .11, .107, .28);
      m.box(teal, 0, .193, .152, .05, .013, .22);
    } else {
      const h = wide ? .2 : .143;
      m.box(navy, 0, h, .053, .142, .078, .4);
      m.box(color, 0, h + .046, .057, .051, .024, .35);
      for (const s of [-1, 1]) {
        m.box(gold, s * .047, h + .048, .21, .027, .06, .06);
        for (let i = 0; i < 5; ++i) m.box(rubber, s * .05, h + .046, .135 - i * .058, .037, .022, .032);
      }
    }
  }
  return m.geometry();
}

function drumGeometry() {
  const m = new Parts();
  m.tube(rubber, 0, 0, 0, .142, .142, .192, 18);
  for (let j = 0; j < 6; ++j) {
    const a = Math.PI * j / 3;
    const x = Math.cos(a) * .112, y = Math.sin(a) * .112;
    m.tube(gold, x, y, 0, .064, .064, .17);
    m.tube(blue, x, y, -.156, .042, .042, .243);
    m.tube(orange, x, y, -.297, .046, .046, .06);
    m.oval(orange, x, y, -.327, .046, .046, .019);
  }
  return m.geometry();
}

export function fitBlaster(model, id, color) {
  model.add(new THREE.Mesh(buildTrim(id, color), finish));
  if (id !== 'blaster') return;
  const drum = new THREE.Mesh(drumGeometry(), finish);
  drum.position.set(0, .017, -.407);
  drum.name = 'drum';
  model.add(drum);
}
export function podium(stage) {
  const navy = 0x13103a, ink = 0x080824, steel = 0x484178, pearl = 0xf9f3d9;
  const specs = [
    {x:0,h:2.5,r:1.46,medal:'#ffd23c'},
    {x:-3,h:1.55,r:1.28,medal:'#e5edf8'},
    {x:3,h:1.15,r:1.28,medal:'#ff8745'},
  ];
  const parts = new Parts();
  function bevel(x,y,r0,r1,h,paint,z=0) {
    parts.paint(new THREE.CylinderGeometry(r1,r0,h,32),paint,x,y,z);
  }
  parts.box(navy,0,-.09,0,11,.25,5.12);
  for (const side of [-1,1]) {
    parts.box(side > 0 ? 0xfd2378 : 0x24e2ff,side*5.54,-.05,0,.124,.24,5.14);
    for (let j=0;j<9;j++) {
      parts.box(j%2 ? ink : steel,side*(.29+j*.58),.057,2.17,.58,.054,.56);
      parts.box(j%2 ? steel : ink,side*(.29+j*.58),.057,1.61,.58,.054,.56);
    }
  }
  for (const {x,h,r,medal} of specs) {
    const light = new THREE.Color(medal).multiplyScalar(2.1);
    bevel(x,h/2,r*.96,r*.91,h,navy);
    bevel(x,.155,r,r*.99,.29,ink);
    bevel(x,.24,r,r*.985,.075,light);
    bevel(x,h-.17,r*.95,r,.18,medal);
    bevel(x,h-.035,r, r*.94,.12,ink);
    bevel(x,h+.025,r*.944,r*.943,.05,light);
    bevel(x,h+.071,r*.93,r*.84,.054,steel);
    bevel(x,h+.105,r*.81,r*.81,.023,ink);
    for (let j=0; j<32; j++) {
      const a=j*Math.PI/16;
      const u=x+Math.sin(a)*r*.945, v=Math.cos(a)*r*.945;
      if (Math.abs(j-16)<12) {
        parts.link(steel,[u,.2,v],[u,h-.21,v],.046,.046,5);
      }
      if (Math.abs(j-16)>12 && j!==0) {
        parts.oval(pearl,u,h*.49,v,.06,.06,.06,6);
      }
    }
    const d = r*.98, y=h*.5, width=Math.min(.74,h*.46);
    parts.tube(ink,x,y,d,width*1.07,width*1.05,.22,24);
    parts.tube(medal,x,y,d+.11,width,width,.12,24);
    parts.tube(ink,x,y,d+.172,width*.87,width*.87,.04,24);
  }
  const geometry = parts.geometry();
  const { color, normal } = geometry.attributes;
  for (let i=0;i<color.count;i++) {
    const l=.77+.41*normal.getY(i)-.36*normal.getX(i)+.19*normal.getZ(i);
    color.setXYZ(i,color.getX(i)*l,color.getY(i)*l,color.getZ(i)*l);
  }
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true}));
  mesh.name='Championship drums';
  stage.add(mesh);
  return specs;
}
