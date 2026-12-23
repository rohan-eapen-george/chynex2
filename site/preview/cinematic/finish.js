import * as THREE from '../vendor/three.module.min.js';

// Lightweight satin materials: no environment capture, clearcoat or procedural
// fragment noise. Original geometry and fitted joints remain independent.
export function createFinish(){
 const styles={
  bone:{color:0x778b96,metalness:.12,roughness:.7},
  cap:{color:0x9ba9ad,metalness:.22,roughness:.56},
  base:{color:0x536872,metalness:.12,roughness:.74},
  motor:{color:0x495b65,metalness:.22,roughness:.6},
  disc:{color:0x879da5,metalness:.15,roughness:.62},
  glass:{color:0x7a909b,metalness:.05,roughness:.65}
 };
 function make(kind){return new THREE.MeshStandardMaterial({...styles[kind],side:THREE.FrontSide});}
 function ghost(mesh){
  // Keep the existing inexpensive skinned shell with a neutral, soft rim.
  const m=mesh.material;
  m.fragmentShader=`
   uniform float strength;
   varying vec3 vNormal;
   varying vec3 vView;
   varying float vPresence;
   void main(){
    vec3 N=normalize(vNormal),V=normalize(vView);
    float rim=pow(1.0-clamp(dot(N,V),0.0,1.0),2.5);
    float alpha=(.025+.47*rim)*strength*vPresence;
    gl_FragColor=vec4(mix(vec3(.43,.53,.58),vec3(.82,.91,.95),rim),alpha);
    #include <colorspace_fragment>
   }`;
  m.needsUpdate=true;
 }
 return {make,ghost};
}
