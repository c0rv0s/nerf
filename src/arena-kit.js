import * as THREE from 'three';
import { Relief } from './relief.js';
import { pointHitsWorld, rayHitsBox, resetWaypointRoutes } from './engine.js';
import { SHARED_STARTS } from './map-rules.js';

export const V = (x,y,z) => new THREE.Vector3(x,y,z);
export const sides = [-1,1];
export const pi = Math.PI;

export function noise(seed) {
  return () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
}

export function painted(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w;
  c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

// Signs, posters and decals share one atlas. Keep the sampling border inside each cell.
function printShop() {
  const cells=new Map(), locations=[];
  const place=(art,x,y,z,w,h,yaw=0,pitch=0,roll=0)=>{
    if(!cells.has(art)) cells.set(art,cells.size);
    locations.push({index:cells.get(art),x,y,z,w,h,yaw,pitch,roll});
  };
  function finish(scene) {
    if(!cells.size)return;
    const cols=4, rows=Math.ceil(cells.size/cols), cw=512, ch=192;
    const tex=painted(cols*cw,rows*ch,g=>{
      for(const [art,i] of cells) {
        g.save();
        g.translate(i%cols*cw,Math.floor(i/cols)*ch);
        g.beginPath(); g.rect(0,0,cw,ch); g.clip();
        art(g,cw,ch);
        g.restore();
      }
    });
    const points=[],uv=[],indices=[];
    for(const {index,x,y,z,w,h,yaw,pitch,roll} of locations) {
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,roll,'YXZ'));
      const start=points.length/3;
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const v=V(a*w/2,b*h/2,0).applyQuaternion(q);
        points.push(x+v.x,y+v.y,z+v.z);
        uv.push((index%cols+.5+a*(.5-2/cw))/cols,1-(Math.floor(index/cols)+.5-b*(.5-2/ch))/rows);
      }
      indices.push(start,start+1,start+2,start+2,start+3,start);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,toneMapped:false,alphaTest:.28}));
    mesh.name='Screen prints';
    scene.add(mesh);
  }
  return {place,finish};
}

// Radial falloff for contact shadows and light spilled onto walls, snow and tile.
function pools() {
  const light=new Relief(), shade=new Relief(), uvs=new Map([[light,[]],[shade,[]]]);
  function pool(x,y,z,w,d,color=0x110e28,yaw=0,pitch=-pi/2,roll=0) {
    const batch=color===0 ? shade : light;
    batch.at(x,y,z,yaw,pitch,roll).face(color,[-w/2,-d/2,0],[w/2,-d/2,0],[w/2,d/2,0],[-w/2,d/2,0]);
    uvs.get(batch).push(0,0,1,0,1,1,0,1);
  }
  function finish(scene) {
    const map=painted(128,128,g=>{
      const fade=g.createRadialGradient(64,64,0,64,64,64);
      for(const [u,a] of [[0,1],[.28,.68],[.67,.17],[1,0]])fade.addColorStop(u,'rgba(255,255,255,'+a+')');
      g.fillStyle=fade; g.fillRect(0,0,128,128);
    });
    for(const [batch,uv] of uvs) {
      if(!uv.length)continue;
      const mat=new THREE.MeshBasicMaterial({vertexColors:true,map,transparent:true,depthWrite:false,
        blending:batch===light ? THREE.AdditiveBlending : THREE.NormalBlending,opacity:batch===light ? .72 : .55});
      const mesh=batch.mount(scene,batch===light?'Spill light':'Contact shade',mat);
      mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      mesh.renderOrder=batch===light?1:-1;
    }
  }
  return {pool,finish};
}

export function arenaKit(scene,kit,id,options) {
  const world=kit.newWorld({
    gravity:24,jumpVel:9.6,playerSpeed:11.5,killY:-25,
    crowdEnergy:{value:0},
    waypointLinkDist:15,waypointLinkDy:3.6,waypointLinkClearance:.41,waypointRequireFloor:true,
    availableWeapons:['blaster','scatter','pulsar','sidewinder','zooka','hyper','parasite','whomper'],
    ...options,
  });
  const starts=SHARED_STARTS[id].map(p=>V(...p));
  world.spawns.blue.push(...starts.slice(0,4));
  world.spawns.red.push(...starts.slice(4,8));
  world.spawns.ffa.push(...starts);
  const solid=new Relief(), lit=new Relief(), glass=new Relief();
  const stock=printShop(), wash=pools();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.055,side:THREE.DoubleSide});
  const lamps=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const pane=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false,opacity:.27});
  pane.forceSinglePass=true;
  function body(x,y,z,w,h,d,dynamic=false) {
    const c={type:'box',min:V(x-w/2,y-h/2,z-d/2),max:V(x+w/2,y+h/2,z+d/2),dynamic};
    world.colliders.push(c);
    return c;
  }
  function block(color,x,y,z,w,h,d) {
    solid.box(color,x,y,z,w,h,d);
    return body(x,y,z,w,h,d);
  }
  function deck(x,y,z,w,d,tex='plain',color=0xffffff,depth=.68) {
    kit.addBox(scene,world,x,y-depth/2,z,w,depth,d,color,{tex});
  }
  function node(x,y,z) {
    if(!world.waypoints.some(n=>n.pos.x===x&&n.pos.y===y&&n.pos.z===z))kit.wp(world,x,y,z);
  }
  function link(a,b,oneWay=false) {
    node(...a); node(...b);
    world.manualLinks.push([...a,...b,oneWay]);
  }
  function grid(xs,zs,height,accept=()=>true) {
    const p=V();
    for(const x of xs) for(const z of zs) {
      const y=typeof height==='function'?height(x,z):height;
      if(!accept(x,z,y)||pointHitsWorld(p.set(x,y+.71,z),.58,world,true)||
        pointHitsWorld(p.set(x,y+1.44,z),.5,world,true))continue;
      node(x,y,z);
    }
  }
  function loot(kind,x,y,z,weapon) {
    kit.pk(world,kind,x,y+.3,z,kind==='star'?{hidden:true}:weapon?{weapon}:{});
  }
  function finish(surfaces) {
    kit.mergeStatic(scene,world,surfaces);
    solid.mount(scene,id+' architecture',material);
    lit.mount(scene,id+' lights',lamps);
    if(glass.data.indices.length)glass.mount(scene,id+' glass',pane);
    stock.finish(scene);
    wash.finish(scene);
    return world;
  }
  return {scene,world,solid,lit,glass,material,lamps,pane,sign:stock.place,pool:wash.pool,
    body,block,deck,node,link,grid,loot,finish};
}

// Switch only the edges through the obstruction. Preserve tie order when
// reopening and replan bots whose current route has just closed.
export function switchPassage(park,min,max,from,to) {
  const nodes=park.world.waypoints;
  park.node(...from);
  park.node(...to);
  const index=p=>nodes.findIndex(n=>n.pos.equals(p));
  const a=index(V(...from)),b=index(V(...to));
  const box=new THREE.Box3(V(...min),V(...max));
  let blocked=false,shortcut=false,changes;
  return (close,open,chars)=>{
    if(close===blocked && open===shortcut)return;
    if(!changes) {
      if(!nodes.some(n=>n.links.length))return;
      changes=[];
      const dir=V();
      for(const n of nodes) {
        const clear=n.links.filter(i=>{
          const p=nodes[i].pos;
          dir.subVectors(p,n.pos);
          return !box.containsPoint(n.pos)&&!box.containsPoint(p)&&!rayHitsBox(n.pos,dir,box,1);
        });
        if(clear.length!==n.links.length)changes.push([n,n.links,clear]);
      }
    }
    if(blocked!==close)for(const [node,all,clear] of changes)node.links=close?clear:all;
    if(open!==shortcut)for(const [i,j] of [[a,b],[b,a]]) {
      const n=nodes[i];
      n.links=open?n.links.concat(j):n.links.filter(k=>k!==j);
    }
    blocked=close;
    shortcut=open;
    resetWaypointRoutes(park.world);
    for(const ch of chars) {
      if(!ch.path?.length)continue;
      for(let j=Math.max(1,ch.pathIdx);j<ch.path.length;j++){
        if(nodes[ch.path[j-1]].links.includes(ch.path[j]))continue;
        ch.path=null;
        ch.pathIdx=0;
        break;
      }
    }
  };
}

// A lift moves riders by its world-space displacement. Never carry a jumper,
// a remote peer, or a skater through a discontinuity in the network clock.
export function carriage(park,mesh,width,depth,thickness=.38) {
  const pos=mesh.position;
  const floor=park.body(pos.x,pos.y-thickness/2,pos.z,width,thickness,depth,true);
  const previous=pos.clone(),delta=V();
  return (riders,x,y,z)=>{
    pos.set(x,y,z);
    delta.subVectors(pos,previous);
    if(delta.lengthSq()<4)for(const ch of riders) {
      if(!ch.alive||!ch.vel||ch.remoteHuman||ch.grind||ch.grappleAttached||ch.vel.y>.1)continue;
      const p=ch.pos;
      if(Math.abs(p.x-previous.x)<width/2+.05&&Math.abs(p.z-previous.z)<depth/2+.05&&
        Math.abs(p.y-previous.y)<.15) {
        p.add(delta);
        p.y=y;
        ch.vel.y=0;
      }
    }
    floor.min.set(x-width/2,y-thickness,z-depth/2);
    floor.max.set(x+width/2,y,z+depth/2);
    previous.copy(pos);
  };
}
