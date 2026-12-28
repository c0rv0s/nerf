import { Parts } from './toy-parts.js';
import * as THREE from 'three';
import { Landscape, radialFog } from './horizon.js';

// North, south, west, east. Retain the cliff behind each climb, poster and waterfall.
const canopy = [
  [[-54,31,6],[-28,10,3],[-20,17,6],[18,30,4],[58,25,4]],
  [[-38,16,4],[12,33,3],[20,16,6],[54,31,6],[64,7,2]],
  [[-58,29,5],[8,22,4],[20,16,6]],
  [[-22,14,4],[44,35,5]],
];
const grove = [
  [[-48,11,5],[-23,21,7],[23,21,7],[43,9,5]],
  [[-55,10,5],[47,11,6]],
  [[-24,10,6],[47,12,5]],
  [[-39,11,6],[34,9,6]],
];

// A low, continuous sill seals the soil and riverbeds. Cliffs rise only where rooted.
function ridge(side, night) {
  const wall = new THREE.BoxGeometry(168,1,5,112,3,1);
  const { position:p, uv } = wall.attributes;
  const palette = [];
  for (let i=0;i<p.count;i++) {
    const u = p.getX(i), pct = p.getY(i) + .5;
    const phase = u * .23 + side * 18;
    let top = 1.02 + .14 * Math.sin(phase) + .23 * Math.sin(phase * 2.31);
    for (const [anchor,height,half] of (night ? grove : canopy)[side]) {
      const envelope = 1 - THREE.MathUtils.smoothstep(Math.abs(u - anchor),half,half + 8);
      top = Math.max(top,(height + .7 + .6 * Math.cos(phase) + .48 * Math.sin(phase * 3)) * envelope);
    }
    const y = -6 + (top+6)*pct;
    const v = p.getZ(i) - 82.5 - Math.max(0, y - 35) * .6;
    p.setXYZ(i,u,y,v);
    uv.setXY(i,u/15,(pct===1 && wall.attributes.normal.getY(i)>.5 ? v : y)/12);
    const tint = .54 + .39 * pct;
    palette.push(tint * .8, tint, tint * .86);
  }
  wall.setAttribute('color',new THREE.Float32BufferAttribute(palette,3));
  wall.rotateY([0,Math.PI,Math.PI/2,-Math.PI/2][side]);
  // The north and east faces already increase along the authored axis.
  if (side === 1 || side === 2) {
    if (side === 1) wall.scale(-1,1,1);
    else wall.scale(1,1,-1);
    const index = wall.index.array;
    for (let i=0;i<index.length;i+=3) [index[i+1],index[i+2]] = [index[i+2],index[i+1]];
  }
  wall.computeVertexNormals();
  return wall;
}

function driftingSpores(scene,world,random,night) {
  const points = new Float32Array(480 * 3);
  for (let i=0;i<points.length;i+=3) {
    const t = 160 * random() - 80, side = random() > .5 ? 81.5 : -81.5;
    points[i] = i % 2 ? side : t;
    points[i+1] = .78 + 12 * random() ** 2;
    points[i+2] = i % 2 ? t : side;
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  const seeds = new THREE.Points(geo,new THREE.PointsMaterial({
    color:night ? 0x72ffee : 0xffff9f, size:night ? .16 : .12, depthWrite:false,
    transparent:true,opacity:.85, blending:THREE.AdditiveBlending,
  }));
  scene.add(seeds);
  world.anim.push((dt,t) => {
    for (let i=1;i<points.length;i+=3) points[i] = .73 + (points[i] - .73 + dt * (1.25 + (i % 9) * .18)) % 12;
    seeds.position.set(.52*Math.cos(t*1.65),0,.45*Math.sin(t*2.13));
    pos.needsUpdate = true;
  });
}

export function woodline(scene,world,night,{mat,triangleMeshColliderFromMesh}) {
  const rock = mat(night ? 0xc7d1ca : 0xdef5d6, {
    tex: night ? 'mycelium-mossy-slab' : 'canopy-wall',repeat:[1,1],roughness:1,vertexColors:true,
  });
  rock.onBeforeCompile = radialFog;
  for (let i=0;i<4;i++) {
    const mesh = new THREE.Mesh(ridge(i,night),rock);
    mesh.name = night ? 'mycelium-sculpted-rock-boundary' : 'canopy-cliffs';
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
    world.colliders.push(triangleMeshColliderFromMesh(mesh,mesh.name,true));
  }
  world.updraft = { x:82.2,z:82.2 };
  const terrain = new Landscape(scene,night ? 19423 : 8822), rnd=terrain.random;
  const hills = night ? [0x171642,0x1c295a,0x33457a,0x6074a8] : [0x326170,0x30698f,0x558fb5,0xdbf3ff];
  const valley = night ? [0x120f31,0x1f2049,0x212756,0x4a367a] : [0x193b44,0x195149,0x257254,0x79b65d];
  terrain.ridge(night ? 198 : 307,-42,night ? 101 : 139,hills,146);
  const rim = terrain.ridge(night ? 174 : 216,-42,night ? 73 : 85,valley,152);
  for (const [x,y,z] of rim) {
    terrain.pine(x,y-4,z,5+rnd()*18,valley[1],valley[2]);
  }
  for (let i=0;i<79;i++) {
    const a = i*.6981 + rnd() * .5, r = 103 + 65 * rnd();
    const x = Math.cos(a)*r,z=Math.sin(a)*r;
    if (Math.max(Math.abs(x),Math.abs(z)) < 101) continue;
    const tall = 2 + 42*rnd();
    const stem = night ? 0x172044 : 0x19374e;
    const bark = night ? 0x484576 : 0x554442;
    terrain.mound(x,z,3.8,-39,tall,[[0,2,stem],[.72,.86,bark],[1,.51,bark]],6);
    if (night && i%3) {
      const glow = i%2 ? 0xb888ce : 0x67cecc;
      terrain.mound(x,z,7+rnd()*7,tall-2,tall+5,[[0,.3,0x383473],[.3,1,glow],[.5,.98,0x283585],[1,.28,0x428997]]);
    } else {
      const leaf = night ? 0x14616d : 0x508842;
      for (let j=0;j<4;j++) {
        const d = 7 + 7*rnd(), dx = Math.cos(j*2.1)*7, dz = Math.sin(j*2.1)*7;
        terrain.mound(x+dx,z+dz,d,tall-9,tall+6+j,[[0,.36,valley[0]],[.45,1,valley[1]],[.8,.74,leaf],[1,.3,valley[3]]],7);
      }
    }
  }
  const moss = night ? 0x244063 : 0x1d604d;
  for (let i=0;i<385;i++) {
    const a = i * .339, r = 93 + 75 * rnd();
    const x = Math.cos(a)*r, z=Math.sin(a)*r;
    if (Math.max(Math.abs(x),Math.abs(z)) < 90) continue;
    terrain.pine(x,-34,z,21+rnd()*34,valley[0],moss);
  }
  terrain.finish(night ? 'Spore valley' : 'Canopy highlands');
  const basin = new THREE.Mesh(new THREE.CircleGeometry(335,48).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color:valley[0] }));
  basin.position.y=-32;
  basin.material.onBeforeCompile = radialFog;
  scene.add(basin);
  driftingSpores(scene,world,rnd,night);
}

// One continuous bark texture around both faces, with openings in the collider bands.
export function hollowTree(scene, world, x, baseY, z, inner, outer, bands, count, bark) {
  const vertices = [], uv = [], colors = [], indices = [];
  const gold = new THREE.Color(0xff9244).multiplyScalar(2.8);
  const blue = new THREE.Color(0x45edff).multiplyScalar(2.2);
  const mint = new THREE.Color(0x77ffa4).multiplyScalar(2.2);
  const trim = new Parts();
  const step = Math.PI * 2 / count;
  const at = (a,r,h) => [Math.cos(a)*r,h,Math.sin(a)*r];
  function point(a, r, h, side = false) {
    const variation = Math.cos(a * 28 + h * .09) * .092 + Math.sin(a * 12 - h * .12) * .097;
    const d = r + variation + (r === outer ? Math.max(0, .45 - h * .11) : 0);
    vertices.push(...at(a,d,h));
    uv.push(a * 1.27324 + variation * .068 + (side ? (r-inner)*.15 : 0), h * .118);
    const l = .83 + variation * 1.52;
    colors.push(.33*l,.4*l,.72*l);
    return vertices.length/3 - 1;
  }
  function quad(a,b,c,d) { indices.push(a,b,c,c,d,a); }
  for (const [i,[low, high, doors, width]] of bands.entries()) {
    const bottom = low-baseY, top = high-baseY;
    const open = a => doors.some(theta => Math.abs(Math.atan2(Math.sin(a-theta),Math.cos(a-theta))) < width);
    for (let j=0;j<count;j++) {
      const a=j*step;
      if (open(a)) continue;
      const lo=a-step/2, hi=a+step/2;
      for (const theta of [lo,hi]) {
        if (open(theta+(theta-a))) {
          quad(point(theta,inner,bottom,true),point(theta,outer,bottom,true),
              point(theta,outer,top,true),point(theta,inner,top,true));
        }
      }
      for (let m=0;m<3;m++) {
        const l=lo+step*m/3, r=l+step/3;
        for (const h of [bottom,top]) {
          const other = bands[i+(h===bottom?-1:1)];
          if (other && !other[2].some(theta=>Math.abs(Math.atan2(Math.sin(a-theta),Math.cos(a-theta)))<other[3])) continue;
          quad(point(l,inner,h,true),point(l,outer,h,true),point(r,outer,h,true),point(r,inner,h,true));
        }
        for (const depth of [inner,outer]) {
          const n=Math.ceil((top-bottom)/1.6);
          for(let t=0;t<n;t++) {
            const h0=bottom+(top-bottom)*t/n, h1=bottom+(top-bottom)*(t+1)/n;
            const l0=point(l,depth,h0),l1=point(l,depth,h1),r0=point(r,depth,h0),r1=point(r,depth,h1);
            if (depth===outer) quad(l0,l1,r1,r0);
            else quad(l0,r0,r1,l1);
          }
        }
      }
    }
    const hue = i===0 ? mint : i===2 ? blue : gold;
    for (const theta of doors) {
      for (const dir of [-1,1]) {
        const r = dir>0 ? outer+.19 : inner-.21;
        for (const s of [-1,1]) {
          const a=theta+s*(width+.105);
          trim.link(0x43314e,at(a,r,top+.32),at(a,r+dir*.54,top+.74),.28,.17);
          const h=top+.49, d=r+dir*.51;
          trim.oval(0x6646a8,...at(a,d,h+.26),.48,.24,.48);
          trim.oval(hue,...at(a,d,h-.13),.285,.417,.285);
          trim.link(hue,at(a,d,h-.31),at(a,d,h-.86),.13,.016);
          for (let j=0;j<4;j++) {
            const t=a+s*(.02+j*.026);
            trim.oval(hue,...at(t,r+dir*.052,h-.83-j*.45),.084,.108,.084,6);
          }
        }
        const mid=theta, lower=top+.2;
        for (let j=0;j<10;j++) {
          const start=(j-5)/5, end=(j-4)/5;
          const tangent=u=>at(mid+u*width,r,lower+.76*(1-u*u));
          trim.link(hue,tangent(start),tangent(end),.048,.048,5);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const trunk = new THREE.Mesh(geometry,bark);
  trunk.name='Hollow elder';
  trunk.position.set(x,baseY,z);
  trunk.castShadow = trunk.receiveShadow = true;
  const glow=new THREE.MeshBasicMaterial({vertexColors:true});
  const lamps=new THREE.Mesh(trim.geometry(),glow);
  lamps.position.copy(trunk.position);
  lamps.name='Spore lamps';
  scene.add(trunk,lamps);
  world.anim.push((dt,t)=>glow.color.setScalar(.9+.15*Math.sin(t*1.7)));
}
