import { Parts } from './toy-parts.js';
import { addGrindRail } from './grind.js';
import { sequence } from './horizon.js';
import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';
import { newJackpot, JACKPOT_ZONES, JACKPOT_RADIUS, PINBALL_STARTS } from './pinball.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const pink = '#ff277a', cyan = '#16dfff', gold = '#ffcc20', ink = '#110f37', cream = '#fff5cf';
const bright = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const enamel = (color, metalness = .12) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness: .32 });

function artwork(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function print(map) {
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

function star(g, x, y, r, color, points = 5, depth = .45) {
  g.beginPath();
  for (let i = 0; i < points * 2; ++i) {
    const a = i * Math.PI / points;
    const rr = i % 2 ? r * depth : r;
    g.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function label(g, text, x, y, size, maxWidth, fill, stroke = ink) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = 'italic 900 ' + size + 'px Kanit, Impact, sans-serif';
  g.lineWidth = size * .17;
  g.strokeStyle = stroke;
  g.strokeText(text, x, y + size * .05, maxWidth);
  g.fillStyle = fill;
  g.fillText(text, x, y, maxWidth);
}

function checkers(g, x, y, w, size) {
  g.fillStyle = ink;
  g.fillRect(x, y, w, 2 * size);
  g.fillStyle = cream;
  for (let u = 0; u < w; u += size) {
    g.fillRect(x + u, y + (Math.round(u / size) % 2) * size, size, size);
  }
}

function marquee(g, w, h, title, subtitle, color) {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#250d5e'); grad.addColorStop(.48, '#151448'); grad.addColorStop(1, '#680e60');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#ff337622' : '#2e90ff33';
    g.beginPath(); g.moveTo(w / 2, h / 2);
    for (const a of [i, i + .5]) g.lineTo(w / 2 + w * Math.cos(a * TAU / 16), h / 2 + w * Math.sin(a * TAU / 16));
    g.fill();
  }
  checkers(g, 0, 0, w, w / 44);
  checkers(g, 0, h - 2 * w / 44, w, w / 44);
  for (let x = 12; x < w; x += 24) for (const y of [h * .14, h * .86]) {
    g.fillStyle = x % 5 ? gold : cream;
    g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
  }
  for (const x of [.11, .89]) {
    star(g, w * x, h * .5, h * .21, color, 9, .55);
    star(g, w * x, h * .5, h * .125, cream);
  }
  label(g, title, w / 2, h * .36, h * .33, w * .59, cream);
  label(g, subtitle, w / 2, h * .64, h * .34, w * .71, color);
}

function playfield(g, w) {
  g.save(); g.scale(w / 80, w / 80); g.translate(40, 40);
  const gloss = g.createRadialGradient(0, 0, 4, 0, 0, 57);
  gloss.addColorStop(0, '#655296'); gloss.addColorStop(.42, '#453379');
  gloss.addColorStop(.81, '#292361'); gloss.addColorStop(1, '#131542');
  g.fillStyle = gloss; g.fillRect(-40, -40, 80, 80);
  for (let z = -40; z < 40; z += 4) for (let x = -40; x < 40; x += 4) {
    g.strokeStyle = '#17153e85'; g.lineWidth = .044; g.strokeRect(x, z, 4, 4);
    g.fillStyle = '#b1b8ff77';
    for (const i of [.16, 3.84]) for (const j of [.16, 3.84]) {
      g.beginPath(); g.arc(x + i, z + j, .048, 0, TAU); g.fill();
    }
  }
  for (const s of [1, -1]) {
    g.save();
    if (s < 0) g.rotate(Math.PI);
    const color = s > 0 ? cyan : pink;
    for (let i = 0; i < 2; ++i) {
      g.save(); if (i) g.scale(-1, 1);
      for (const [offset, width, c] of [[0, 3, ink], [0, 2, color], [1.6, .2, cream], [-1.9, .42, gold]]) {
        g.beginPath(); g.moveTo(38, 11 + offset); g.lineTo(38, 26);
        g.bezierCurveTo(38, 38 + offset, 27, 41 + offset, 21, 29);
        g.lineTo(13 + offset, 11); g.lineTo(6 + offset, 4);
        g.lineWidth = width; g.strokeStyle = c; g.stroke();
      }
      for (let n = 0; n < 4; ++n) star(g, 24, 19 + n * 3.1, .97, color);
      // Printed flippers lead back to the center lane.
      g.save(); g.translate(14, 17); g.rotate(-.52);
      g.lineCap = 'round';
      for (const [width, c] of [[4.35, ink], [3.78, cream], [3.45, color], [2.7, ink]]) {
        g.strokeStyle = c; g.lineWidth = width;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(8, 0); g.stroke();
      }
      for (let j = 0; j < 4; ++j) star(g, j * 2.2 + .7, 0, .76, gold);
      g.restore(); g.restore();
    }
    for (let z = 9; z < 31; z += 2.2) {
      g.lineWidth = .52; g.strokeStyle = z < 17 ? gold : color;
      g.beginPath(); g.moveTo(-1.22, z); g.lineTo(0, z - .84); g.lineTo(1.22, z); g.stroke();
    }
    for (const x of [-8.5, 8.5]) for (const z of [0, 13.5]) {
      const grad = g.createRadialGradient(x, z, 1.5, x, z, 4.65);
      grad.addColorStop(0, '#040223dd'); grad.addColorStop(1, '#09012600');
      g.fillStyle = grad; g.fillRect(x - 5, z - 5, 10, 10);
    }
    g.restore();
  }
  g.restore();
}

function lanePaint(g, w, h) {
  g.fillStyle = '#312664'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    g.fillStyle = '#201848'; g.fillRect(0, y, w, 4);
    g.fillStyle = '#6a58aa'; g.fillRect(0, y + 4, w, 2);
  }
  for (let x = 40; x < w; x += 64) {
    g.fillStyle = '#786cc8';
    for (let y = 32; y < h; y += 64) g.fillRect(x, y + 10, 4, 4);
  }
}

function buttonPaint(g, w, color) {
  g.translate(w / 2, w / 2);
  for (const [f, c] of [[1, ink], [.94, cream], [.89, color], [.64, ink]]) {
    g.beginPath(); g.arc(0, 0, w * f / 2, 0, TAU); g.fillStyle = c; g.fill();
  }
  for (let i = 0; i < 16; ++i) {
    g.rotate(TAU / 16);
    g.beginPath(); g.arc(0, w * .38, w * .031, 0, TAU); g.fillStyle = cream; g.fill();
  }
  star(g, 0, 0, w * .31, gold, 11, .5);
  star(g, 0, 0, w * .19, cream);
}

function sky(scene, aiTex) {
  const art = aiTex('pinball-grandstand').map?.image;
  const map = artwork(2048, 1280, (g, w, h) => {
    g.fillStyle = '#2b124f'; g.fillRect(0, 0, w, h);
    if (art) g.drawImage(art, 0, h - 684, w, 684);
    const haze = g.createLinearGradient(0, 845, 0, h);
    haze.addColorStop(0, '#28135200'); haze.addColorStop(.35, '#28135273'); haze.addColorStop(1, '#281352da');
    g.fillStyle = haze; g.fillRect(0, 845, w, h - 845);
    const sky = g.createLinearGradient(0, 0, 0, 714);
    sky.addColorStop(0, '#160735'); sky.addColorStop(.836, '#451579'); sky.addColorStop(1, '#6d1d9300');
    g.fillStyle = sky; g.fillRect(0, 0, w, 670);
    for (let i = 1; i < 126; ++i) star(g, (i * 733) % w, (i * i * 7919) % 596, i % 6 ? 2 : 6, cream, 4, .21);
  });
  map.wrapS = THREE.MirroredRepeatWrapping; map.repeat.x = 4;
  map.repeat.y = 3.95; map.offset.y = -.457 * map.repeat.y;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(216, 80, 42), print(map));
  bowl.material.side = THREE.BackSide;
  bowl.material.depthWrite = false; bowl.renderOrder = 980;
  bowl.name = 'Upper deck'; scene.add(bowl);
  scene.background = new THREE.Color('#160735');
}

// The front seats, support trusses and lights sit in front of the distant upper deck.
function grandstand(scene, world) {
  const seats = new Parts(), fan = new Parts();
  const random = sequence(541);
  const jacket = 0x686493, shadow = 0x171339, trim = 0x393179;
  fan.box(jacket,0,.48,0,.73,.93,.43);
  fan.paint(new THREE.IcosahedronGeometry(.363,0),shadow,0,1.172,0);
  fan.box(0xc6b1bd,-.45,1.04,0,.19,1.04,.24,0,.3);
  fan.box(0xfff8ea,-.63,1.62,0,.21,.39,.2,0,.35);
  const beat = { value: 0 };
  world.crowdEnergy = {value:0};
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.uniforms.beat = beat;
    shader.uniforms.crowdEnergy = world.crowdEnergy;
    shader.vertexShader = 'uniform float beat,crowdEnergy;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 seat = instanceMatrix[3].xz;
      float wave = sin(3.7*beat - .238*(seat.x + seat.y));
      float sway = sin(beat*2.6 + seat.x*4.1 + seat.y*13.3);
      transformed.x += sway*.16*position.y;
      transformed.y += crowdEnergy*(.9+.8*sin(beat*10.+seat.x*.4+seat.y*.2));
      transformed.y += (sway*.12 + .37*pow(max(0.,wave),5.))*max(0.,position.y);
    `);
  };
  const crowd = new THREE.InstancedMesh(fan.geometry(),material,1400);
  const pose = new THREE.Object3D();
  let count = 0;
  for (let j=0;j<4;j++) {
    const yaw=j*Math.PI/2, dx=Math.round(Math.sin(yaw)), dz=Math.round(Math.cos(yaw));
    const point=(u,y,v)=>[dz*u-dx*v,y,-dx*u-dz*v];
    const box=(color,u,y,v,w,h,d)=>seats.box(color,...point(u,y,v),dz?w:d,h,dz?d:w);
    const light=j%2?0xff288b:0x13ddff;
    const kit=[light,0xff8c23,0xf7549f,0x694bff,0x8fefff,0xffcc3e,0x3d52bf,0xd2a3fa];
    box(shadow,0,1.23,42.45,85,2.72,4.9);
    for(let row=0;row<5;row++) {
      const r=44.8+row*2.45, y=3.53+row*1.21;
      box(row%2?shadow:trim,0,y-1,r,r*2,2,2.49);
      box(row===0||row===4?light:0x504697,0,y-.22,r-1.22,r*2,.11,.12);
      const n=Math.floor(r/1.39);
      for(let i=-n;i<=n;i++) {
        const u=i*1.39;
        if(Math.abs(u)%14<1.72) {
          box(0xff9e50,u,y+.024,r-1.04,1.37,.06,.18);
          continue;
        }
        if(random()<.11) continue;
        pose.position.set(...point(u+.23*random(),y,r-.32+random()*.32));
        pose.rotation.set(0,yaw+random()*.5-.25+(random()<.5?Math.PI:0),0);
        pose.scale.set(1,.85+random()*.39,1);
        pose.updateMatrix();
        crowd.setMatrixAt(count,pose.matrix);
        crowd.setColorAt(count++,new THREE.Color(kit[Math.floor(random()*kit.length)]).multiplyScalar(.56));
      }
    }
    for(const sign of [-1,1]) {
      const u=19*sign;
      box(shadow,u,15.8,42,.64,26.4,.72);
      box(light,u,16,41.62,.13,26,.09);
      box(shadow,u,29.65,42,8,2.64,.71);
      for(let i=-3;i<=3;i++) for(const y of [29.1,30.21]) {
        box(0xfff6c0,u+i,y,41.55,.74,.73,.24);
      }
      for(const dir of [-1,1]) {
        seats.link(trim,point(u,23,42),point(u+dir*3.6,28.51,42),.22,.22,4);
      }
    }
    for (const v of [27.2,28.5]) box(shadow,0,v,42,84,.21,.27);
    for (let i=-42;i<42;i+=3) seats.link(trim,point(i,27.2,42),point(i+3,28.5,42),.117,.117,4);
    for (let u=-40;u<=40;u+=4) {
      box(light,u,27,42,2.8,.11,.36);
    }
  }
  crowd.name='Stadium wave';
  crowd.count=count;
  const stands=new THREE.Mesh(seats.geometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  stands.name='Pinball stands';
  scene.add(stands,crowd);
  world.anim.push((dt,t)=>{beat.value=t;});
}

export function buildPinball(scene, { newWorld, triangleMeshColliderFromMesh, baseLighting, addBox, addRamp, mergeStatic, wp, pk, aiTex }) {
  const world = newWorld({
    playerSpeed: 11.5, jumpVel: 9.8, gravity: 24,
    waypointLinkDist: 12.2, waypointLinkDy: 2.85, waypointLinkClearance: .5,
    jackpot: newJackpot(), podiumSpot: V(0, 0, 0), startSpot: V(...PINBALL_STARTS[0]),
    toneMappingExposure: .92,
  });
  sky(scene, aiTex);
  grandstand(scene, world);
  scene.environmentIntensity = .32;
  const sun = baseLighting(scene, 0xffecff, 0x886bcb, [-38, 72, 25], 54);
  sun.color.set(0xffe6ce); sun.intensity = 2.35;
  scene.children.find(c => c.isHemisphereLight).intensity = 1.37;
  sun.shadow.mapSize.set(1536, 1536); sun.shadow.normalBias = .09;
  const batch = new EnvironmentBatch(scene);
  const mat = {
    ink: enamel(ink), red: enamel(pink), blue: enamel(cyan), chrome: enamel(0xbfcee8, .67),
    gold: enamel(gold), cream: bright(cream), amber: bright(gold),
    rose: bright(pink), aqua: bright(cyan), violet: enamel(0x6047ac),
    lane: new THREE.MeshStandardMaterial({ map: artwork(512, 512, lanePaint), roughness: .72, vertexColors: true, envMapIntensity: .15 }),
    checker: print(artwork(1024, 64, (g, w) => checkers(g, 0, 0, w, 32))),
    title: print(artwork(1024, 448, (g, w, h) => marquee(g, w, h, 'PINBALL', 'PANIC', gold))),
  };
  const box = (x, y, z, w, h, d, color = 0xe9e5ff) =>
    addBox(scene, world, x, y, z, w, h, d, color, { tex: 'lane' });
  const plane = (x, y, z, w, h, material, yaw = 0) =>
    batch.add(new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z), material);
  const drum = (x, y, z, top, bottom, h, material) =>
    batch.add(new THREE.CylinderGeometry(top, bottom, h, 28).translate(x, y, z), material);
  const disc = (x, y, z, radius, material) =>
    batch.add(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2).translate(x, y, z), material);
  const ring = (x, y, z, radius, thickness, material) =>
    batch.add(new THREE.TorusGeometry(radius, thickness, 6, 40).rotateX(-Math.PI / 2).translate(x, y, z), material);

  world.colliders.push({ type: 'box', min: V(-40, -1, -40), max: V(40, 0, 40) });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: artwork(2048, 2048, playfield), roughness: .8, color: 0xaaaabc, envMapIntensity: .11 }));
  floor.receiveShadow = true; floor.name = 'Playfield'; scene.add(floor);

  // Four low rink walls below the spectator tiers. Clear barriers catch high jumps.
  for (let i = 0; i < 4; ++i) {
    const yaw = i * Math.PI / 2, dx = Math.round(Math.sin(yaw)), dz = Math.round(Math.cos(yaw));
    const point = (u, v) => [dz * u - dx * v, -dx * u - dz * v];
    const [x, z] = point(0, 40.5);
    const side = dx ? .5 : 40.95, end = dz ? .5 : 40;
    world.colliders.push({ type: 'box', min: V(x - side, -1, z - end), max: V(x + side, 22, z + end) });
    const color = i % 2 ? mat.rose : mat.aqua;
    batch.box(x, 1.68, z, 81, 3.42, .99, mat.ink, yaw);
    for (const y of [.24, 2.84, 3.46]) batch.box(x, y, z, 80.8, .17, 1.3, color, yaw);
    for (const u of [-30, -10, 10, 30]) {
      const [cx, cz] = point(u, 39.96);
      plane(cx, 1.62, cz, 20, 1.26, mat.checker, yaw);
    }
    for (let u = -40; u <= 40; u += 5) {
      const [cx, cz] = point(u, 40.25);
      batch.box(cx, 1.76, cz, .24, 3.53, .8, mat.chrome, yaw);
      const [bx, bz] = point(u, 39.8);
      batch.box(bx, 3.13, bz, 1.82, .12, .17, mat.cream, yaw);
    }
    // The raised rails continue along both upper spawn decks.
    const top = dx ? 7.53 : 5.05, width = dx ? 46 : 32;
    batch.box(x, top, z, width, .17, .82, color, yaw);
    for (let u = -width/2; u <= width/2; u += width/8) {
      const [cx, cz] = point(u, 40.53);
      batch.box(cx, (top + 3.38)/2, cz, .2, top - 3.3, .39, mat.chrome, yaw);
    }
    for (const offset of [-4.5, 4.5]) {
      const [px, pz] = point(offset, 42.5);
      batch.box(px, 5.72, pz, .49, 6.7, .49, mat.chrome, yaw);
    }
    const [cx, cz] = point(0, 42.35);
    batch.box(cx, 9.97, cz, 12.72, 5.75, .7, mat.ink, yaw);
    const [sx, sz] = point(0, 41.96);
    plane(sx, 9.97, sz, 12.25, 5.36, mat.title, yaw);
  }

  // Walkable banks have a striped approach and a clear return lane underneath.
  mat.lane.map.wrapS = mat.lane.map.wrapT = THREE.RepeatWrapping;
  const ramp = (x, z, dx, dz, width, height, color) => {
    const alongX = dx !== 0, half = width / 2;
    const forward = (dx || dz) > 0;
    const slope = addRamp(scene, world, {
      axis: alongX ? 'x' : 'z',
      minX: Math.min(x, x + dx) - (alongX ? 0 : half),
      maxX: Math.max(x, x + dx) + (alongX ? 0 : half),
      minZ: Math.min(z, z + dz) - (alongX ? half : 0),
      maxZ: Math.max(z, z + dz) + (alongX ? half : 0),
      h0: forward ? 0 : height, h1: forward ? height : 0,
      color: 0x645aa4, supportPad0: .75, supportPad1: .75,
    });
    const position = (t, lane, h) => V(x + dx * t + (alongX ? 0 : lane), height * t + h, z + dz * t + (alongX ? lane : 0));
    for (const sign of [-1, 1]) {
      const u = sign * (half - .22);
      batch.beam(position(0, u, .01), position(1, u, .01), .145, color, 8);
      for (let j = 1; j <= 6; j++) {
        const t = j / 7;
        batch.beam(position(t - .058, sign * .93, .055), position(t, 0, .055), .094, mat.amber, 6);
      }
    }
    slope.name = 'Bank shot ramp';
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      wp(world, x + dx * t, height * t, z + dz * t);
    }
  };

  const bumperLid = print(artwork(512, 512, (g, w) => buttonPaint(g, w, pink)));
  const launchLid = print(artwork(512, 512, (g, w) => buttonPaint(g, w, cyan)));
  const kicks = [];
  function bumper(x, z, vx, vz, vy) {
    const moving = new THREE.Mesh(new THREE.CylinderGeometry(1.67, 1.84, .35, 28), mat.red);
    moving.position.set(x, .52, z);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(1.66, 36).rotateX(-Math.PI / 2), vx ? launchLid : bumperLid);
    cap.position.y = .18; moving.add(cap); scene.add(moving);
    drum(x, .172, z, 1.86, 2.06, .34, mat.chrome);
    ring(x, .345, z, 1.87, .08, mat.amber);
    ring(x, .033, z, 2.18, .052, vx ? mat.aqua : mat.rose);
    const kick = { mesh: moving, timer: 0 };
    kicks.push(kick);
    world.jumpPads.push({
      x, y: 0, z, r: 1.72, vy, vx, vz,
      contactBounce: true, contactMinY: 0, contactMaxY: .69, contactRadius: 1.62,
      sideImpulse: 1.6, cooldown: .45, pinball: true,
      onTrigger() { kick.timer = .34; },
    });
  }

  function post(x, z, height, team, base = 0) {
    const color = team > 0 ? mat.aqua : mat.rose;
    const painted = team > 0 ? mat.blue : mat.red;
    const y = base + height * .5;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.44, 2.44, height, 16), mat.chrome);
    hull.position.set(x, y, z);
    world.colliders.push(triangleMeshColliderFromMesh(hull, 'bumper', true));
    hull.geometry.dispose();
    drum(x, y, z, 2.18, 2.18, height - .62, mat.chrome);
    for (const end of [-1, 1]) {
      drum(x, y + end * (height / 2 - .31), z, 2.48, 2.48, .53, painted);
      ring(x, y + end * (height / 2 - .18), z, 2.43, .17, mat.ink);
      ring(x, y + end * (height / 2 - .44), z, 2.5, .071, mat.cream);
    }
    drum(x, y, z, 2.34, 2.34, height * .34, mat.ink);
    ring(x, y, z, 2.345, .067, color);
    disc(x, base + height, z, 2.32, bumperLid);
  }

  for (const s of [-1, 1]) {
    const strip = s > 0 ? mat.aqua : mat.rose;
    box(0, 3.56, s * 34, 32, .88, 12);
    batch.box(0, 3.7, s * 27.94, 31.96, .24, .14, strip);
    for (const u of [-1, 1]) {
      ramp(u * 10, s * 16, 0, s * 12, 7, 4, strip);
      post(u * 14.05, s * 32.5, 3.1, s);
      post(u * 15.2, s * 8.4, 3.8, s);
      post(u * 7.8, s * 7.4, 2.68, -s);
      // Offset chicanes shelter the spawn exits and break the diagonal sight lines.
      box(u * 23.6, 1.61, s * 24, 6.8, 3.22, 2.32);
      batch.box(u * 23.6, 2.69, s * 24, 6.88, .54, 2.39, s > 0 ? mat.blue : mat.red);
      batch.box(u * 23.6, 2.38, s * 24, 6.96, .09, 2.43, mat.cream);
      box(u * 23.6, 1.42, s * 6.7, 5.86, 2.84, 2.23);
      batch.box(u * 23.6, 2.46, s * 6.7, 5.95, .36, 2.33, strip);
      bumper(u * 22.8, s * 13, u * 8.35, -s * 4.65, 20.4);
      bumper(u * 6.75, s * 13.6, 0, -s * 12, 15.2);
    }
    // Two entrances from the corners and a central express ramp.
    box(s * 34.5, 5.95, 0, 11, 1.1, 46);
    batch.box(s * 28.92, 6.13, 0, .22, .41, 46.14, strip);
    for (const u of [-1, 1]) {
      ramp(s * 34.5, u * 37, 0, -u * 14, 7, 6.5, strip);
      post(s * 32.3, u * 14.9, 5.42, u);
      box(s * 31.3, 7.58, u * 10, 4.6, 2.16, 2.24);
      batch.box(s * 31.3, 8.4, u * 10, 4.7, .22, 2.32, strip);
    }
    ramp(s * 15, 0, s * 14, 0, 8.6, 6.5, strip);
    // Bank up, carve across the upper deck and return to the floor.
    const endLine = [[-13.28,.16,s*16]];
    const sideLine = [[s*15,.16,-4.08]];
    for (let j=0;j<=20;j++) {
      const a = j*Math.PI/20;
      sideLine.push([s*(29+4.08*Math.sin(a)),6.66,-4.08*Math.cos(a)]);
      if (j<=10) endLine.push([-10.18-3.1*Math.cos(a),4.16,s*(28+3.1*Math.sin(a))]);
      if (j>=10) endLine.push([10.18-3.1*Math.cos(a),4.16,s*(28+3.1*Math.sin(a))]);
    }
    endLine.push([13.28,.16,s*16]);
    sideLine.push([s*15,.16,4.08]);
    addGrindRail(world,endLine);
    addGrindRail(world,sideLine);
    bumper(0, s * 22.5, 0, s * 8.55, 17);
    // Banked cover on the starting platform, with an open central runway.
    for (const u of [-1, 1]) {
      box(u * 4.93, 4.58, s * 29.52, 3.96, 1.16, 1.49);
      batch.box(u * 4.93, 4.98, s * 29.52, 4.02, .225, 1.53, strip);
    }
    for (const [x, z, y] of [
      [0, 34, 4], [-10, 34, 4], [10, 34, 4], [0, 28, 4], [0, 14, 0], [0, 7, 0],
      [0, 20, 0], [0, 26, 0], [0, 34, 0], [34.5, 0, 6.5], [8, 0, 0],
    ]) wp(world, x * s, y, z * s);
    for (const u of [-1, 1]) {
      for (const [x, z] of [[5, 4], [12, 4], [11, 11], [4, 16], [5, 23], [5, 34], [17, 16], [17, 23],
        [17, 30], [23, 35], [29, 35], [27.5, 26], [26.5, 18], [20, 18], [19, 11], [19, 5.5],
        [28, 9], [35, 7], [35, 0], [36, 19], [26, 0]]) {
        wp(world, x * s, 0, z * u);
      }
      for (const z of [6, 11, 18, 22]) wp(world, s * 36.4, 6.5, u * z);
      world.manualLinks.push([s * 36.4, 6.5, u * 6, s * 28, 0, u * 9, true]);
      world.manualLinks.push([s * 10, 4, u * 34, s * 17, 0, u * 30, true]);
    }
  }
  wp(world, 0, 0, 0);
  const prize = print(artwork(512, 512, (g, w) => buttonPaint(g, w, '#563cc0')));
  for (const p of JACKPOT_ZONES) {
    disc(p.x, p.y + .037, p.z, JACKPOT_RADIUS, prize);
    ring(p.x, p.y + .066, p.z, JACKPOT_RADIUS, .077, mat.chrome);
  }

  // Beam the live bank to every approach without obscuring the target.
  const beacon = new THREE.Group();
  const live = bright(gold);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(JACKPOT_RADIUS, JACKPOT_RADIUS, .6, 64, 1, true),
    new THREE.MeshBasicMaterial({ color: gold, side: THREE.DoubleSide, transparent: true,
      opacity: .33, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.add(band);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(JACKPOT_RADIUS, .12, 8, 56).rotateX(-Math.PI / 2), live);
  halo.position.y = .19; beacon.add(halo);
  const pointers = new THREE.InstancedMesh(new THREE.ConeGeometry(.31, .48, 4).rotateX(Math.PI), live, 10);
  for (let j = 0; j < 10; ++j) {
    const a = j * TAU / 10;
    pointers.setMatrixAt(j, new THREE.Matrix4().makeTranslation(Math.cos(a) * 4.55, 0, Math.sin(a) * 4.55));
  }
  beacon.add(pointers); scene.add(beacon);
  world.jackpotBeacon = beacon;

  const boards = artwork(1024, 448, (g, w, h) => marquee(g, w, h, 'JACKPOT', 'CENTER', gold));
  boards.generateMipmaps = false; boards.minFilter = THREE.LinearFilter;
  const boardMaterial = print(boards);
  drum(0, 15.72, 0, 7.62, 7.26, 5.58, mat.ink);
  ring(0, 12.97, 0, 7.45, .17, mat.amber);
  ring(0, 18.58, 0, 7.63, .18, mat.rose);
  drum(0, 12.55, 0, 4.92, 3.69, .72, mat.violet);
  disc(0, 12.18, 0, 3.6, mat.chrome);
  for (let i = 0; i < 4; ++i) {
    const yaw = i * Math.PI / 2, x = Math.sin(yaw), z = Math.cos(yaw);
    batch.box(x * 7.38, 15.72, z * 7.38, 12.3, 5.58, .68, mat.ink, yaw);
    plane(x * 7.74, 15.72, z * 7.74, 11.88, 5.2, boardMaterial, yaw);
    for (const j of [-1, 1]) {
      batch.beam(V(x * 6.56 + j * z * 3.28, 18.34, z * 6.56 - j * x * 3.28),
        V(42 * x + j * z * 19, 29, 42 * z - j * x * 19), .11, mat.ink);
    }
  }
  batch.flush('Pinball hardware');
  for (const object of scene.children) {
    if (object.name !== 'Pinball hardware') continue;
    object.castShadow = object.material === mat.chrome || object.material === mat.ink;
    object.receiveShadow = !object.material.isMeshBasicMaterial;
  }
  mergeStatic(scene, world, { lane: () => mat.lane });
  let lastText;
  world.anim.push((dt, time) => {
    const { zone, progress, contested } = world.jackpot;
    const text = progress === 1 ? 'PAID OUT' : contested ? 'CONTESTED' : zone.name.toUpperCase();
    if (text !== lastText) {
      lastText = text;
      marquee(boards.image.getContext('2d'), 1024, 448, 'JACKPOT', text, contested ? pink : gold);
      boards.needsUpdate = true;
    }
    beacon.visible = progress < 1;
    beacon.position.set(zone.x, zone.y, zone.z);
    const wave = Math.sin(time * 5);
    band.scale.y = 1 + .45 * wave + progress;
    band.position.y = band.scale.y * .32;
    pointers.position.y = 1.28 + .24 * wave;
    pointers.rotation.y = time * .5;
    live.color.set(contested ? pink : gold);
    band.material.color.copy(live.color);
    for (const kick of kicks) {
      if (kick.timer <= 0) continue;
      kick.timer = Math.max(0, kick.timer - dt);
      kick.mesh.position.y = .52 + Math.sin(kick.timer * 18.48) * kick.timer * 1.2;
    }
  });

  for (const [i, start] of PINBALL_STARTS.entries()) {
    const v = V(...start);
    world.spawns.ffa.push(v);
    if (i < 8) world.spawns[i < 4 ? 'blue' : 'red'].push(v);
  }
  for (const s of [-1, 1]) {
    for (const [x, y, z, weapon] of [[1.25, 4, 28.9, 'pulsar'], [18, 0, 20, 'scatter'],
      [-19, 0, 5.8, 'sidewinder'], [36, 6.5, 15.5, 'hyper'], [-35, 0, 0, 'zooka']]) {
      pk(world, 'weapon', x * s, y + .26, z * s, { weapon });
    }
    pk(world, 'health', s * 26, .26, -s * 29);
    pk(world, 'health', s * 35.7, 6.76, -s * 15);
    pk(world, 'shield', -s * 21, .26, s * 29);
    pk(world, 'points', s * 12, .26, s * 12, { amount: 100 });
    pk(world, 'ammo', s * 28.3, .26, s * 12, { weapon: 'pulsar' });
    pk(world, 'speed', s * 5.1, .26, s * 24);
  }
  pk(world, 'weapon', 0, .26, -34, { weapon: 'whomper' });
  pk(world, 'weapon', 0, .26, 34, { weapon: 'parasite' });
  return world;
}
