import * as THREE from '../vendor/three.module.min.js';

// Art-directed glove tension, anchored to anatomy and driven by the existing rig.
// This is a display shader, not a cloth collision/physics simulation.
export function createCloth(ghostHand,{routes,joints,origin,tsaMeta,ghostMeta}){
 const geometry=ghostHand.mesh.geometry,position=geometry.attributes.position;
 const normal=geometry.attributes.normal,indices=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
 const V=p=>new THREE.Vector3(...p),p=new THREE.Vector3(),n=new THREE.Vector3();
 const palmX=V(tsaMeta.rotation.map(r=>r[0])),palmY=V(tsaMeta.rotation.map(r=>r[1])),palmZ=V(tsaMeta.rotation.map(r=>r[2]));
 const palmCenter=V([29,163,37]).applyMatrix3(new THREE.Matrix3().set(...tsaMeta.rotation.flat())).add(V(tsaMeta.translation)).sub(origin);
 const frames=routes.digits.map(d=>{
  const js=d.bones.map(b=>joints.find(j=>j.ball_part===b.part));
  const start=js[0].center,along=js.at(-1).center.clone().sub(start).normalize();
  const front=V(d.bones[0].flex_normal);front.addScaledVector(along,-front.dot(along)).normalize();
  const side=new THREE.Vector3().crossVectors(along,front).normalize();
  return {start,along,front,side,js,tip:0,nodeIds:d.bones.map(b=>ghostMeta.nodes.indexOf(b.part))};
 });
 const coords=new Float32Array(position.count*3),normals=new Float32Array(position.count*3),fit=new Float32Array(position.count*4);
 const owner=new Int8Array(position.count),influence=new Float32Array(position.count);
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i);let best=-1,amount=0;
  frames.forEach((f,d)=>{let w=0;for(let k=0;k<4;k++)if(f.nodeIds.includes(indices.array[i*4+k]))w+=weights.array[i*4+k];if(w>amount){best=d;amount=w;}});
  owner[i]=best;influence[i]=amount;
  if(best>=0&&amount>.7){const f=frames[best];f.tip=Math.max(f.tip,p.clone().sub(f.start).dot(f.along));}
 }
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i);
  const f=frames[owner[i]],w=THREE.MathUtils.smoothstep(influence[i],.15,.85),q=p.clone().sub(palmCenter);
  let x=q.dot(palmX),y=q.dot(palmY),z=q.dot(palmZ),nx=n.dot(palmX),ny=n.dot(palmY),nz=n.dot(palmZ);
  let joint=0,tip=0,node=0;
  if(f){
   const r=p.clone().sub(f.start),along=r.dot(f.along);
   x=THREE.MathUtils.lerp(x,r.dot(f.side),w);y=THREE.MathUtils.lerp(y,along,w);z=THREE.MathUtils.lerp(z,r.dot(f.front),w);
   nx=THREE.MathUtils.lerp(nx,n.dot(f.side),w);ny=THREE.MathUtils.lerp(ny,n.dot(f.along),w);nz=THREE.MathUtils.lerp(nz,n.dot(f.front),w);
   let nearest=Infinity;
   f.js.forEach((j,k)=>{const distance=Math.abs(along-j.center.clone().sub(f.start).dot(f.along));if(distance<nearest){nearest=distance;node=f.nodeIds[k];}});
   joint=Math.exp(-Math.pow(nearest/7.5,2))*w;
   tip=THREE.MathUtils.smoothstep(along,f.tip-15,f.tip-5)*w;
  }
  coords.set([x,y,z],i*3);normals.set([nx,ny,nz],i*3);
  fit.set([joint,tip,1-w,node],i*4);
 }
 geometry.setAttribute('clothCoord',new THREE.BufferAttribute(coords,3));
 geometry.setAttribute('clothNormal',new THREE.BufferAttribute(normals,3));
 geometry.setAttribute('clothFit',new THREE.BufferAttribute(fit,4));
 const bends=ghostMeta.nodes.map(()=>0);ghostHand.mesh.material.uniforms.clothBend={value:bends};
 const shared=`
  float slackAt(vec3 p,vec3 n,vec3 fit,float bend){
   float inner=smoothstep(-.35,.65,n.z);
   float joint=fit.x*mix(.10,.66,inner)*(1.0+bend*.85);
   float palm=fit.z*(.22+.26*exp(-pow((p.y+4.0)/24.0,2.0)));
   return clamp((joint+palm)*(1.0-fit.y*.94),0.0,.95);
  }
  float foldAt(vec3 p,float slack,float palm){
   // Broad tucked ridges, rather than evenly spaced surface crosshatching.
   float phase=p.y*.62+.9*sin(p.x*.17)+.35*sin(p.z*.22);
   float finger=pow(.5+.5*cos(phase),4.0);
   float fanPhase=p.y*.29+p.x*.19+1.7*sin(p.x*.065);
   float fan=pow(.5+.5*cos(fanPhase),5.0);
   float secondary=pow(.5+.5*cos(p.y*.47-p.x*.31+.5*sin(p.z*.2)),8.0);
   return slack*(mix(finger,fan,palm)*3.8+secondary*palm*1.2-.45);
  }

 `;
 function vertex(source){return source.replace('void main(){',`
  attribute vec3 clothCoord;attribute vec3 clothNormal;attribute vec4 clothFit;
  uniform float clothBend[${bends.length}];
  varying vec3 vClothPosition;varying vec3 vClothNormal;varying vec3 vClothFit;varying float vClothSlack;
  ${shared}
  void main(){
   vClothPosition=clothCoord;vClothNormal=clothNormal;vClothFit=clothFit.xyz;
   vClothSlack=slackAt(clothCoord,normalize(clothNormal),clothFit.xyz,clothBend[int(clothFit.w)]);
   vec3 clothPosition=position+normal*foldAt(clothCoord,vClothSlack,clothFit.z);
 `).replace('skin*vec4(position,1.0)','skin*vec4(clothPosition,1.0)');}
 const fragment=`uniform float strength;varying vec3 vNormal;varying vec3 vView;varying float vPresence;
  varying vec3 vClothPosition;varying vec3 vClothNormal;varying vec3 vClothFit;varying float vClothSlack;
  ${shared}
  vec2 woven(vec2 uv,float tight){
   vec2 q=uv*.62,aa=max(fwidth(q),vec2(.025));
   vec2 d=abs(fract(q)-.5);
   // Stretched yarn is finer and its openings are wider.
   float width=mix(.23,.14,tight);
   vec2 yarn=1.0-smoothstep(vec2(width)-aa,vec2(width+.13)+aa,d);
   float alternate=mod(floor(q.x)+floor(q.y),2.0);
   float crossing=mix(yarn.x*.8+yarn.y*.24,yarn.x*.24+yarn.y*.8,alternate);
   float fibers=sin(q.x*39.0)*sin(q.y*43.0)*.025/(1.0+12.0*(aa.x+aa.y));
   return vec2(max(yarn.x,yarn.y),clamp(crossing+fibers,0.0,1.0));
  }
  void main(){
   vec3 p=vClothPosition;float slack=vClothSlack;
   float tight=clamp(.55+vClothFit.y*.4-slack,0.0,1.0);
   float fold=foldAt(p,slack,vClothFit.z);
   // Follow curved creases and fan across the palm; do not lay down a flat grid.
   vec3 yarnP=p;
   yarnP.y=p.y*(1.0-tight*.18)+slack*(1.05*sin(p.y*1.18+.55*sin(p.x*.23))+.45*sin(p.x*.18));
   yarnP.x=p.x*(1.0-tight*.09)+slack*.65*sin(p.y*.35+p.z*.12);
   yarnP.y+=vClothFit.z*(.012*p.x*p.x+.6*sin(p.x*.12));
   vec3 blend=pow(abs(normalize(vClothNormal)),vec3(4.0));blend/=max(dot(blend,vec3(1)),.001);
   vec2 weave=woven(yarnP.yz,tight)*blend.x+woven(yarnP.xz,tight)*blend.y+woven(yarnP.xy,tight)*blend.z;
   vec3 N=normalize(vNormal),V=normalize(vView);
   // Bump normals give gathered folds directional light as the hand turns.
   vec3 dx=dFdx(-vView),dy=dFdy(-vView),r1=cross(dy,N),r2=cross(N,dx);
   float det=dot(dx,r1);
   N=normalize(abs(det)*N-sign(det)*(dFdx(fold)*r1+dFdy(fold)*r2));
   float rim=pow(1.0-clamp(dot(N,V),0.0,1.0),3.0);
   float light=.48+.52*max(0.0,dot(N,normalize(vec3(-.5,.65,.8))));
   float crease=clamp(.84+fold*.38,.42,1.0);
   // Fine yarn becomes a supporting texture; raised folds carry the drawing.
   float ridge=smoothstep(.18,1.65,fold);
   float tuck=(1.0-smoothstep(.04,.4,abs(fold-.15)))*slack;
   vec3 cloth=mix(vec3(.17,.18,.17),vec3(.29,.29,.26),weave.y)*light*crease;
   cloth+=vec3(.38,.36,.31)*ridge;
   cloth*=1.0-tuck*.55;
   cloth=mix(cloth,vec3(.57,.55,.49),rim*.4);
   float alpha=(.21+.08*weave.x+.23*rim+slack*.12+ridge*.32)*strength*vPresence;
   gl_FragColor=vec4(cloth,alpha);
   #include <colorspace_fragment>
  }`;
 function update(){joints.forEach(j=>{const e=j.group.matrix.elements;const a=Math.acos(THREE.MathUtils.clamp((e[0]+e[5]+e[10]-1)*.5,-1,1));bends[ghostMeta.nodes.indexOf(j.ball_part)]=Math.min(1,a/1.2);});}
 return {vertex,fragment,update};
}
