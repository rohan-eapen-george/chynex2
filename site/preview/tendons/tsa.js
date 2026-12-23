import * as THREE from '../vendor/three.module.min.js';
export function createTSA(scene,meta,buffer,origin,colors,makeCable,options={}){
 const V=p=>new THREE.Vector3(...p),root=new THREE.Group();
 root.matrixAutoUpdate=false;root.matrix.set(...meta.rotation[0],meta.translation[0]-origin.x,...meta.rotation[1],meta.translation[1]-origin.y,...meta.rotation[2],meta.translation[2]-origin.z,0,0,0,1);scene.add(root);
 const geometries=new Map();for(const p of meta.parts){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,p.positionOffset,p.positionCount),3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,p.indexOffset,p.indexCount),1));g.computeVertexNormals();g.computeBoundingSphere();geometries.set(p.name,g);}
 const shellMat=new THREE.MeshStandardMaterial({color:0x90a3b1,metalness:.25,roughness:.46,transparent:true,opacity:.1,depthWrite:false,side:THREE.FrontSide});
 const rail=new THREE.Mesh(geometries.get('finalrail'),shellMat);root.add(rail);
 const hub=new THREE.Mesh(geometries.get('finalmotorhub'),new THREE.MeshStandardMaterial({color:0x778794,metalness:.4,roughness:.42,transparent:true,opacity:.3,depthWrite:false}));hub.position.y=meta.hubOffset;root.add(hub);
 const drives=meta.lanes.map(lane=>{
  const color=colors[lane.kind],mat=new THREE.MeshStandardMaterial({color,metalness:.5,roughness:.35}),metal=new THREE.MeshStandardMaterial({color:0x52616d,metalness:.72,roughness:.35});
  const keyAngle=Math.atan2(lane.key[0],lane.key[2]),slider=new THREE.Group();slider.rotation.y=keyAngle;root.add(slider);
  const disc=new THREE.Mesh(geometries.get('NORotDisc'),mat);disc.position.set(-3.28,-1,-4.28);slider.add(disc);
  const rotor=new THREE.Group();rotor.position.copy(V(lane.motorCenter));root.add(rotor);const flip=new THREE.Group();flip.rotation.x=Math.PI;rotor.add(flip);const attachment=new THREE.Mesh(geometries.get('RotDiscMotorAttachment'),mat);attachment.position.set(-3.28,0,-3.28);flip.add(attachment);
  const motor=new THREE.Mesh(new THREE.CylinderGeometry(4,4,24,18),metal);motor.position.copy(V(lane.motorCenter));motor.position.y+=13;root.add(motor);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.65,.65,5,10),mat);shaft.position.copy(V(lane.motorCenter));shaft.position.y+=1.5;root.add(shaft);
  const drive={...lane,slider,rotor,motor,shaft,disc,keyAngle,stroke:0,theta:0,displayTwistRadius:.28,strings:[],clamped:false};
  drive.centerAt=y=>{const t=(y-lane.top[1])/(lane.bottom[1]-lane.top[1]);return V(lane.top).lerp(V(lane.bottom),t);};
  drive.world=p=>p.clone().applyMatrix4(root.matrix);
  drive.outlet=()=>drive.world(drive.centerAt(210.7));
  drive.output=()=>drive.world(drive.centerAt(lane.restY+drive.stroke).add(new THREE.Vector3(0,-1,0)));
  drive.trunkStart=()=>[drive.output(),drive.outlet()];
  drive.stringPath=sign=>{
   const start=V(lane.rotorFace),end=drive.centerAt(lane.restY+drive.stroke).add(new THREE.Vector3(0,1,0)),pts=[];
   const u=new THREE.Vector3(Math.cos(keyAngle),0,-Math.sin(keyAngle)),w=new THREE.Vector3(Math.sin(keyAngle),0,Math.cos(keyAngle));
   const steps=Math.max(options.minStringSteps??80,Math.ceil(drive.theta/(2*Math.PI)*(options.stepsPerTurn??25)));
   for(let i=0;i<=steps;i++){const t=i/steps,angle=drive.theta*(1-t),r=drive.displayTwistRadius+1.32*(Math.exp(-t*48)+Math.exp(-(1-t)*48));pts.push(drive.world(start.clone().lerp(end,t).addScaledVector(u,sign*r*Math.cos(angle)).addScaledVector(w,-sign*r*Math.sin(angle))));}
   return pts;
  };
  for(const sign of [-1,1]){const line=makeCable(lane.muscle,lane.kind,()=>drive.stringPath(sign),.095);line.isTwist=true;line.endpoint.visible=false;drive.strings.push(line);}
  return drive;
 });
 function update(strokes){
  for(const d of drives){const desired=strokes[d.muscle]||0;d.stroke=THREE.MathUtils.clamp(desired,-10,22);d.clamped=Math.abs(desired-d.stroke)>.01;
   const restLength=V(d.rotorFace).distanceTo(d.centerAt(d.restY).add(new THREE.Vector3(0,1,0))),freeLength=restLength+12;
   const currentLength=V(d.rotorFace).distanceTo(d.centerAt(d.restY+d.stroke).add(new THREE.Vector3(0,1,0)));
   d.theta=Math.sqrt(Math.max(0,freeLength*freeLength-currentLength*currentLength))/.28;d.slider.position.copy(d.centerAt(d.restY+d.stroke));d.rotor.rotation.y=d.keyAngle+d.theta;
  }
 }
 function appearance({reveal,hidden,active}){rail.visible=hub.visible=!hidden;rail.material.opacity=reveal?.1:1;rail.material.transparent=reveal;rail.material.depthWrite=!reveal;hub.material.opacity=reveal?.3:1;hub.material.transparent=reveal;hub.material.depthWrite=!reveal;
  for(const d of drives){const visible=active(d);d.slider.visible=d.rotor.visible=d.motor.visible=d.shaft.visible=visible&&!hidden;}
 }
 update({});return {root,drives,update,appearance,focus:V([32,310,35]).applyMatrix4(root.matrix),assemblyFocus:V([32,235,35]).applyMatrix4(root.matrix)};
}
