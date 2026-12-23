import * as THREE from '../vendor/three.module.min.js';

// A plain lit material on actual tube geometry. No weave image, procedural
// weave pattern, bump illusion or backing surface: the yarns ARE the mesh.
export function createFabricMaterial(mesh){
 const source=mesh.material.uniforms;
 const material=new THREE.MeshPhysicalMaterial({color:0x6b726e,metalness:0,roughness:.9,sheen:.65,sheenColor:0xc3c5bc,sheenRoughness:.85,transparent:true,opacity:1,depthWrite:true,side:THREE.FrontSide});
 material.customProgramCacheKey=()=> 'modeled-yarn-v1';
 material.onBeforeCompile=shader=>{
  shader.uniforms.fabricBones=source.boneMatrices;shader.uniforms.fabricVisibility=source.boneVisibility;shader.uniforms.fabricStrength=source.strength;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
   attribute vec4 skinIndex;attribute vec4 skinWeight;attribute float cuff;
   uniform mat4 fabricBones[${source.boneMatrices.value.length}];
   uniform float fabricVisibility[${source.boneVisibility.value.length}];
   varying float vFabricPresence;
  `).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   mat4 textileSkin=skinWeight.x*fabricBones[int(skinIndex.x)]+skinWeight.y*fabricBones[int(skinIndex.y)]+skinWeight.z*fabricBones[int(skinIndex.z)]+skinWeight.w*fabricBones[int(skinIndex.w)];
   objectNormal=mat3(textileSkin)*objectNormal;
  `).replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed=(textileSkin*vec4(position,1.0)).xyz;
   vFabricPresence=skinWeight.x*fabricVisibility[int(skinIndex.x)]+skinWeight.y*fabricVisibility[int(skinIndex.y)]+skinWeight.z*fabricVisibility[int(skinIndex.z)]+skinWeight.w*fabricVisibility[int(skinIndex.w)];
   vFabricPresence*=1.0-smoothstep(232.0,248.0,cuff);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform float fabricStrength;varying float vFabricPresence;
  `).replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.a*=clamp(fabricStrength/.65,0.0,1.0)*vFabricPresence;
   if(diffuseColor.a<.02)discard;
  `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   reflectedLight.indirectDiffuse*=.45;
  `);
 };
 return material;
}
