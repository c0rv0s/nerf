import * as THREE from 'three';

const tau = Math.PI*2;

// Volcanic ring beyond the moat. The profile stays below the eclipse.
function caldera(scene) {
  const points=[], colors=[], index=[], count=256;
  const tint=new THREE.Color();
  for(let i=0;i<count;i++) {
    const a=tau*i/count;
    const crest=53+17*Math.sin(5*a)+16*Math.cos(11*a)+
      18*Math.sin(a*19)+9*Math.cos(43*a)+8*Math.sin(77*a);
    const peak=crest+52*Math.max(0,Math.sin(9*a))**7;
    const j=points.length/3, k=(j+5)%(5*count);
    for(const [r,h,c] of [[447,-9,0xd94920],[451,crest*.41,0x802b30],
        [469,crest*.51,0x853132],[478,peak,0x4d2030],[497,peak+2,0xe9592b]]){
      const radius=r+8*Math.sin(a*33)+6*Math.cos(a*12);
      points.push(radius*Math.cos(a),h,radius*Math.sin(a));
      tint.set(c).multiplyScalar(.9+.235*Math.cos(43*a+r)+.13*Math.sin(a*117));
      colors.push(tint.r,tint.g,tint.b);
    }
    for(let n=0;n<4;n++) index.push(j+n,k+n,k+n+1,j+n,k+n+1,j+n+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  const rim=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,toneMapped:false,fog:false,
  }));
  rim.name='Martian rim';
  scene.add(rim);
}

function basalts(material, impact, clock) {
  material.onBeforeCompile=s=>{
    s.uniforms.strike=impact;
    s.uniforms.marsTime=clock;
    s.vertexShader='varying vec3 rockP;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nrockP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader='varying vec3 rockP; uniform float marsTime; uniform vec4 strike;\n'+s.fragmentShader.replace(
      '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float strata=rockP.y*1.6+.28*rockP.x+.33*sin(rockP.z*.5)+.45*sin(rockP.x+rockP.z*.6);
      float rim=smoothstep(.27,.94,sin(strata));
      float basin=1.-smoothstep(-2.,48.,rockP.y);
      float cavity=1.-smoothstep(65.,76.,max(abs(rockP.x),abs(rockP.z)));
      vec3 bounced=vec3(.125,.026,.012)*(.52+.48*rim);
      bounced+=vec3(.22,.043,.006)*smoothstep(.47,.97,sin(rockP.x*.19+rockP.z*.12+sin(strata*.67)));
      bounced*=.84+.12*sin(marsTime*1.8+strata*.15);
      float heat=max(basin,cavity*.32);
      float d=length(strike.xyz-rockP);
      float ring=(1.-smoothstep(.0,4.,abs(d-45.*strike.w)))*(1.-smoothstep(.08,1.65,strike.w));
      totalEmissiveRadiance+=(diffuseColor.rgb*1.25+.13)*bounced*heat
        +vec3(.054,.026,.055)*(1.-smoothstep(60.,76.,rockP.y))
        +vec3(.95,.21,.028)*ring;`);
  };
}

function flames(scene,world,time,impact) {
  const spots=world.firepots;
  const geometry=new THREE.SphereGeometry(1,9,7);
  const mat=new THREE.MeshBasicMaterial({toneMapped:false});
  mat.onBeforeCompile=s=>{
    s.uniforms.marsTime=time;
    s.uniforms.strike=impact;
    s.vertexShader='uniform float marsTime; uniform vec4 strike; varying float fire;\n'+
      s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float phase=marsTime*7.8+instanceMatrix[3].x;
        fire=(position.y+1.)*.5;
        transformed.xz*=.68*(1.-.8*fire+.14*sin(phase+fire*7.));
        transformed.y=fire*(1.75+.45*sin(phase)+1.2*(1.-smoothstep(0.,2.,strike.w)));
        transformed.x+=fire*fire*.27*sin(phase+fire*3.);`);
    s.fragmentShader='varying float fire;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb=diffuseColor.rgb*(2.4-fire)+vec3(1.5*pow(1.-fire,4.));');
  };
  const mesh=new THREE.InstancedMesh(geometry,mat,spots.length);
  const m=new THREE.Matrix4(), tint=new THREE.Color();
  spots.forEach(({x,y,z,color},i)=>{
    mesh.setMatrixAt(i,m.makeTranslation(x,y,z));
    mesh.setColorAt(i,tint.set(color));
  });
  mesh.name='Shrine flames';
  scene.add(mesh);
}

export function olympusFire(scene,world) {
  const impact={value:new THREE.Vector4(0,0,0,10)}, clock={value:0};
  caldera(scene);
  flames(scene,world,clock,impact);
  const materials=new Set();
  scene.traverse(o=>{if(o.material?.userData.basalt) materials.add(o.material);});
  for(const m of materials) basalts(m,impact,clock);
  const wave=new THREE.Mesh(new THREE.TorusGeometry(1,.033,6,72).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xffac50,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  wave.visible=false;
  wave.name='Meteor shock front';
  scene.add(wave);
  world.onMeteorImpact=pos=>{
    impact.value.set(pos.x,pos.y,pos.z,0);
    wave.position.copy(pos).y+=.27;
    wave.scale.setScalar(.1);
    wave.visible=true;
  };
  world.anim.push((dt,t)=>{
    clock.value=t;
    if(impact.value.w>2)return;
    const age=impact.value.w+=dt;
    wave.visible=age<.75;
    wave.material.opacity=Math.max(0,1-age/.75);
    wave.scale.set(1+age*45,4,1+age*45);
  });
}
