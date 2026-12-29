import * as THREE from 'three';

// A continuous lane with enamel shoulders and a repeating electric joint.
function railFinish(uniforms) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const band = (y,h,color) => {
    ctx.fillStyle = color;
    ctx.fillRect(0,y,512,h);
  };
  band(0,64,'#242239');
  band(11,42,'#ff570f');
  band(15,34,'#fff3cf');
  band(17,30,'#34162a');
  band(21,22,'#ff9b09');
  band(26,12,'#ffdf27');
  band(30,4,'#ffffb4');
  for (let j=0;j<5;j++) {
    ctx.fillStyle = j===2 ? '#fffbdc' : '#301933';
    ctx.beginPath();
    const x = j*17+7;
    ctx.moveTo(x,41);ctx.lineTo(x+12,21);ctx.lineTo(x+21,21);ctx.lineTo(x+9,41);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const paint = new THREE.MeshBasicMaterial({ map, side:THREE.DoubleSide, toneMapped:false });
  paint.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 lanePoint;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlanePoint=position;');
    s.fragmentShader = `varying vec3 lanePoint;
      uniform vec3 skates[16];
      uniform int riders;
      uniform float tick;
      ` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float nearFoot=64.;
        for (int i=0; i<16; i++) {
          if(i>=riders) break;
          vec3 d=skates[i]-lanePoint;
          nearFoot=min(nearFoot,dot(d,d));
        }
        float heat=1.-smoothstep(0.,64.,nearFoot);
        float dash=.5+.5*cos(nearFoot*.5-tick*16.);
        diffuseColor.rgb=mix(diffuseColor.rgb,
          vec3(.04,1.4,2.5)*(dash+.38+diffuseColor.g)+.4*diffuseColor.rgb,heat);`);
  };
  return paint;
}

function markRails(scene, rails) {
  const xyz = [], uv = [], indices = [];
  for (const { segments,loop,train } of rails) {
    const width = train ? .24 : .136;
    for (let i=0;i<=segments.length;i++) {
      const prev = segments[i-1] || (loop ? segments.at(-1) : segments[0]);
      const next = segments[i] || (loop ? segments[0] : prev);
      const p = i ? prev.b : next.a;
      const u = (i ? prev.start+prev.length : 0)/3.6;
      const normal = prev.dir.clone().add(next.dir);
      const scale = width/Math.hypot(normal.x,normal.z);
      const first = xyz.length/3;
      for (const [side,drop,v] of [[-1,.15,0],[-1,0,.18],[1,0,.82],[1,.15,1]]) {
        xyz.push(p.x+side*normal.z*scale,p.y-drop,p.z-side*normal.x*scale);
        uv.push(u,v);
      }
      if (i) for (let j=first;j<first+3;j++) indices.push(j-4,j,j+1,j-4,j+1,j-3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const uniforms = {
    skates:{value:Array.from({length:16},()=>new THREE.Vector3())},
    riders:{value:0}, tick:{value:0},
  };
  const mesh = new THREE.Mesh(geometry,railFinish(uniforms));
  mesh.name = 'Powered rails';
  scene.add(mesh);
  return uniforms;
}

export function createGrindPass(scene, world) {
  if (!world.grindRails) return null;
  const lamps = markRails(scene,world.grindRails);
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(16*12*9),3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(xyz.array.length),3);
  for (let j=0;j<xyz.count;j+=3) {
    color.setXYZ(j,1,.9,.28);
    color.setXYZ(j+1,1,.52,.04);
    color.setXYZ(j+2,.94,.057,.002);
  }
  geometry.setAttribute('position',xyz);
  geometry.setAttribute('color',color);
  const sparks = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,side:THREE.DoubleSide,toneMapped:false,depthWrite:false,
  }));
  sparks.name = 'Skate sparks';
  sparks.frustumCulled = false;
  scene.add(sparks);
  return characters => {
    let n = 0;
    lamps.tick.value = world._t || 0;
    lamps.riders.value = 0;
    for (const ch of characters) {
      if (!ch.alive || !(ch.grind || ch.grinding)) continue;
      const v = ch.snapshotVel || ch.vel, pos = ch.mesh?.position || ch.pos;
      if (lamps.riders.value < lamps.skates.value.length) lamps.skates.value[lamps.riders.value++].copy(pos);
      if (!v) continue;
      const speed = Math.max(1,Math.hypot(v.x,v.z));
      const nx = v.z/speed, nz = -v.x/speed;
      for (let i=0;i<12 && n<xyz.count;i++) {
        const f = ((world._t || 0)*6+i*.38197)%1;
        const drift = (i%2 ? -1 : 1)*(.06+f*(.18+i*.045));
        const t = f*.105;
        const x = pos.x-t*v.x+nx*drift, z = pos.z-t*v.z+nz*drift;
        const y = pos.y+.06-t*v.y+f*(1-f)*(.35+i*.08);
        const w = .023*(1-f);
        xyz.setXYZ(n++,x-nx*w,y-w,z-nz*w);
        xyz.setXYZ(n++,x+nx*w,y+w,z+nz*w);
        xyz.setXYZ(n++,x-v.x*.016,y-v.y*.016+.068-.14*f,z-v.z*.016);
      }
    }
    sparks.visible = n>0;
    if (!n) return;
    geometry.setDrawRange(0,n);
    xyz.needsUpdate = true;
  };
}
