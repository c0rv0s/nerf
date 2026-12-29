import * as THREE from 'three';
import { EnvironmentBatch } from './environment-design.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Continuous courses across adjacent wall pieces. Every fourth course carries a cipher.
function basalt(floor) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#120f27';
  g.fillRect(0, 0, 512, 512);
  let seed = 31;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let row = 0; row < 4; row++) {
    const w = floor ? 128 : 256;
    const y = row * 128;
    for (let x = !floor && row % 2 ? -128 : 0; x < 512; x += w) {
      const v = (floor ? 29 : 36) + random() * 5;
      const gradient = g.createLinearGradient(x, y, x + w * .25, y + 128);
      gradient.addColorStop(0, floor ? 'hsl(239 39% ' + v + '%)' : 'hsl(263 44% ' + v + '%)');
      gradient.addColorStop(1, floor ? 'hsl(249 48% 24%)' : 'hsl(251 44% 20%)');
      g.fillStyle = gradient;
      g.fillRect(x + 1, y + 1, w - 2, 126);
      g.strokeStyle = floor ? '#6f6baa' : '#977ac5';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x + 2, y + 120); g.lineTo(x + 2, y + 3); g.lineTo(x + w - 4, y + 3); g.stroke();
      g.save();
      g.beginPath(); g.rect(x + 3, y + 5, w - 5, 121); g.clip();
      for (let i = 0; i < 17; i++) {
        const u = x + w * random(), t = y + 128 * random();
        g.fillStyle = random() > .5 ? '#ffffff08' : '#180e3616';
        g.beginPath(); g.moveTo(u, t); g.lineTo(u + 130 * random(), t - 60); g.lineTo(u - 50 * random(), t - 4); g.fill();
      }
      g.restore();
      if (!floor && row === 3) {
        for (const d of [15, 100]) {
          g.fillStyle = '#9373a7'; g.fillRect(x, y + d, w, 4);
          g.fillStyle = '#331b58'; g.fillRect(x, y + d + 4, w, 5);
        }
        for (let i = 0; i < 4; i++) {
          const u = x + 32 + 64 * i, t = y + 62;
          g.strokeStyle = i === 1 ? '#e6ba89' : '#8566b5'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(u + 16, t); g.lineTo(u, t - 21); g.lineTo(u - 16, t); g.lineTo(u, t + 21);
          if (i === 1) g.closePath();
          g.stroke();
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function masonry(world) {
  for (const [key, geos] of Object.entries(world._geoGroups)) {
    if (!/:(rock|panel)$/.test(key)) continue;
    for (const { attributes: { normal, color, position, uv } } of geos) {
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        const top = normal.getY(i), side = !!normal.getX(i);
        uv.setXY(i, (side ? z : x) / 6, (top ? z : y) / 6);
        const v = top > 0 ? 1.12 : top < 0 ? .42 : .48 + .69 * Math.min(1, Math.abs(y) / 5);
        if (y < -1) color.setXYZ(i, v * .64, v, v * 1.24);
        else if (side) color.setXYZ(i, v * 1.18, v * .74, v);
        else color.setXYZ(i, v, v, v * 1.22);
      }
    }
  }
  const paint = map => ({ polygonOffset = false, polygonOffsetFactor = 0, polygonOffsetUnits = 0 }) => new THREE.MeshBasicMaterial({
    map, vertexColors: true, polygonOffset, polygonOffsetFactor, polygonOffsetUnits,
  });
  return { panel: paint(basalt(true)), rock: paint(basalt(false)) };
}

function guardianRelief(map,charge) {
  const m=new THREE.MeshBasicMaterial({map,color:new THREE.Color(1.32,1.32,1.32)});
  m.onBeforeCompile=s=>{
    s.uniforms.charge=charge;
    const varying='varying vec3 panelPos;varying vec3 across;\n';
    s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      panelPos=(modelMatrix*vec4(transformed,1.)).xyz;
      across=vec3(normal.z,0.,-normal.x);`);
    s.fragmentShader=varying+'uniform float charge;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 ray=cameraPosition-panelPos;
      float look=dot(normalize(ray),across)*.018;
      float nearWall=1.-smoothstep(8.,23.,length(ray));
      vec2 pt=vMapUv-.5;
      float eyes=1.-smoothstep(.031,.047,length(vec2(abs(pt.x)-.077,pt.y-.013)));
      float slit=1.-smoothstep(.002,.006,abs(abs(pt.x-look)-.077));
      float turquoise=smoothstep(.18,.76,diffuseColor.g-diffuseColor.r*.7);
      float gem=1.-smoothstep(.097,.192,length(vec2(pt.x*2.,pt.y-.117)));
      diffuseColor.rgb+=charge*(vec3(1.,.12,.66)*gem+turquoise*vec3(.14,2.,1.75));
      diffuseColor.rgb+=nearWall*eyes*turquoise*vec3(.08,1.8,2.);
      diffuseColor.rgb*=1.-.97*eyes*slit*turquoise*nearWall;`);
  };
  m.customProgramCacheKey=()=>'guardian-relief';
  return m;
}

export function lightLabyrinth(scene, world, guardian) {
  const batch = new EnvironmentBatch(scene);
  const paint = (color, gain = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain) });
  const brass = paint(0xe9a45e), gold = paint(0xffdf89), glow = paint(0x4aeaeb, 2.8);
  const rune = paint(0xaa5eff, 2.1), ink = paint(0x25143f), lava = paint(0xff6c32, 2.1);
  const charge={value:0};
  const relief=guardian ? guardianRelief(guardian,charge) : null;
  world.wakeGuardians=()=>{charge.value=1;};
  scene.add(new THREE.HemisphereLight(0xc6b7ff, 0x965199, 1.28));
  scene.fog = new THREE.Fog(0x362060, 29, 119);

  function mural(x, y, z, w, yaw) {
    if (!relief) return;
    batch.add(new THREE.PlaneGeometry(w, w / 2).rotateY(yaw).translate(x, y, z), relief);
    for (const s of [-1, 1]) {
      batch.box(x, y + s * (w / 4 + .09), z, w + .56, .18, .16, brass, yaw);
      batch.box(x, y + s * (w / 4 + .22), z, w * .94, .05, .09, glow, yaw);
    }
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      mural(33.6 * s, 3, t * 10.04, 9.5, t === 1 ? 0 : Math.PI);
      mural(14.04 * t, 3, 30.5 * s, 8.2, t * Math.PI / 2);
    }
    mural(0, 3, 44.04 * s, 10, s === 1 ? 0 : Math.PI);
    mural(0, -3.6, 5.952 * s, 7, s === 1 ? Math.PI : 0);
    for (const x of [-33, -26, -16, -10, 10, 16, 26, 33]) {
      batch.box(x, -3.5, 5.921 * s, .47, 5, .15, ink);
      batch.box(x, -3.5, 5.817 * s, .09, 4.8, .08, glow);
    }
    batch.box(0, -.2, 2.01 * s, 5, .14, .11, glow);
    batch.box(-21, -5.25, 1.43 * s, 10.4, .04, .12, lava);
    for (const t of [-1, 1]) {
      batch.box(28 * s, .03, -28 * s + 4.62 * t, 9.45, .04, .21, lava);
      batch.box(28 * s + 4.62 * t, .03, -28 * s, .21, .04, 9.02, lava);
    }
  }
  for (let i = 0; i < 4; i++) {
    const yaw = i * Math.PI / 2, u = Math.sin(yaw), v = Math.cos(yaw);
    const box = (t, y, r, w, h, d, m) => batch.box(u * r + t * v, y, v * r - t * u, w, h, d, m, yaw);
    mural(48.95 * u, 8.15, 48.95 * v, 12.5, yaw + Math.PI);
    for (const t of [-46, -36, -25, -10, 10, 25, 36, 46]) {
      box(t, 6, 48.93, 1.8, 12, .18, ink);
      box(t, 6, 48.79, .14, 9.5, .1, rune);
      for (const s of [-1, 1]) {
        box(t + s * .77, 6, 48.8, .13, 11.94, .14, brass);
        box(t, 6 + s * 5, 48.71, 2.2, .31, .42, gold);
      }
    }
    for (const y of [.48, 11.5]) box(0, y, 48.88, 97.5, .09, .055, rune);
    for (const t of [-10.55, 10.55]) {
      box(t, .42, 18.66, 14.7, .14, .07, brass);
      box(t, 5.73, 18.64, 14.7, .12, .06, gold);
      box(t, 5.49, 18.64, 14.7, .04, .055, glow);
    }
    box(0, 5.27, 12.35, 24.6, .09, .08, glow);
    box(0, 5.04, 12.36, 24.6, .09, .1, brass);
    box(0, .63, 4.8, 9.48, .024, .13, brass);
    box(0, .63, 2.64, 5.25, .024, .1, glow);
    for (const r of [14, 21, 43]) {
      box(0, 11.9, r, r * 2 - .1, .1, .24, ink);
      box(0, 11.82, r, r * 2 - .3, .035, .08, r === 14 ? glow : rune);
    }
    for (const t of [-1, 1]) {
      for (const r of [17.34, 27.26]) {
        const dz = r < 20 ? -1 : 1;
        box(t * 2.54, 3.01, r, .78, 5.95, .11, ink);
        box(t * 2.27, 3, r + dz * .1, .11, 5.92, .13, brass);
        for (const y of [.62, 2.99, 5.4]) box(t * 2.63, y, r + dz * .08, .14, y === 2.99 ? 3.58 : .7, .09, glow);
      }
    }
  }
  for (const [height, radius, mat, sides] of [[11.8, 9.5, brass, 12], [11.77, 9.1, glow, 12], [11.66, 6.4, rune, 6],
    [11.6, 5, gold, 36], [11.63, 2.9, glow, 36], [-5.93, 2.5, glow, 16], [-5.94, 2.88, brass, 16]]) {
    batch.add(new THREE.TorusGeometry(radius, .07, 5, sides).rotateX(Math.PI / 2).translate(0, height, 0), mat);
  }
  for (let j = 0; j < 12; j++) {
    const a = Math.PI / 6 * j, u = Math.cos(a), v = Math.sin(a);
    batch.beam(V(u * 5, 11.6, v * 5), V(u * 9.05, 11.6, v * 9.05), .045, brass);
    batch.add(new THREE.OctahedronGeometry(.38).scale(.8, 2.55, .8).translate(8.15 * u, 11, 8.15 * v), glow);
  }
  // Nested angular rays repeat above every entrance, keeping the maze symmetric.
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const polar=(r,offset=0)=>V(Math.cos(a+offset)*r,11.88,Math.sin(a+offset)*r);
    for(const s of [-1,1]) {
      batch.beam(polar(10.05),polar(11.7,s*.135),.072,brass);
      batch.beam(polar(11.7,s*.135),polar(13.17),.072,brass);
      batch.beam(polar(10.75),polar(12.2,s*.055),.052,rune);
    }
  }
  world.anim.push((dt,t)=>{
    charge.value=Math.max(0,charge.value-dt*.61);
    glow.color.setHex(0x4aeaeb).multiplyScalar(2.2+Math.cos(t*2)*.5+2*charge.value);
    rune.color.setHex(0xaa5eff).multiplyScalar(2.1+charge.value*2.5);
  });
  batch.flush('Guardian friezes');
  return masonry(world);
}
