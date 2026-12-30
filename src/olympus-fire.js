import * as THREE from 'three';

import { caldera } from './olympus-caldera.js';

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
    s.uniforms.cheer=world.crowdEnergy;
    s.vertexShader='uniform float cheer; uniform float marsTime; uniform vec4 strike; varying float fire;\n'+
      s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float phase=marsTime*7.8+instanceMatrix[3].x;
        fire=(position.y+1.)*.5;
        transformed.xz*=.68*(1.-.8*fire+.14*sin(phase+fire*7.));
        transformed.y=fire*(1.75+1.8*cheer+.45*sin(phase)+1.2*(1.-smoothstep(0.,2.,strike.w)));
        transformed.x+=fire*fire*.27*sin(phase+fire*3.);`);
    s.fragmentShader='varying float fire;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb=diffuseColor.rgb*(2.4-fire)+vec3(1.5*pow(1.-fire,4.));');
  };
  const mesh=new THREE.InstancedMesh(geometry,mat,spots.length);
  const m=new THREE.Matrix4(), tint=new THREE.Color();
  spots.forEach(({x,y,z,color,scale=1},i)=>{
    mesh.setMatrixAt(i,m.makeScale(scale,scale,scale).setPosition(x,y,z));
    mesh.setColorAt(i,tint.set(color));
  });
  mesh.name='Shrine flames';
  scene.add(mesh);
}

export function olympusFire(scene,world,channels) {
  const impact={value:new THREE.Vector4(0,0,0,10)}, clock={value:0};
  caldera(scene,world,channels,clock,impact);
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
