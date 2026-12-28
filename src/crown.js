import * as THREE from 'three';
import { Landscape, radialFog } from './horizon.js';
import { Parts } from './toy-parts.js';

const royal = 0x2644ab, ink = 0x222157, cobalt = 0x147acb, ochre = 0xc37332;
const gold = 0xffb215, cream = 0xffe2b6, red = 0xde2043, aqua = 0x34ddff;

function skyline(scene, map) {
  if (!map) return;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(425, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { art: { value: map } },
    vertexShader: `
      varying vec2 sky;
      void main() {
        sky = uv;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec2 sky;
      uniform sampler2D art;
      void main() {
        float v = sky.y * 3.21 - 1.144;
        vec2 continuous = vec2(1.6 * sky.x, v);
        vec2 dx = dFdx(continuous), dy = dFdy(continuous);
        float u = fract(2. * sky.x + .23);
        vec2 st = vec2(.18 + .80 * u, v);
        vec3 c = mix(textureGrad(art, st, dx, dy).rgb,
          textureGrad(art, st - vec2(.80,0.), dx, dy).rgb, smoothstep(.83,1.,u));
        c = mix(c, vec3(.016,.145,.62), smoothstep(.8,1.,v));
        c = mix(vec3(.48,.73,1.), c, .95 * smoothstep(.36,.76,v));
        gl_FragColor = vec4(c * 1.18, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.name = 'Kingdom of the Falls';
  dome.frustumCulled = false;
  dome.renderOrder = 999;
  scene.add(dome);
}

function spire(parts, x, z, r, h, face) {
  const drum = (color, y, height, base, top = base) => parts.paint(
    new THREE.CylinderGeometry(top * r, base * r, height, 12).rotateY(Math.PI / 12), color, x, y, z);
  drum(cream, h / 2, h, 1);
  drum(ochre, h - 2.7, .42, 1, 1.08);
  drum(gold, h - 2.3, .4, 1.08);
  drum(face, h - 1.34, 1.5, 1.07);
  drum(gold, h - .5, .28, 1.1);
  drum(ink, h, .76, 1.25);
  drum(royal, h + .35 * r, .7 * r, 1.24, .81);
  drum(cobalt, h + .72 * r, r * .1, .91, .81);
  drum(royal, h + 1.73 * r, 2 * r, .84, .015);
  drum(gold, h + 2.68 * r, r * .44, .11, .04);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, u = Math.sin(a), v = Math.cos(a);
    const px = x + u * r * .972, pz = z + v * r * .972;
    parts.paint(new THREE.BoxGeometry(.45 * r, 2.7, .1).rotateY(a), ochre, px, h - 5.38, pz);
    parts.paint(new THREE.BoxGeometry(.32 * r, 2.47, .1).rotateY(a), ink, px + u * .06, h - 5.36, pz + v * .06);
    parts.paint(new THREE.BoxGeometry(.16, 2.5, .1).rotateY(a), gold, px + u * .12, h - 5.36, pz + v * .12);
  }
  const peak = h + r * 2.72;
  parts.link(gold, [x,peak,z], [x,peak + 4,z], .12, .08);
  parts.oval(gold, x,peak + 4,z, .29,.39,.29);
  const pennant = new THREE.PlaneGeometry(5.6, 2.1, 8, 1);
  const p = pennant.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = .5 + p.getX(i) / 5.6;
    p.setXYZ(i, 5.6 * t, p.getY(i) * (1 - .8 * t) + .36 * Math.sin(6 * t), .72 * Math.sin(7 * t));
  }
  pennant.computeVertexNormals();
  parts.paint(pennant, face, x, peak + 2.63, z);
}

function banner(parts, x, y, z, a, primary, size = 1) {
  const poly = (shape, color, depth) => {
    const path = new THREE.Shape(shape.map(([u,v]) => new THREE.Vector2(u * size,v * size)));
    parts.paint(new THREE.ShapeGeometry(path).rotateY(a), color, x + Math.sin(a) * depth, y, z + Math.cos(a) * depth);
  };
  const flag = [[-1.4,2],[1.4,2],[1.4,-1.2],[0,-2.3],[-1.4,-1.2]];
  poly(flag, gold, 0);
  poly(flag.map(([x,y]) => [x * .9, y * .91]), primary, .025);
  poly([[-1,.87],[-.46,.41],[0,1.16],[.46,.41],[1,.87],[.72,-.45],[-.72,-.45]], gold, .05);
  poly([[-.74,-.54],[.74,-.54],[.7,-.79],[-.7,-.79]], cream, .05);
  poly([[0,.64],[-.22,.2],[0,-.15],[.22,.2]], ink, .075);
  parts.paint(new THREE.BoxGeometry(3.1 * size, .15, .12).rotateY(a), gold, x, y + 2 * size, z);
}

function bridgeGuards(p, world) {
  // The two decks share molded bumpers, with flat collision faces for sliding.
  for (const [y, dx, dz, w, h, d] of [[6.8, 4.1, 9.6, 2.3, .8, 2.1], [11, 3.6, 3.2, 1.5, .7, 1.5]]) {
    const u = w/2, v = d/2, bevel = .075, r = u-bevel, s = v-bevel;
    const outline = new THREE.Shape([
      [-r+.1, s], [r-.1, s], [r, s-.1], [r, .1-s],
      [r-.1, -s], [.1-r, -s], [-r, .1-s], [-r, s-.1],
    ].map(([x,z]) => new THREE.Vector2(x,z)));
    const shell = new THREE.ExtrudeGeometry(outline, {
      depth: h-.1-2*bevel, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel,
    }).rotateX(-Math.PI/2).translate(0, .1+bevel, 0);
    for (const base of [-40, 40]) for (const side of [-1,1]) for (const z of [-dz, 0, dz]) {
      const x = base + dx*side;
      world.colliders.push({
        type: 'box',
        min: new THREE.Vector3(x-u, y, z-v), max: new THREE.Vector3(x+u, y+h, z+v),
      });
      p.paint(shell.clone(), gold, x, y, z);
      p.box(ink, x, y+.064, z, w-.12, .128, d-.12);
      for (const sign of [-1,1]) {
        const a = sign * Math.PI/2;
        const face = (vertices, color, inset) => {
          const shape = new THREE.Shape(vertices.map(([s,t]) => new THREE.Vector2(s*d, t*h)));
          p.paint(new THREE.ShapeGeometry(shape).rotateY(a), color,
            x+sign*(u+inset), y+h*.56, z);
        };
        face([[-.34,-.19],[-.29,.21],[.34,.21],[.29,-.19]], ink, .006);
        for (const i of [-1,0,1]) {
          const c = i*.178;
          face([[c-.089,-.135],[c-.046,.15],[c+.089,.15],[c+.046,-.135]], i ? gold : cream, .012);
        }
        p.box(ochre, x, y+h+.004, z+sign*d*.32, w*.7, .012, .055);
        p.box(cream, x, y+h+.006, z+sign*d*.32+.035, w*.7, .013, .02);
        p.box(ochre, x, y+h*.32, z+sign*(v+.004), w*.68, .058, .012);
      }
    }
  }
}

function decorate(scene, world) {
  const p = new Parts();
  bridgeGuards(p, world);
  for (const s of [-1, 1]) {
    const color = s < 0 ? cobalt : red;
    for (const x of [-58,-48,-24,24,48,58]) banner(p, x, 3.9, s * 21.19, s > 0 ? Math.PI : 0, x < 0 ? cobalt : red, .92);
    for (const t of [-1, 1]) {
      banner(p, s * 9.93, 3.6, 26 + t * 6.7, -s * Math.PI / 2, s < 0 ? royal : red, 1.36);
      const x = s * 40, z = t * 11.54;
      for (const i of [-1,1]) {
        const cx = x + i * 5.21;
        p.box(royal, cx, 1, z, 2.32, 1.9, .15);
        p.box(gold, cx, 2, z, 2.32, .17, .15);
        p.box(gold, cx, 4.89, z, 2.32, .4, .15);
      }
    }
    for (const [x,w] of [[-51,22],[-24,16],[51,22],[24,16]]) {
      for (const y of [.23,5.74]) p.box(ochre, x, y, 22 * s, w + .08, .42, 1.6);
      p.box(gold, x, 5.58, 22 * s, w + .14, .14, 1.65);
      for (const end of [-1,1]) {
        const u = x + end * (w / 2 - .65);
        p.box(x < 0 ? royal : red, u, 2.98, s * 22, 1.22, 5.06, 1.58);
        p.box(gold, u, 2.99, s * 22, .14, 4.95, 1.64);
      }
    }
    for (let x = -72; x < 73; x += 2) {
      p.box(Math.abs(x) % 4 ? gold : ink, x, .013, s * 7.39, 1.99, .022, .23);
    }
  }
  const rim = new THREE.Mesh(p.geometry(), new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide, flatShading: true,
  }));
  rim.name = 'House colors';
  rim.castShadow = rim.receiveShadow = true;
  scene.add(rim);
}

export function crownFortress(scene, world, sky, addJumpPad) {
  skyline(scene, sky);
  valley(scene,world);
  decorate(scene, world);
  const jets = new Parts();
  for (const s of [-1, 1]) {
    const x = 28 * s, z = -4.85 * s;
    const { pad } = addJumpPad(scene, world, x, -4, z, 27, 7.15 * s, 0, aqua);
    Object.assign(pad, {
      canalJet: true, contactBounce: true, contactRadius: 1.55, contactMinY: -4.1, contactMaxY: -2.35,
      onTrigger(ch) {
        ch.vel.z = (z - ch.pos.z) * .5;
        ch.vel.x = (s * 40 - ch.pos.x) * .62;
        ch._canalLaunch = true;
      },
    });
    world.manualLinks.push([x, -4, z, 40 * s, 6.8, -5 * s, true]);
    for (const [y, r, c] of [[-3.04,1.67,cream],[-2.93,1.38,aqua],[-2.74,1.12,cream]]) {
      jets.paint(new THREE.TorusGeometry(r, .072, 5, 24).rotateX(Math.PI / 2), c, x, y, z);
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, u = Math.cos(a), v = Math.sin(a);
      jets.link(aqua, [x + u * 1.4,-2.98,z + v * 1.4], [x + u,-1.65,z + v], .1, .03);
      jets.oval(cream, x + u * .88, -1.37 + Math.sin(i * 5) * .5, z + v * .88, .085,.2,.085,6);
    }
  }
  const spouts = new THREE.Mesh(jets.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  spouts.name = 'Canal jump jets';
  scene.add(spouts);
  world.anim.push((dt,t) => {
    spouts.position.y = .08 + .08 * Math.sin(t * 7);
    spouts.material.color.setScalar(1.4 + .5 * Math.sin(t * 3));
  });
}

// The battlement opens onto the valley. Low rails are solid and can be jumped.
export function outerWalks(scene, world, stone, { addBox, wp, pk }) {
  const box = (x,y,z,w,h,d,color,tex = 'fortress-stone') =>
    addBox(scene,world,x,y,z,w,h,d,color,{ tex });
  const rail = (x,y,z,w,d) => box(x,y + .52,z,w,1.04,d,stone.gold);
  for (const s of [-1, 1]) {
    // Walk below the arcade, up on the deck, or outside on the two-span balcony.
    box(0,-2.75,s*45.8,154,5.5,1.6,stone.perimeter);
    rail(0,0,s*45.34,154,.68);
    for (const [x,w,h] of [[-74,5,6.9],[-67,5,10.4],[-51,2.3,4.4],[-35,2,4.4],[-12,2.1,4.4],
      [4,2.25,4.4],[21,2.4,4.4],[30,10,10.9],[48,2.3,4.4],[61,4,4.8],[74,5,6.8]]) {
      box(s*x,(h + 1.04)/2,s*46.85,w,h - 1.04,3.7,stone.perimeter);
      if (h > 5) box(s*x,h+.22,s*46.85,w+.38,.44,4.06,stone.gold);
    }
    for (const [a,b] of [[-64.5,-42],[-36,-22],[-16,25],[35,55]]) rail(s*(a+b)/2,5,s*45.19,b-a,.56);
    for (const x of [-39,-19]) {
      box(x*s,4.63,s*48.625,6,.74,6.75,stone.royalMid,'fortress-deck');
      for (const end of [-1,1]) rail((x + end * 2.81)*s,5,s*48.625,.38,6.75);
      wp(world,x*s,5,43.5*s);
      wp(world,x*s,5,48*s);
      wp(world,x*s,5,54.6*s);
    }
    box(-29*s,4.51,55*s,26,.98,6,stone.royal,'fortress-deck');
    rail(-29*s,5,s*57.77,26,.46);
    rail(-29*s,5,s*52.22,14,.44);
    for (const x of [-41.8,-16.2]) rail(x*s,5,s*54.77,.4,5.54);
    for (const x of [-37,-21]) {
      box(s*x,-14,55*s,3.8,36,4.8,stone.perimeter);
      box(s*x,5.87,56.44*s,2,1.74,1.9,stone.sandstone);
    }
    wp(world,-29*s,5,54.6*s);
    pk(world,'shield',-29*s,5.2,54.6*s);

    // The ramp out of the moat continues onto a lookout above the falls.
    for (const t of [-1,1]) {
      box(78*s,-2.85,t*25,2,5.7,42,stone.perimeter);
      rail(77.35*s,0,t*25,.7,42);
    }
    box(s*78.8,6,20*s,3.6,9.92,10,stone.perimeter);
    box(s*78.8,11.19,20*s,4,.46,10.4,stone.gold);
    box(s*81,-.39,0,8,.78,8,stone.royalMid,'fortress-deck');
    box(s*90,-.51,0,10,1.02,15,stone.royal,'fortress-deck');
    box(s*90,-17,0,8,31.94,12,stone.perimeter);
    rail(s*94.78,0,0,.44,15);
    for (const t of [-1,1]) {
      rail(s*81,0,t*3.8,8,.4);
      rail(s*89.78,0,t*7.3,9.56,.4);
      rail(s*85.2,0,t*5.55,.4,3.1);
      box(s*92.2,1.05,t*4.9,2.6,2.1,2.4,stone.sandstone);
    }
    wp(world,s*76,0,0); wp(world,s*82,0,0); wp(world,s*89.6,0,0);
    pk(world,'speed',s*90,.2,0);
  }
}

const cliff = [[0,1.29,0x265581],[.25,1.05,0x2d5789],[.59,.95,0x566592],[.68,.86,0x977678],[.84,.83,0xd09977],[.9,.87,0x657752],[.946,.896,0x8bb441],[1,.76,0xa8cc56]];

function aqueduct(p, start, end, h, count) {
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const len = Math.hypot(dx, dz), width = len / count;
  const yaw = Math.atan2(-dz,dx), cx = (start[0]+end[0])/2, cz = (start[1]+end[1])/2;
  const wall = new THREE.Shape().moveTo(-len/2,h).lineTo(len/2,h).lineTo(len/2,-36);
  for (let i = 0; i < count; i++) {
    const x = len/2 - width * (i + .5), r = .39 * width;
    wall.lineTo(x+r,-36).lineTo(x+r,h-4-r);
    wall.absarc(x,h-4-r,r,0,Math.PI,false);
    wall.lineTo(x-r,-36);
  }
  wall.lineTo(-len/2,-36).closePath();
  const arch = new THREE.ExtrudeGeometry(wall,{ depth:5,bevelEnabled:false,curveSegments:5 });
  p.paint(arch.translate(0,0,-2.5).rotateY(yaw),0xdab095,cx,0,cz);
  p.paint(new THREE.BoxGeometry(len,1.2,6.1).rotateY(yaw),cream,cx,h+.6,cz);
  p.paint(new THREE.BoxGeometry(len,.86,5.8).rotateY(yaw),royal,cx,h+1.61,cz);
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const x = start[0]+dx*t, z = start[1]+dz*t;
    p.paint(new THREE.BoxGeometry(4,2.77,7.7).rotateY(yaw),gold,x,h-.64,z);
    p.paint(new THREE.BoxGeometry(width*.28,7,6.7).rotateY(yaw),0x765570,x,-31.96,z);
    p.paint(new THREE.BoxGeometry(width*.32,.76,7.1).rotateY(yaw),ochre,x,-28.3,z);
    p.oval(0x408394,x,-33.52,z,width*.27,1.16,5.6,8);
  }
}

function falls(scene, world, p, x, z, side, width, h, r) {
  const yaw = Math.atan2(-x,-z);
  const u = Math.sin(yaw), v = Math.cos(yaw), px = x + u*r, pz = z + v*r;
  p.paint(new THREE.BoxGeometry(width,1.3,r * .98).rotateY(yaw),0x35bbe1,px-u*r*.42,h+.13,pz-v*r*.42);
  const drop = h + 33, run = r * .32;
  function flow(geo) {
    const position = geo.attributes.position;
    for (let j=0;j<position.count;j++) {
      const y = .5-position.getY(j)/(drop+1);
      position.setZ(j,position.getZ(j)+run*Math.sqrt(y+.02));
    }
    geo.computeVertexNormals();
    return geo.rotateY(yaw);
  }
  for (let i=0; i<9; i++) {
    const s = width*(i-4)/9, d = Math.cos(i*125)*.21;
    const a = px + u*d + v*s, b = pz + v*d - u*s;
    const color = i%4 === 1 ? 0xacfaff : i%3 ? 0x41d6ff : 0x30a2ec;
    p.paint(flow(new THREE.BoxGeometry(width/8,drop+1,1.5,1,8)),color,a,h-drop/2+.29,b);
    p.oval(0xbdfaff,a+u*.54,h+.46,b+v*.54,1.25,1,1.25,6);
    p.oval(0xeaffff,a+u*run,-32.5,b+v*run,3,1.4+Math.sin(i),3.1,6);
  }
  const foam = new Parts();
  for (let i=0; i<24; i++) {
    const t = i/24;
    foam.box(0xbafaff,Math.sin(153*t)*width*.45,-t*(drop-9),
      run*Math.sqrt((t*(drop-9)+6)/drop),.3,.4+Math.cos(i*7)**2*3.2,.12);
  }
  const sheet = new THREE.Mesh(foam.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  sheet.position.set(px+u*1.03,h-4,pz+v*1.03);
  sheet.rotation.y = yaw;
  scene.add(sheet);
  world.anim.push((dt,t) => { sheet.position.y = h-4 - ((t * 13 + side) % 3.6); });
}

const islands = [
  [-124,83,19,7],[42,170,32,14],[144,-135,30,13],[-33,-155,23,4],
  [177,27,21,5],[-156,-76,27,12],[-94,-93,12,4],[94,-115,11,3],[-39,132,9,-6],
];

function reservoir(scene,world) {
  const geo = new THREE.PlaneGeometry(480,480,100,100).rotateX(-Math.PI/2);
  const pos = geo.attributes.position, bank = new Float32Array(pos.count);
  for (let i=0;i<pos.count;i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    if (Math.abs(x)>239) x *= 2.4;
    if (Math.abs(z)>239) z *= 2.4;
    pos.setXYZ(i,x,-33,z);
    let d = Math.max(Math.abs(x)-76, Math.abs(z)-45);
    for (const [u,v,r] of islands) d = Math.min(d, Math.sqrt((x-u)**2+(z-v)**2)-r*1.15);
    bank[i] = Math.min(d,65);
  }
  geo.setAttribute('bank',new THREE.BufferAttribute(bank,1));
  const clock={value:0};
  const lake = new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`
      attribute float bank;
      varying float shore, distanceToEye;
      varying vec2 p;
      void main(){
        p = position.xz;
        shore = bank;
        vec4 eye = modelViewMatrix*vec4(position,1.);
        distanceToEye = -eye.z;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 p;
      varying float shore, distanceToEye;
      uniform float clock;
      void main(){
        float wave = sin(dot(p,vec2(.17,.074))+clock*.49)+sin(dot(p,vec2(.061,-.176))+clock*.72);
        float ripple = sin(p.y*1.64+.56*sin(p.x*.71)+clock*1.51+wave);
        float stream = sin(p.y*2.17-.82*sin(p.x*1.3)+clock*1.8);
        float coast = shore + wave*1.2 + ripple*.5;
        vec3 c = mix(vec3(.012,.13,.4),vec3(.014,.57,.67),1.-smoothstep(4.,47.,coast));
        c *= .94+wave*.085+ripple*.056+stream*.04;
        float shelf = 1.-smoothstep(0.,16.,coast);
        c = mix(c,vec3(.022,.163,.266),shelf*.87);
        float froth = smoothstep(.62,1.,sin(coast*1.73-clock*2.+ripple*.7));
        c += (.14+.36*froth)*vec3(.42,1.,1.)*(1.-smoothstep(.4,7.,abs(coast)));
        c += vec3(.39,.68,.95)*smoothstep(1.75,2.,ripple+stream)*smoothstep(-1.,1.,wave);
        c = mix(c,vec3(.24,.555,.82),smoothstep(38.,250.,distanceToEye));
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  lake.name='Reservoir';
  scene.add(lake);
  world.anim.push((dt,t)=>{ clock.value=t; });
}

function balloon(scene,world,x,y,z,size,panels) {
  const p = new Parts();
  const profile = [[-6,1.08],[-4.6,1.92],[-1.4,4.21],[.91,4.92],[3.5,4.21],[5.4,2.42],[6,.05]];
  for (let i=0;i<16;i++) {
    for(let j=1;j<profile.length;j++) {
      const [y0,r0]=profile[j-1], [y1,r1]=profile[j];
      const g=new THREE.CylinderGeometry(r1,r0,y1-y0,2,1,true,i*Math.PI/8,Math.PI/8);
      p.paint(g,panels[(i+(j===3?1:0))%panels.length],0,(y0+y1)*.5,0);
    }
  }
  p.box(ochre,0,-8.45,0,1.63,1.25,1.63);
  p.box(gold,0,-7.91,0,1.88,.31,1.88);
  p.oval(0xff5a12,0,-6,0,.55,.95,.55,7);
  for (const i of [-1,1]) for(const j of [-1,1]) {
    p.link(ink,[i*.78,-8,j*.78],[i*.98,-5.21,j*.98],.065);
  }
  const envelope = new THREE.Mesh(p.geometry(),new THREE.MeshLambertMaterial({ vertexColors:true,side:THREE.DoubleSide }));
  envelope.name='Race balloon';
  envelope.material.onBeforeCompile = radialFog;
  envelope.scale.setScalar(size);
  envelope.position.set(x,y,z);
  scene.add(envelope);
  world.anim.push((dt,t)=>{
    envelope.position.set(x+Math.sin(t*.061)*14,y+Math.sin(t*.29)*1.84,z+Math.sin(t*.04)*7);
    envelope.rotation.set(0,t*.074,.034*Math.sin(t*.6));
  });
}

function valley(scene,world) {
  const hills = new Landscape(scene, 33109), random = hills.random;
  hills.ridge(358,-46,115,[0x455aab,0x566bc0,0x7086c9,0xe3f4ff],192);
  hills.ridge(279,-48,70,[0x345b92,0x3677a1,0x479e9b,0x77a1a3],163);
  const p = new Parts();
  reservoir(scene,world);
  balloon(scene,world,16,32,-144,1.35,[red,cream,gold,royal]);
  balloon(scene,world,-123,39,-106,1.64,[cobalt,cream,red,gold]);
  balloon(scene,world,159,28,77,1.2,[gold,red,cream,red]);
  balloon(scene,world,-38,33,164,1.6,[cobalt,aqua,cream,royal]);
  // The playable island drops straight into a blue gorge.
  p.box(0x465c85,0,-19.3,0,153.99,28.54,89.99);
  for (const s of [-1,1]) {
    p.box(0x435789,0,-3,s*26.47,153.98,3.97,36.98);
    p.box(0x414f87,s*78.4,-16,20*s,3.7,34,9.82);
    p.box(0x4560a1,s*77.83,-18.25,0,2.28,29.1,87.88);
  }
  for (let i = 0; i < 104; i++) {
    const s = i % 2 ? 1 : -1;
    const east = i % 4 > 1;
    const x = east ? 75*s : random()*150-75;
    const z = east ? random()*90-45 : s*44;
    const r = 2+random()*9, top = -6 - random()*19;
    hills.mound(x,z,r,-36,top,cliff,8);
    if (random()<.72) hills.pine(x,top - .2,z,2 + random() * 4.2,0x1a5652,0x67ad42);
  }
  for (let i = 0; i < 23; i++) {
    const a = i * Math.PI * 2/23, d = 181 + random() * 76;
    const x = Math.cos(a) * d, z = Math.sin(a) * d * .96;
    const y = -22 + random() * 24, r = 8 + random()*21;
    hills.mound(x,z,r,-40,y,cliff);
    for (let j = 0; j < 14; j++) {
      const u = random()*Math.PI*2, v = .66 * r * Math.sqrt(random());
      hills.pine(x + Math.cos(u)*v,y-.12,z+Math.sin(u)*v,3+random()*11,0x083e5e,0x83ca46);
    }
  }
  for (const [x,z,r,h] of islands) {
    hills.mound(x,z,r,-37,h,cliff,14);
    for (let i=0;i<22;i++) {
      const a = random() * Math.PI * 2, d = r*(.29 + random()*.37);
      hills.pine(x+Math.cos(a)*d,h-.38,z+Math.sin(a)*d,3.2+random()*7,0x246956,0x9ed643);
    }
    for (let i=0;i<11;i++) {
      const a=i*2.4, dx=Math.sin(a), dz=Math.cos(a);
      if (dx*x+dz*z < -.92*Math.hypot(x,z)) continue;
      const d=r*(.72+random()*.47);
      const reach=(h+34)*(.07+.72*random());
      const u=x+dx*d, v=z+dz*d, top=-33+reach;
      hills.mound(u,v,r*(.09+random()*.18),-36,top,cliff,6);
      if (reach>11) hills.pine(u,top-.16,v,2+random()*4,0x235857,0x85bf3e);
    }
  }
  aqueduct(p,[-124,83],[42,170],6,8);
  aqueduct(p,[-156,-76],[-33,-155],2,7);
  aqueduct(p,[144,-135],[177,27],3,6);
  for (const [x,z,r,h] of [[-124,83,4,17],[42,170,6,33],[144,-135,6.4,30],[-156,-76,5.1,23],
    [177,27,4.4,19],[-33,-155,3.8,17],[94,-115,3.2,13]]) {
    spire(p,x,z,r,h,x < 0 ? cobalt : red);
    if (r >= 5) {
      p.box(cream,x,h * .38,z,5.1*r,h*.7,2*r);
      for (const s of [-1,1]) spire(p,x+s*r*2.25,z,r*.62,h*.76,gold);
    }
  }
  falls(scene, world, p, -124,83,1,8,7,20);
  falls(scene, world, p, 144,-135,3,12,13,32);
  falls(scene, world, p, -33,-155,2,10,4,24);
  const terrain = hills.finish('Crown valley');
  const lands = new THREE.Mesh(p.geometry(),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true}));
  lands.name = 'Outer dukedoms';
  for (const mesh of [terrain,lands]) {
    mesh.material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', '')
        .replace('#include <tonemapping_fragment>', `
        #ifdef USE_FOG
        float range = length(horizonRay);
        vec3 mist = mix(vec3(.27,.63,.88),vec3(.47,.73,1.),smoothstep(125.,360.,range));
        float haze = .69 * smoothstep(45.,440.,range) + .25 * smoothstep(23.,202.,range);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mist, haze);
        #endif
        #include <tonemapping_fragment>`);
      radialFog(shader);
    };
  }
  scene.add(lands);

  const flock = new Parts();
  for (let i=0; i<12; i++) {
    const x = random()*34, y = random()*5, z = random()*8;
    for (const s of [-1,1]) {
      flock.link(0xfff6da,[x,y,z],[x+s*.76,y+.35,z-.08],.12,.086,4);
      flock.link(0xfff6da,[x+s*.76,y+.35,z-.08],[x+s*1.57,y+.13,z-.36],.089,.015,4);
    }
  }
  const birds = new THREE.Mesh(flock.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  birds.name = 'Gulls over the falls';
  birds.material.onBeforeCompile = radialFog;
  scene.add(birds);
  world.anim.push((dt, t) => {
    birds.position.set(138 * Math.sin(t * .071), 21 + 4 * Math.cos(t * .45), 98 * Math.cos(t * .071));
    birds.rotation.y = t*.071 + .53;
  });
}
