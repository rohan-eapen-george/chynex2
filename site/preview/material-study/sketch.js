import * as THREE from '../vendor/three.module.min.js';
import {createFabricMaterial} from './fabric.js?v=dark-hand-1';

// A surface drawing plus expanded back-face outlines; all meshes keep their rig.
export function createSketchStyle(scene,renderer,{parts,cables,ghostHand,wovenHand,rail,hub,motors=[]}){
 const graphite=0x343637;
 const originals=new Map(),outlines=[],resolution=new THREE.Vector2();
 const capMeshes=new Set(parts.filter(p=>p.isCap).map(p=>p.mesh));
 // Bones and caps: glossy 2×2 twill carbon fibre. The parts have no UVs, so the weave
 // is projected triplanar in each part's own space and stays fixed to it in motion.
 // Alternating tows differ in tone and roughness (the anisotropic sheen of real CF),
 // with rounded tows and fine fibres as relief under a clear coat. The weave fades
 // to its average tone where it would be finer than a couple of pixels.
 const boneMeshes=new Set(parts.map(p=>p.mesh));
 // Every part is white silver: a bright, cool metal with a slightly softened polish,
 // so it reflects a lighter blur of the studio instead of mirroring the dark room.
 // (The carbon material below is kept for quick switching; set silverMeshes to choose.)
 const silverMeshes=boneMeshes;
 // Drive motors: the original, darker mirror silver (sharp polish, dark studio).
 const motorMeshes=new Set(motors);
 const darkSilver=new THREE.MeshPhysicalMaterial({color:0xf5f5f2,metalness:1,roughness:.07,envMapIntensity:1.25,side:THREE.DoubleSide});
 // Hand bones and caps: darkSilver (swap to `silver` for the lighter white silver).
 const handSilver=darkSilver;
 const silver=new THREE.MeshPhysicalMaterial({color:0xdcdde0,metalness:1,roughness:.2,envMapIntensity:1.35,side:THREE.DoubleSide});
 const carbon=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:.35,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.1,side:THREE.DoubleSide});
 carbon.customProgramCacheKey=()=>'carbon-twill-v1';
 carbon.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCfPos;varying vec3 vCfN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvCfPos=position;vCfN=normal;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 vCfPos;varying vec3 vCfN;
   vec3 twill(vec2 p){
    vec2 c=p/2.2,cell=floor(c),f=fract(c);
    float over=step(mod(cell.x+cell.y,4.0),1.5);
    float across=mix(f.x,f.y,over);
    float relief=.8*sin(3.14159*across)+.2*(.5+.5*sin(across*43.98));
    float fade=1.0-smoothstep(.3,.6,max(fwidth(c.x),fwidth(c.y)));
    return vec3(over,relief,fade);
   }`)
   .replace('#include <color_fragment>',`#include <color_fragment>
   vec3 an=pow(abs(normalize(vCfN)),vec3(4.0));an/=an.x+an.y+an.z;
   vec3 cf=twill(vCfPos.yz)*an.x+twill(vCfPos.xz)*an.y+twill(vCfPos.xy)*an.z;
   float tow=mix(.5,cf.x,cf.z),relief=mix(.5,cf.y,cf.z);
   diffuseColor.rgb=vec3(mix(.016,.06,tow))*(.75+.5*relief);
   float cfRough=mix(.52,.24,tow),cfHeight=.14*relief*cf.z;`)
   .replace('float roughnessFactor = roughness;','float roughnessFactor = cfRough;')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);float hx=dFdx(cfHeight),hy=dFdy(cfHeight);
    vec3 r1=cross(dpdy,normal),r2=cross(normal,dpdx);float det=dot(dpdx,r1);
    normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));}`);
 };

 // Actuator housings: the same silver as the hand, but see-through so the sliders,
 // strings and motors inside stay visible. The environment map is assigned at the bake.
 const railMaterial=Object.assign(silver.clone(),{transparent:true,depthWrite:false,side:THREE.FrontSide});
 const hubMaterial=Object.assign(silver.clone(),{transparent:true,depthWrite:false,side:THREE.FrontSide});
 if(renderer.isWebGLRenderer){
  // The same soft boxes in a lighter (white silver) or near-black (dark silver) room.
  const pmrem=new THREE.PMREMGenerator(renderer);
  const studio=backdrop=>{
   const room=new THREE.Scene();
   room.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,16),new THREE.MeshBasicMaterial({color:backdrop,side:THREE.BackSide})));
   for(const [x,y,z,w,h,i] of [[0,-40,0,60,60,5],[-40,-5,10,8,50,4],[38,0,-20,10,40,3],[0,10,-42,50,14,2],[25,30,30,30,6,2.5]]){
    const box=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(1,1,1).multiplyScalar(i),side:THREE.DoubleSide}));
    box.position.set(x,y,z);box.lookAt(0,0,0);room.add(box);
   }
   return pmrem.fromScene(room,.02).texture;
  };
  carbon.envMap=silver.envMap=railMaterial.envMap=hubMaterial.envMap=studio(0x1c1e21);
  darkSilver.envMap=studio(0x050608);
  pmrem.dispose();
 }
 const cableMeshes=new Map(cables.flatMap(c=>[[c.mesh,c.kind],[c.endpoint,c.kind]]));
 const cableInk={deep:0xb98f73,superficial:0x9f94ae,extensor:0x84a9ac,abductor:0xa2ad89};
 const meshes=[];scene.traverse(o=>{if(o.isMesh&&o!==ghostHand.mesh&&o!==wovenHand.mesh)meshes.push(o);});
 function drawnSurface(darker){
  const m=new THREE.MeshBasicMaterial({color:graphite,side:THREE.DoubleSide});
  m.customProgramCacheKey=()=>`graphite-pencil-surface-${darker}`;
  m.onBeforeCompile=shader=>{
   shader.uniforms.sketchDarkness={value:darker};
   shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec3 vSketchNormal;varying vec3 vSketchPosition;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
    vSketchNormal=normalize(normalMatrix*normal);vSketchPosition=position;`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 vSketchNormal;varying vec3 vSketchPosition;uniform float sketchDarkness;
    float pencilLine(float p){float d=abs(fract(p)-.5);float w=max(fwidth(p)*.3,.018);return 1.0-smoothstep(w,w*2.0,d);}
    float pencilHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 N=normalize(vSketchNormal);
    float shade=clamp(1.0-max(0.0,dot(N,normalize(vec3(-.55,.65,.8))))+sketchDarkness,0.0,1.0);
    vec3 p=vSketchPosition;
    float wobble=.08*sin(p.y*1.7+p.z*.8)+.04*sin(p.x*4.1);
    float h1=pencilLine(dot(p,vec3(.43,.34,.25))+wobble)*smoothstep(.46,.82,shade);
    float h2=pencilLine(dot(p,vec3(-.35,.45,.2))+wobble)*smoothstep(.8,1.0,shade);
    float strokes=max(h1,h2*.65);
    float grain=pencilHash(gl_FragCoord.xy);
    vec3 surface=diffuseColor.rgb*(1.12-.56*shade)*(.97+.03*grain);
    float edge=pow(1.0-abs(N.z),6.0)*.11;
    float mark=max(edge,strokes*.34*(.8+.2*grain));
    diffuseColor.rgb=mix(surface,vec3(.68,.65,.58),mark);`);
  };
  return m;
 }
 function outlineMaterial(detail){return new THREE.ShaderMaterial({
  uniforms:{resolution:{value:resolution},alpha:{value:1},lineWidth:{value:detail?.72:1.2}},side:THREE.BackSide,transparent:true,depthWrite:false,
  vertexShader:`uniform vec2 resolution;uniform float lineWidth;varying vec3 vP;
   void main(){vP=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);
    vec3 n=normalize(normalMatrix*normal);vec2 direction=(projectionMatrix*vec4(n,0.0)).xy;
    direction/=max(length(direction),.001);
    float width=lineWidth*(.9+.15*sin(dot(position,vec3(1.9,1.3,2.1))));
    p.xy+=direction*width*2.0/resolution*p.w;gl_Position=p;}`,
  fragmentShader:`uniform float alpha;varying vec3 vP;
   void main(){float pressure=.73+.17*sin(dot(vP,vec3(3.1,1.7,2.3)));gl_FragColor=vec4(vec3(.76,.72,.64),alpha*pressure);
    #include <colorspace_fragment>
   }`
 });}
 for(const mesh of meshes){
  const original=mesh.material,kind=cableMeshes.get(mesh);
  const bone=boneMeshes.has(mesh);
  const housing=mesh===rail||mesh===hub;
  const material=kind?new THREE.MeshBasicMaterial({color:cableInk[kind]}):mesh===rail?railMaterial:mesh===hub?hubMaterial:motorMeshes.has(mesh)?darkSilver.clone():silverMeshes.has(mesh)?handSilver.clone():bone?Object.assign(carbon.clone(),{onBeforeCompile:carbon.onBeforeCompile,customProgramCacheKey:carbon.customProgramCacheKey}):drawnSurface(capMeshes.has(mesh)?.24:0);
  originals.set(mesh,{original,material});
  // Small guides and tubes already have line-like silhouettes.
  // Carbon-fibre bones rely on their weave and clear coat, not pencil contours.
  if(kind||bone||housing||motorMeshes.has(mesh)||mesh.geometry===undefined||mesh.geometry.attributes.position.count<300)continue;
  const line=new THREE.Mesh(mesh.geometry,outlineMaterial(capMeshes.has(mesh)));line.name='Sketch contour';line.frustumCulled=mesh.frustumCulled;line.visible=false;line.renderOrder=-1;mesh.add(line);
  outlines.push({mesh,line,shell:mesh===rail||mesh===hub});
 }
 wovenHand.mesh.material=createFabricMaterial(wovenHand.mesh);
 let active=false;
 function setEnabled(enabled){
  active=enabled;
  scene.background=null;
  for(const [mesh,entry] of originals)mesh.material=enabled?entry.material:entry.original;
  for(const {line} of outlines)line.visible=enabled;
  wovenHand.mesh.visible=enabled;
 }
 function update(){
  if(!active){wovenHand.mesh.visible=false;return;}
  wovenHand.mesh.visible=ghostHand.mesh.visible;ghostHand.mesh.visible=false;
  renderer.getDrawingBufferSize(resolution);
  for(const {mesh,line,shell} of outlines){line.visible=mesh.visible;line.material.uniforms.alpha.value=shell?.38:Math.min(1,mesh.material.opacity);}
  // Silver housings at a see-through strength, keeping the frame's relative fade
  // for the actuator spotlight (the frame's base values are .16 rail, .48 hub).
  rail.material.opacity=Math.min(1,rail.material.opacity/.16*.28);
  hub.material.opacity=Math.min(1,hub.material.opacity/.48*.28);
 }
 return {setEnabled,update};
}
