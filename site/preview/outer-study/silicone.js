import * as THREE from '../vendor/three.module.min.js';

// Zoned silicone skin on the existing skinned outer-hand geometry. Every zone is
// derived from the rig itself (joint centres, bone ownership, palm direction), in
// rest-pose coordinates, so all detail stays attached to the skin during flexion:
//  · thick milky side rails framing thin, clear membrane windows on the back
//  · halftone dots that fade from the rails into the windows
//  · bellows ribs over every knuckle, grip ridges on the fingertip pads
//  · a cobalt dot grip patch on the palm heel, a ribbed wrist cuff
export function createSilicone(scene,renderer,{ghostHand,ghostNodes:names,joints,routes,tsaMeta},onUpdate=()=>{}){
 const geometry=ghostHand.mesh.geometry,source=ghostHand.mesh.material.uniforms;
 const col=i=>new THREE.Vector3(...tsaMeta.rotation.map(r=>r[i])).normalize();
 const lateral=col(0),longitudinal=col(1);
 const palmar=new THREE.Vector3(...routes.digits.find(d=>d.id==='3rd').bones[0].flex_normal);
 palmar.addScaledVector(longitudinal,-palmar.dot(longitudinal)).normalize();

 // Per joint: centre and the direction of the bone it carries.
 const J=joints.map(j=>({j,c:j.center.clone()}));
 for(const a of J){
  const child=J.find(b=>b.j.socket_part===a.j.ball_part),parent=J.find(b=>b.j.ball_part===a.j.socket_part);
  a.d=(child?child.c.clone().sub(a.c):parent?a.c.clone().sub(parent.c):longitudinal.clone().negate()).normalize();
 }
 const position=geometry.attributes.position,skinIndex=geometry.attributes.skinIndex,skinWeight=geometry.attributes.skinWeight;
 const zone=new Float32Array(position.count*4),p=new THREE.Vector3(),tmp=new THREE.Vector3();
 const distalMax=new Map();
 const ownerJoint=new Int16Array(position.count);
 for(let v=0;v<position.count;v++){
  p.fromBufferAttribute(position,v);
  let best=0,bestD=Infinity;
  for(let k=0;k<J.length;k++){const d=p.distanceToSquared(J[k].c);if(d<bestD){bestD=d;best=k;}}
  const a=J[best],axial=tmp.copy(p).sub(a.c).dot(a.d);
  let wi=0;for(let k=1;k<4;k++)if(skinWeight.getComponent(v,k)>skinWeight.getComponent(v,wi))wi=k;
  const node=skinIndex.getComponent(v,wi),name=names[node];
  const kind=node===0?0:name.includes('Distal')?2:1;
  zone[v*4]=axial;zone[v*4+1]=Math.sqrt(bestD);zone[v*4+2]=kind;
  if(kind===2){const own=J.findIndex(x=>x.j.ball_part===name);ownerJoint[v]=own;const t=tmp.copy(p).sub(J[own].c).dot(J[own].d);zone[v*4+3]=t;distalMax.set(own,Math.max(distalMax.get(own)||1,t));}
 }
 for(let v=0;v<position.count;v++)if(zone[v*4+2]===2)zone[v*4+3]=Math.max(0,zone[v*4+3])/distalMax.get(ownerJoint[v]);
 geometry.setAttribute('aZone',new THREE.BufferAttribute(zone,4));

 // Debossed ChyneX mark, centred on the back of the palm.
 const normal=geometry.attributes.normal,cuffs=geometry.attributes.cuff,n=new THREE.Vector3(),center=new THREE.Vector3();
 let count=0,minX=Infinity,maxX=-Infinity;
 for(let v=0;v<position.count;v++){
  if(zone[v*4+2]!==0)continue;const c=cuffs.getX(v);if(c<105||c>200)continue;
  n.fromBufferAttribute(normal,v);if(n.dot(palmar)>-.75)continue;
  p.fromBufferAttribute(position,v);center.add(p);count++;const x=p.dot(lateral);minX=Math.min(minX,x);maxX=Math.max(maxX,x);
 }
 center.divideScalar(Math.max(count,1));
 // Texture and environment need a real WebGL renderer (the Node verifiers use a stand-in).
 const gpu=!!renderer.isWebGLRenderer;
 const logoWidth=(maxX-minX)*.62,logo=gpu?new THREE.TextureLoader().load(new URL('../../chynex_logo_white.png',import.meta.url).href,onUpdate):null;
 if(logo)logo.anisotropy=8;

 const material=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.4,metalness:0,transmission:1,thickness:3.5,ior:1.41,
  attenuationColor:new THREE.Color(0x5a5f66),attenuationDistance:14,clearcoat:.25,clearcoatRoughness:.35,specularIntensity:.9,envMapIntensity:1.1});
 material.customProgramCacheKey=()=>'zoned-silicone-black-v1';
 const uniforms={outerBones:source.boneMatrices,outerVisibility:source.boneVisibility,uLat:{value:lateral},uLong:{value:longitudinal},uPalm:{value:palmar},uBlue:{value:new THREE.Color(0x2f6bff)},uLogo:{value:logo},uLogoCenter:{value:center},uLogoSize:{value:new THREE.Vector2(logoWidth,logoWidth*284/750)}};
 const bones=source.boneMatrices.value.length,vis=source.boneVisibility.value.length;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
   attribute vec4 skinIndex;attribute vec4 skinWeight;attribute float cuff;attribute vec4 aZone;
   uniform mat4 outerBones[${bones}];uniform float outerVisibility[${vis}];
   varying vec3 vRest;varying vec3 vRestN;varying vec4 vZone;varying float vCuff;varying float vPresence;`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   mat4 outerSkin=skinWeight.x*outerBones[int(skinIndex.x)]+skinWeight.y*outerBones[int(skinIndex.y)]+skinWeight.z*outerBones[int(skinIndex.z)]+skinWeight.w*outerBones[int(skinIndex.w)];
   vRestN=objectNormal;objectNormal=mat3(outerSkin)*objectNormal;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
   vRest=position;vZone=aZone;vCuff=cuff;
   vPresence=(skinWeight.x*outerVisibility[int(skinIndex.x)]+skinWeight.y*outerVisibility[int(skinIndex.y)]+skinWeight.z*outerVisibility[int(skinIndex.z)]+skinWeight.w*outerVisibility[int(skinIndex.w)])*(1.0-smoothstep(236.0,244.0,cuff));
   transformed=(outerSkin*vec4(position,1.0)).xyz;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform vec3 uLat;uniform vec3 uLong;uniform vec3 uPalm;uniform vec3 uBlue;
   uniform sampler2D uLogo;uniform vec3 uLogoCenter;uniform vec2 uLogoSize;
   varying vec3 vRest;varying vec3 vRestN;varying vec4 vZone;varying float vCuff;varying float vPresence;
   // Periodic ridge, faded out once it would be finer than ~2 px.
   float ridge(float x,float pitch){float f=x/pitch;return (.5+.5*cos(6.28318*f))*(1.0-smoothstep(.22,.45,fwidth(f)));}
   float dots(vec2 uv,float amount){vec2 c=fract(uv)-.5;float r=.46*sqrt(clamp(amount,0.0,1.0));float aa=fwidth(uv.x)*.9;
    return r<=.001?0.0:(1.0-smoothstep(r-aa,r+aa,length(c)))*(1.0-smoothstep(.25,.5,fwidth(uv.x)));}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
   if(vPresence<.5)discard;
   vec3 rn=normalize(vRestN);
   float facing=dot(rn,uPalm);
   float dorsal=smoothstep(.3,.62,-facing),palmar=smoothstep(.3,.62,facing);
   float rail=1.0-smoothstep(.16,.46,abs(facing));
   float axial=vZone.x;
   float joint=(1.0-smoothstep(3.2,6.2,abs(axial)))*(1.0-smoothstep(13.0,17.0,vZone.y));
   float isDistal=step(1.5,vZone.z),isPalm=step(vZone.z,.5);
   float tip=isDistal*smoothstep(.3,.62,vZone.w);
   float wrist=smoothstep(206.0,214.0,vCuff);
   float nail=isDistal*dorsal*smoothstep(.42,.62,vZone.w)*(1.0-joint);
   float windowZone=dorsal*(1.0-joint)*(1.0-tip)*(1.0-wrist)*(1.0-nail);
   // Halftone: dots on the dominant rest-space plane of the surface.
   vec3 q=vec3(dot(vRest,uLat),dot(vRest,uLong),dot(vRest,uPalm));
   vec2 uv=abs(facing)>.5?q.xy:(abs(dot(rn,uLat))>.5?q.yz:q.xz);
   float edgeFade=1.0-smoothstep(.42,.9,-facing);
   float whiteDots=dots(uv/3.2,windowZone*edgeFade*1.5);
   vec3 dotColor=mix(uBlue*1.3,vec3(.98),smoothstep(.42,.62,-facing));
   float heel=isPalm*palmar*smoothstep(150.0,178.0,vCuff)*(1.0-wrist);
   float blueDots=dots(uv/2.3,heel*(.35+.65*smoothstep(150.0,200.0,vCuff)));
   // Panel seam where the thick rail meets the membrane.
   float fw=max(fwidth(facing),1e-4);
   float seam=(1.0-smoothstep(fw*.6,fw*1.8,abs(abs(facing)-.44)))*(1.0-joint)*(1.0-wrist)*(1.0-tip);
   vec3 lr=vRest-uLogoCenter;
   vec2 luv=vec2(.5-dot(lr,uLat)/uLogoSize.x,.5-dot(lr,uLong)/uLogoSize.y);
   float inLogo=step(0.0,luv.x)*step(luv.x,1.0)*step(0.0,luv.y)*step(luv.y,1.0)*smoothstep(.6,.8,-facing)*isPalm;
   float mark=inLogo*texture2D(uLogo,luv).a;
   whiteDots*=1.0-smoothstep(0.0,.1,inLogo);
   // Relief (world units), turned into a normal perturbation below.
   float gills=smoothstep(.12,.3,abs(facing))*(1.0-smoothstep(.42,.6,abs(facing)))*(1.0-joint)*(1.0-wrist);
   float zHeight=.32*joint*ridge(axial,2.3)
    +.16*gills*ridge(abs(facing),.07)
    +.2*tip*palmar*ridge(axial,1.25)
    +.34*wrist*ridge(vCuff,3.1)
    +.28*(whiteDots+blueDots)
    -.22*seam-.3*mark;
   float zTrans=.84;
   zTrans=mix(zTrans,.98,windowZone);zTrans=mix(zTrans,.16,rail);zTrans=mix(zTrans,.5,joint);
   zTrans=mix(zTrans,.28,tip);zTrans=mix(zTrans,.38,wrist);zTrans=mix(zTrans,.12,max(whiteDots,blueDots));zTrans=mix(zTrans,.1,mark);zTrans=mix(zTrans,.22,nail);
   float zRough=.36;
   zRough=mix(zRough,.07,windowZone);zRough=mix(zRough,.5,rail);zRough=mix(zRough,.6,tip*palmar);zRough=mix(zRough,.12,nail);zRough=mix(zRough,.55,max(whiteDots,blueDots));
   // Black smoked silicone: opaque zones near-black; thin windows act as a grey
   // filter (transmission is multiplied by this colour) so the mechanism stays visible.
   vec3 silicone=mix(vec3(.055,.058,.062),vec3(.5,.53,.56),zTrans*zTrans);
   silicone=mix(silicone,vec3(.075,.078,.082),rail*.85+joint*.4);
   silicone=mix(silicone,dotColor,whiteDots);
   silicone*=1.0-.35*seam;
   silicone=mix(silicone,vec3(.035,.037,.04),nail);
   silicone=mix(silicone,vec3(1.0),mark);
   silicone=mix(silicone,uBlue,blueDots);
   diffuseColor.rgb=silicone;`)
   .replace('float roughnessFactor = roughness;','float roughnessFactor = zRough;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n   totalEmissiveRadiance+=vec3(.42)*mark;')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);float hx=dFdx(zHeight),hy=dFdy(zHeight);
    vec3 r1=cross(dpdy,normal),r2=cross(normal,dpdx);float det=dot(dpdx,r1);
    normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));}`)
   .replace('material.transmission = transmission;','material.transmission = transmission*zTrans;');
 };
 const mesh=new THREE.Mesh(geometry,material);mesh.name='Zoned silicone skin';mesh.frustumCulled=false;scene.add(mesh);

 // Studio environment: soft boxes around a dark room, for silicone reflections.
 if(gpu){
 const room=new THREE.Scene();
 room.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,16),new THREE.MeshBasicMaterial({color:0x07090c,side:THREE.BackSide})));
 for(const [x,y,z,w,h,i,c] of [[0,-40,0,60,60,4,0xffffff],[-40,-5,10,8,50,3,0xdfe9ff],[38,0,-20,10,40,2.2,0xffffff],[0,10,-42,50,14,1.6,0xb8cfff]]){
  const box=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:THREE.DoubleSide}));
  box.position.set(x,y,z);box.lookAt(0,0,0);room.add(box);
 }
 const pmrem=new THREE.PMREMGenerator(renderer);material.envMap=pmrem.fromScene(room,.02).texture;pmrem.dispose();
 }
 return mesh;
}
