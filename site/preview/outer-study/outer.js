import * as THREE from '../vendor/three.module.min.js';

// Two treatments of the same skinned outer-hand geometry. `cuff` is the rest-pose
// position along the hand (≈16 at the fingertips, ≈248 at the wrist), so both the
// cut and the contour rings stay attached to the skin as the fingers curl.
const skinning=(bones,visibility)=>`
 attribute vec4 skinIndex;attribute vec4 skinWeight;attribute float cuff;
 uniform mat4 outerBones[${bones}];uniform float outerVisibility[${visibility}];
 varying float vCuff;varying float vPresence;`;
const skinMatrix=`mat4 outerSkin=skinWeight.x*outerBones[int(skinIndex.x)]+skinWeight.y*outerBones[int(skinIndex.y)]+skinWeight.z*outerBones[int(skinIndex.z)]+skinWeight.w*outerBones[int(skinIndex.w)];`;
const presence=`vCuff=cuff;vPresence=(skinWeight.x*outerVisibility[int(skinIndex.x)]+skinWeight.y*outerVisibility[int(skinIndex.y)]+skinWeight.z*outerVisibility[int(skinIndex.z)]+skinWeight.w*outerVisibility[int(skinIndex.w)])*(1.0-smoothstep(232.0,246.0,cuff));`;

export function createOuterStudies(scene,ghostHand){
 const source=ghostHand.mesh.material.uniforms,geometry=ghostHand.mesh.geometry;
 const bones=source.boneMatrices.value.length,visibility=source.boneVisibility.value.length;
 const cut={value:0};

 // 1 — opaque satin shell, cut away from the fingertips toward the wrist.
 const shellMaterial=new THREE.MeshPhysicalMaterial({color:0xaeb2b4,roughness:.52,metalness:0,sheen:.35,sheenColor:0xffffff,clearcoat:.15,clearcoatRoughness:.5,side:THREE.DoubleSide});
 shellMaterial.customProgramCacheKey=()=>'outer-shell-cutaway';
 shellMaterial.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{outerBones:source.boneMatrices,outerVisibility:source.boneVisibility,outerCut:cut});
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>${skinning(bones,visibility)}`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>\n${skinMatrix}objectNormal=mat3(outerSkin)*objectNormal;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed=(outerSkin*vec4(position,1.0)).xyz;${presence}`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform float outerCut;varying float vCuff;varying float vPresence;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
   if(vCuff<outerCut||vPresence<.5)discard;
   if(!gl_FrontFacing)diffuseColor.rgb*=.28;`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float cutEdge=outerCut>20.0?1.0-smoothstep(0.0,1.6,vCuff-outerCut):0.0;
   totalEmissiveRadiance+=vec3(.55,.9,1.0)*cutEdge*2.2;`);
 };
 const shell=new THREE.Mesh(geometry,shellMaterial);shell.frustumCulled=false;shell.visible=false;scene.add(shell);

 // 2 — thin contour rings at constant screen width; far side drawn fainter.
 const spacing={value:4.5};
 const contourMaterial=new THREE.ShaderMaterial({
  uniforms:{outerBones:source.boneMatrices,outerVisibility:source.boneVisibility,spacing},
  transparent:true,depthWrite:false,side:THREE.DoubleSide,
  vertexShader:`${skinning(bones,visibility)}varying vec3 vNormal;varying vec3 vView;
   void main(){${skinMatrix}vec4 p=modelViewMatrix*outerSkin*vec4(position,1.0);
    vNormal=normalize(mat3(modelViewMatrix)*mat3(outerSkin)*normal);vView=-p.xyz;${presence}gl_Position=projectionMatrix*p;}`,
  fragmentShader:`uniform float spacing;varying float vCuff;varying float vPresence;varying vec3 vNormal;varying vec3 vView;
   void main(){
    float s=vCuff/spacing,d=abs(fract(s+.5)-.5),w=fwidth(s);
    float line=1.0-smoothstep(w*.65,w*1.65,d);
    float rim=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),3.0);
    float alpha=(line*(gl_FrontFacing?.95:.22)+rim*.12)*vPresence;
    if(alpha<.01)discard;
    gl_FragColor=vec4(vec3(.76,.72,.64),alpha);
    #include <colorspace_fragment>
   }`
 });
 const contours=new THREE.Mesh(geometry,contourMaterial);contours.frustumCulled=false;contours.visible=false;contours.renderOrder=10;scene.add(contours);

 return {
  setReveal(r){cut.value=16+r*234;},
  // Draw the same pose twice: shell on the left (or top), contours on the right.
  draw(renderer,scene,camera,envelope,width,height){
   const stacked=width<700,views=stacked?[[0,height/2,width,height/2],[0,0,width,height/2]]:[[0,0,width/2,height],[width/2,0,width/2,height]];
   ghostHand.mesh.visible=false;
   renderer.setScissorTest(true);
   views.forEach(([x,y,w,h],i)=>{
    shell.visible=envelope&&i===0;contours.visible=envelope&&i===1;
    camera.aspect=w/h;camera.zoom=stacked?.85:1;camera.updateProjectionMatrix();
    renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.render(scene,camera);
   });
   renderer.setScissorTest(false);
  }
 };
}
