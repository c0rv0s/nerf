import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
const tint = new THREE.Color(), point = new THREE.Vector3();

// Local frames share one indexed color mesh. Each facet keeps its own normal.
export class Relief {
  constructor(data = { positions: [], colors: [], indices: [] }, frame = new THREE.Matrix4()) {
    this.data = data;
    this.frame = frame;
  }
  static solids() {
    const m=new Relief();
    m.data.bodies=[];
    return m;
  }
  // Preserve closed volumes for the parity ray and the spatial index.
  collide(world,mesh,collider) {
    const pieces=this.data.bodies;
    const index=mesh.geometry.index.array;
    const part=new THREE.Mesh(new THREE.BufferGeometry(),mesh.material);
    part.geometry.setAttribute('position',mesh.geometry.attributes.position);
    for(let i=0;i<pieces.length;i++){
      const view=index.subarray(pieces[i],pieces[i+1]??index.length);
      part.geometry.setIndex(new THREE.BufferAttribute(view,1));
      world.colliders.push(collider(part,mesh.name,true));
    }
  }
  at(x, y, z, yaw = 0, pitch = 0, roll = 0, scale = 1) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    if (scale !== 1) matrix.scale(point.setScalar(scale));
    return new Relief(this.data, matrix.setPosition(x,y,z).premultiply(this.frame));
  }
  vertices(color, vertices) {
    const { positions, colors } = this.data;
    const start = positions.length / 3;
    tint.set(color);
    for (const p of vertices) {
      point.fromArray(p).applyMatrix4(this.frame);
      positions.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    }
    return start;
  }
  face(color, ...vertices) {
    const start=this.vertices(color,vertices);
    for (let i=2; i<vertices.length; i++) this.data.indices.push(start,start+i-1,start+i);
  }
  box(color,x,y,z,w,h,d) {
    this.data.bodies?.push(this.data.indices.length);
    const l=x-w/2, r=x+w/2, b=y-h/2, t=y+h/2, f=z+d/2, k=z-d/2;
    this.face(color,[l,b,f],[r,b,f],[r,t,f],[l,t,f]);
    this.face(color,[r,b,k],[l,b,k],[l,t,k],[r,t,k]);
    this.face(color,[l,t,f],[r,t,f],[r,t,k],[l,t,k]);
    this.face(color,[l,b,k],[r,b,k],[r,b,f],[l,b,f]);
    this.face(color,[r,b,f],[r,b,k],[r,t,k],[r,t,f]);
    this.face(color,[l,b,k],[l,b,f],[l,t,f],[l,t,k]);
  }
  // Extrude a silhouette in the local XY plane.
  slab(color, outline, z, depth, edge = color) {
    this.data.bodies?.push(this.data.indices.length);
    const contour = outline.map(([x,y]) => new THREE.Vector2(x,y));
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    const back = contour.map(p=>[p.x,p.y,z-depth*.5]);
    const front = contour.map(p=>[p.x,p.y,z+depth*.5]);
    const f=this.vertices(color,front), b=this.vertices(color,back);
    for (const [i,j,k] of THREE.ShapeUtils.triangulateShape(contour,[])) {
      this.data.indices.push(f+i,f+j,f+k,b+k,b+j,b+i);
    }
    for (let i=0; i<contour.length; ++i) {
      const j=(i+1)%contour.length;
      this.face(edge,back[i],back[j],front[j],front[i]);
    }
  }
  // [radius, height, color of next band] from the bottom up.
  turn(profile, sides = 12) {
    this.data.bodies?.push(this.data.indices.length);
    const rings=profile.map(()=>[]);
    for(let i=0;i<sides;i++){
      const t=i*2*Math.PI/sides, x=Math.sin(t), z=Math.cos(t);
      for(let j=0;j<profile.length;j++) {
        const [r,y]=profile[j];
        rings[j].push([r*x,y,r*z]);
      }
    }
    for(let j=0;j+1<profile.length;j++){
      const [r,y,color]=profile[j], [next,h]=profile[j+1];
      if(color==null || (!r && !next))continue;
      const a=rings[j], b=rings[j+1];
      // Share vertices across a planar end cap, never across a hard rim.
      if(y===h && (!r || !next)){
        this.face(color,...(r ? a : b.slice().reverse()));
        continue;
      }
      for(let i=0;i<sides;i++){
        const k=(i+1)%sides;
        if(!r)this.face(color,a[i],b[k],b[i]);
        else if(!next)this.face(color,a[i],a[k],b[i]);
        else this.face(color,a[i],a[k],b[k],b[i]);
      }
    }
  }
  drum(color, base, top, height, sides=12) {
    this.turn([[0,0,color],[base,0,color],[top,height,color],[0,height]],sides);
  }
  ring(color, radius, width, depth, sides=32) {
    const a=radius-width/2, b=radius+width/2, h=depth/2;
    this.turn([[a,-h,color],[b,-h,color],[b,h,color],[a,h,color],[a,-h]],sides);
  }
  rod(color, a, b, r, tip=r, sides=6) {
    const direction=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const length=direction.length();
    const matrix=new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(up,direction.normalize()));
    new Relief(this.data, matrix.setPosition(...a).premultiply(this.frame)).drum(color,r,tip,length,sides);
  }
  geometry() {
    const { positions, colors, indices } = this.data;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  mount(parent,name,material,castShadow=false) {
    const mesh=new THREE.Mesh(this.geometry(),material);
    mesh.name=name;
    mesh.castShadow=castShadow;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
}
