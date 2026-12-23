import * as THREE from '../vendor/three.module.min.js';
const host=document.querySelector('#viewer');
const loading=document.querySelector('#loading');
const status=document.querySelector('#status');
try{await start();}catch(e){loading.textContent='The assembly could not be loaded. Reload to try again.';status.textContent='Preview unavailable';console.error(e);}
async function start(){
 const [metaResponse,binaryResponse]=await Promise.all([fetch('assembly.json'),fetch('geometry.bin')]);
 if(!metaResponse.ok||!binaryResponse.ok)throw new Error('Missing assembly assets');
 const [meta,buffer]=await Promise.all([metaResponse.json(),binaryResponse.arrayBuffer()]);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;host.prepend(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,1,.1,2000);camera.up.set(0,-1,0);
 scene.add(new THREE.HemisphereLight(0xffffff,0x333944,2));
 for(const [x,y,z,power] of [[-120,-180,280,3.8],[150,100,100,2.5],[40,-60,-170,3]]){const l=new THREE.DirectionalLight(0xffffff,power);l.position.set(x,y,z);scene.add(l);}
 const origin=new THREE.Vector3(...meta.origin),parts=[];
 for(const part of meta.parts){
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,part.positionOffset,part.positionCount),3));geo.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,part.indexOffset,part.indexCount),1));geo.computeVertexNormals();geo.computeBoundingSphere();
  const isCap=part.name.includes('cap');const mat=new THREE.MeshStandardMaterial({color:isCap?0xb99761:0xaebbc6,metalness:isCap?.48:.32,roughness:.4,side:THREE.DoubleSide});
  const obj=new THREE.Mesh(geo,mat);scene.add(obj);
  const R=new THREE.Matrix4().set(...part.rotation[0],0,...part.rotation[1],0,...part.rotation[2],0,0,0,0,1);
  const q=new THREE.Quaternion().setFromRotationMatrix(R);
  const shift=origin.clone().applyMatrix4(R).add(new THREE.Vector3(...part.translation)).sub(origin);
  parts.push({...part,obj,isCap,q,shift});
 }
 let corrected=true,selected='all',capMode='solid',theta=-.24,phi=.17,distance=325,desiredDistance=325;
 let target=new THREE.Vector3(0,-6,0),desiredTarget=target.clone(),drag=null,dirty=true;
 const focus=document.querySelector('#focus');
 const names={'1st':'Thumb','2nd':'Index','3rd':'Middle','4th':'Ring','5th':'Little'};
 meta.joints.forEach((j,i)=>{const op=document.createElement('option');op.value=String(i);op.textContent=j.joint.replace(/1st|2nd|3rd|4th|5th/g,m=>names[m]);focus.append(op);});
 function change(){
  const joint=selected==='all'?null:meta.joints[Number(selected)];
  const cap=joint?meta.caps.find(c=>c.parent===joint.socket_part):null;
  // A parent may have several sockets (the palm); pair its cap by digit.
  let capName=cap?.cap;
  if(joint?.socket_part==='BaseAndmetacarpal')capName=joint.joint==='Thumb CMC'?'combination thumb cap':joint.joint.split(' ')[0]+' Metacarpal cap';
  for(const p of parts){
   p.obj.position.copy(corrected?p.shift:new THREE.Vector3());p.obj.quaternion.copy(corrected?p.q:new THREE.Quaternion());
   const active=!joint||p.name===joint.ball_part||p.name===joint.socket_part||p.name===capName;
   p.obj.visible=active&&!(p.isCap&&capMode==='hidden');
   p.obj.material.transparent=p.isCap&&capMode==='clear';p.obj.material.opacity=p.isCap&&capMode==='clear'?.2:1;p.obj.material.depthWrite=!(p.isCap&&capMode==='clear');
  }
  if(joint){
   desiredTarget=new THREE.Vector3(...joint.corrected_center).sub(origin);desiredDistance=joint.socket_radius*7.7;
   document.querySelector('#joint-title').textContent=joint.joint.replace(/1st|2nd|3rd|4th|5th/g,m=>names[m]);
   document.querySelector('#joint-note').textContent=corrected?'Ball and cavity centers coincide. Switch caps to transparent or hidden to inspect the seat.':'Original exported positions. Compare with the corrected assembly to see the center offset.';
  }else{desiredTarget.set(0,-6,0);desiredDistance=host.clientWidth<600?380:325;document.querySelector('#joint-title').textContent='31 parts · 15 joints';document.querySelector('#joint-note').textContent='Select a joint to inspect its seating and cap.';}
  document.querySelector('#corrected').setAttribute('aria-pressed',String(corrected));document.querySelector('#original').setAttribute('aria-pressed',String(!corrected));status.textContent=corrected?'Corrected assembly':'Original STL positions';dirty=true;
 }
 document.querySelector('#corrected').onclick=()=>{corrected=true;change();};document.querySelector('#original').onclick=()=>{corrected=false;change();};focus.onchange=()=>{selected=focus.value;change();};document.querySelector('#caps').onchange=e=>{capMode=e.target.value;change();};
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{theta=b.dataset.view==='back'?Math.PI:b.dataset.view==='side'?Math.PI/2:0;phi=0;dirty=true;});
 document.querySelector('#reset').onclick=()=>{theta=-.24;phi=.17;change();};document.querySelector('#zoom-in').onclick=()=>{desiredDistance=Math.max(16,desiredDistance*.8);dirty=true;};document.querySelector('#zoom-out').onclick=()=>{desiredDistance=Math.min(750,desiredDistance/ .8);dirty=true;};
 host.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,theta,phi};host.setPointerCapture(e.pointerId);});
 host.addEventListener('pointermove',e=>{if(!drag)return;theta=drag.theta-(e.clientX-drag.x)*.006;phi=THREE.MathUtils.clamp(drag.phi+(e.clientY-drag.y)*.006,-1.45,1.45);dirty=true;});
 for(const name of ['pointerup','pointercancel'])host.addEventListener(name,()=>drag=null);
 host.addEventListener('wheel',e=>{e.preventDefault();desiredDistance=THREE.MathUtils.clamp(desiredDistance*Math.exp(e.deltaY*.001),16,750);dirty=true;},{passive:false});
 function resize(){renderer.setSize(host.clientWidth,host.clientHeight);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();dirty=true;}
 new ResizeObserver(resize).observe(host);resize();change();loading.remove();
 function draw(){requestAnimationFrame(draw);if(document.hidden)return;const moving=Math.abs(distance-desiredDistance)>.01||target.distanceTo(desiredTarget)>.01;if(!dirty&&!moving)return;distance=THREE.MathUtils.lerp(distance,desiredDistance,.16);target.lerp(desiredTarget,.16);camera.position.copy(target).add(new THREE.Vector3(Math.sin(theta)*Math.cos(phi),-Math.sin(phi),Math.cos(theta)*Math.cos(phi)).multiplyScalar(distance));camera.lookAt(target);renderer.render(scene,camera);dirty=false;}
 draw();
}
