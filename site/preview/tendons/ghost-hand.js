import * as THREE from '../vendor/three.module.min.js';

// A separate display skin, driven by the existing joint transforms. No part
// geometry, joint axis, cable route or printing clearance is modified here.
export function createGhostHand(scene, meta, buffer, bones) {
 const read=(key,Type)=>new Type(buffer,meta.layout[key].offset,meta.layout[key].count);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(read('positions',Float32Array),3));
 geometry.setAttribute('normal',new THREE.BufferAttribute(read('normals',Float32Array),3));
 geometry.setAttribute('skinIndex',new THREE.BufferAttribute(read('skinIndices',Uint16Array),4));
 geometry.setAttribute('skinWeight',new THREE.BufferAttribute(read('skinWeights',Float32Array),4));
 geometry.setAttribute('cuff',new THREE.BufferAttribute(read('cuff',Float32Array),1));
 geometry.setIndex(new THREE.BufferAttribute(read('indices',Uint32Array),1));
 const uniforms={boneMatrices:{value:meta.nodes.map(()=>new THREE.Matrix4())},boneVisibility:{value:meta.nodes.map(()=>1)},strength:{value:.65}};
 const material=new THREE.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,depthTest:true,side:THREE.FrontSide,
  vertexShader:`
   attribute vec4 skinIndex;
   attribute vec4 skinWeight;
   attribute float cuff;
   uniform mat4 boneMatrices[${meta.nodes.length}];
   uniform float boneVisibility[${meta.nodes.length}];
   varying vec3 vNormal;
   varying vec3 vView;
   varying float vPresence;
   void main(){
    mat4 skin=skinWeight.x*boneMatrices[int(skinIndex.x)]+skinWeight.y*boneMatrices[int(skinIndex.y)]+skinWeight.z*boneMatrices[int(skinIndex.z)]+skinWeight.w*boneMatrices[int(skinIndex.w)];
    vec4 p=modelViewMatrix*skin*vec4(position,1.0);
    vNormal=normalize(mat3(modelViewMatrix)*mat3(skin)*normal);
    vView=-p.xyz;
    float focus=skinWeight.x*boneVisibility[int(skinIndex.x)]+skinWeight.y*boneVisibility[int(skinIndex.y)]+skinWeight.z*boneVisibility[int(skinIndex.z)]+skinWeight.w*boneVisibility[int(skinIndex.w)];
    vPresence=focus*(1.0-smoothstep(215.0,246.0,cuff));
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   uniform float strength;
   varying vec3 vNormal;
   varying vec3 vView;
   varying float vPresence;
   void main(){
    vec3 N=normalize(vNormal),V=normalize(vView);
    float rim=pow(1.0-clamp(dot(N,V),0.0,1.0),2.5);
    vec3 R=reflect(-V,N);
    float softLight=pow(max(dot(R,normalize(vec3(-.65,.85,1.0))),0.0),24.0);
    float fineLight=pow(max(dot(R,normalize(vec3(.9,.25,1.0))),0.0),90.0);
    float alpha=(.038+.49*rim+.19*softLight+.3*fineLight)*strength*vPresence;
    vec3 color=mix(vec3(.43,.70,.82),vec3(.88,.97,1.0),clamp(rim+softLight+fineLight,0.0,1.0));
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new THREE.Mesh(geometry,material);mesh.name='Ghost hand envelope';mesh.frustumCulled=false;mesh.renderOrder=10;scene.add(mesh);
 function update(){meta.nodes.forEach((name,i)=>uniforms.boneMatrices.value[i].copy(bones.get(name).matrixWorld));}
 function appearance({enabled,strength,selected,surface}){
  mesh.visible=enabled&&strength>0&&surface!=='routes';uniforms.strength.value=strength;
  const focused=/^[1-5](st|nd|rd|th)$/.test(selected);
  meta.nodes.forEach((name,i)=>{uniforms.boneVisibility.value[i]=!focused||name.startsWith(selected)?1:i===0?.14:0;});
 }
 return {mesh,update,appearance};
}
