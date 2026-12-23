import * as THREE from '../vendor/three.module.min.js';
import {createTSA} from './tsa.js';
import {createGhostHand} from './ghost-hand.js?v=ghost-restored';
const $=s=>document.querySelector(s), host=$('#viewer'), loading=$('#loading');
try { await start(); } catch(error) { loading.textContent='The tendon study could not load. Please reload.'; $('#status').textContent='Preview unavailable'; console.error(error); }
async function start(){
 const responses=await Promise.all(['../assembly/assembly.json','../assembly/geometry.bin','routes.json','palm-bundle.json','back-fans.json','tsa.json','tsa.bin','ghost-hand.json?v=ghost-restored','ghost-hand.bin?v=ghost-restored'].map(p=>fetch(p)));
 if(responses.some(r=>!r.ok)) throw Error('Missing assembly assets');
 const [meta,buffer,routes,palmBundle,backFans,tsaMeta,tsaBuffer,ghostMeta,ghostBuffer]=await Promise.all([responses[0].json(),responses[1].arrayBuffer(),responses[2].json(),responses[3].json(),responses[4].json(),responses[5].json(),responses[6].arrayBuffer(),responses[7].json(),responses[8].arrayBuffer()]);
 const V=p=>new THREE.Vector3(...p), origin=V(meta.origin), scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(34,1,.1,2000);camera.up.set(0,-1,0);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;host.prepend(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xffffff,0x29313e,2));
 for(const [x,y,z,power] of [[-120,-180,280,3.8],[150,100,100,2],[40,-60,-170,3]]){const l=new THREE.DirectionalLight(0xffffff,power);l.position.set(x,y,z);scene.add(l);}
 const bones=new Map(), root=new THREE.Group();scene.add(root);bones.set('BaseAndmetacarpal',root);
 // Proposed curl planes in the hand frame. The source slot-derived axes remain
 // in routes.json for review; these preview axes produce an inward finger fan.
 const curlPlaneAngles={'2nd':34,'3rd':0,'4th':0,'5th':-15};
 const handLateral=V(tsaMeta.rotation.map(row=>row[0])),handLongitudinal=V(tsaMeta.rotation.map(row=>row[1]));
 const joints=routes.joints.map(j=>{
  const group=new THREE.Group();group.matrixAutoUpdate=false;bones.get(j.socket_part).add(group);bones.set(j.ball_part,group);
  let axis=V(j.axis);const plane=curlPlaneAngles[j.ball_part.slice(0,3)];
  if(j.joint.includes('MCP')&&plane!==undefined){const a=plane*Math.PI/180;axis=handLateral.clone().multiplyScalar(Math.cos(a)).addScaledVector(handLongitudinal,Math.sin(a)).normalize();}
  return {...j,group,center:V(j.corrected_center).sub(origin),axis};
 });
 const parts=meta.parts.map(part=>{
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,part.positionOffset,part.positionCount),3));geo.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,part.indexOffset,part.indexCount),1));geo.computeVertexNormals();geo.computeBoundingSphere();
  const cap=meta.caps.find(c=>c.cap===part.name),isCap=!!cap;
  const material=new THREE.MeshStandardMaterial({color:isCap?0xb59a71:0x98a9b7,metalness:isCap?.45:.32,roughness:.43,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geo,material),R=new THREE.Matrix4().set(...part.rotation[0],0,...part.rotation[1],0,...part.rotation[2],0,0,0,0,1);
  mesh.quaternion.setFromRotationMatrix(R);mesh.position.copy(origin).applyMatrix4(R).add(V(part.translation)).sub(origin);bones.get(cap?cap.parent:part.name).add(mesh);
  return {...part,mesh,isCap,parent:cap?.parent};
 });
 const colors={deep:0xf0ab6e,superficial:0xbe9aee,extensor:0x79d9da,abductor:0xb8d68a};
 const cables=[],markers=[];
 const ghostHand=createGhostHand(scene,ghostMeta,ghostBuffer,bones);
 let ghostEnabled=true,ghostStrength=.65;
 let selected='hand',routeMode='all',surface='solid',showGuides=false,pull=0,playing=false,phase=0;
 let activeMuscle='curl',reveal=true;const levels=Object.fromEntries(tsaMeta.lanes.map(l=>[l.muscle,0]));
 let theta=-.25,phi=.11,distance=680,desiredDistance=680,target=new THREE.Vector3(-18,85,20),desiredTarget=target.clone(),dirty=true,drag=null;
 const world=(part,p)=>V(p).sub(origin).applyMatrix4(bones.get(part).matrixWorld);
 const direction=(part,p)=>V(p).transformDirection(bones.get(part).matrixWorld);
 const dotGeo=new THREE.SphereGeometry(.38,10,7),anchorGeo=new THREE.SphereGeometry(.55,12,8);
 function guideMarker(g,digit,kind){
  const mesh=new THREE.Mesh(dotGeo,new THREE.MeshBasicMaterial({color:colors[kind],transparent:true,opacity:.8,depthTest:false}));mesh.renderOrder=3;scene.add(mesh);markers.push({mesh,g,digit,kind});
 }
 function cable(muscle,kind,build,radius=.16){
  const count=1200,sides=6,geometry=new THREE.BufferGeometry(),positions=new Float32Array((count+1)*sides*3),normals=new Float32Array(positions.length),uvs=new Float32Array((count+1)*sides*2),indices=[];
  for(let i=0;i<=count;i++)for(let k=0;k<sides;k++){const v=i*sides+k;uvs[2*v]=k/sides;uvs[2*v+1]=i/count;if(i<count){const next=i*sides+(k+1)%sides;indices.push(v,next,v+sides,next,next+sides,v+sides);}}
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.setIndex(indices);
  const material=new THREE.MeshStandardMaterial({color:colors[kind],emissive:colors[kind],emissiveIntensity:.18,roughness:.33,metalness:.3});
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
  const endpoint=new THREE.Mesh(anchorGeo,new THREE.MeshStandardMaterial({color:colors[kind],metalness:.6,roughness:.3}));scene.add(endpoint);
  const item={muscle,digit:null,kind,build,radius,count,sides,mesh,endpoint,positions,normals,length:0,restLength:null};cables.push(item);return item;
 }
 function passage(g){return g.points.map(p=>world(g.part,p));}
 function append(out,points){for(const p of points)if(!out.length||out.at(-1).distanceToSquared(p)>.006)out.push(p);}
 // Explicit circular wrapping around the spherical housings. Passages remain fixed
 // to their STL part; only spans between parts are recomputed during articulation.
 function around(a,b,c,r){
  const av=a.clone().sub(c),bv=b.clone().sub(c),la=av.length(),lb=bv.length();
  if(la<=r||lb<=r)return [b];
  const u=av.clone().normalize(),v=bv.clone().normalize(),angle=Math.acos(THREE.MathUtils.clamp(u.dot(v),-1,1));
  const alpha=Math.acos(r/la),beta=Math.acos(r/lb);
  if(angle<=alpha+beta||angle<.001)return [b];
  const w=v.clone().addScaledVector(u,-u.dot(v)).normalize(),points=[];
  for(let i=0;i<=14;i++){const t=THREE.MathUtils.lerp(alpha,angle-beta,i/14);points.push(c.clone().addScaledVector(u,r*Math.cos(t)).addScaledVector(w,r*Math.sin(t)));}
  points.push(b);return points;
 }
 function crossJoint(out,g,j){
  const next=passage(g),center=world(j.socket_part,j.corrected_center),radius=j.outer_radius+.34;
  append(out,around(out.at(-1),next[0],center,radius));append(out,next.slice(1));
 }
 function jointFor(part){return joints.find(j=>j.ball_part===part);}
 const mechanism=createTSA(scene,tsaMeta,tsaBuffer,origin,colors,cable);
 const muscles=$('#muscle');mechanism.drives.forEach(d=>{const option=document.createElement('option');option.value=d.muscle;option.textContent=String(d.id+1).padStart(2,'0')+' · '+d.label;muscles.append(option);});
 const muscleFor=id=>mechanism.drives.find(d=>d.muscle===id);
 function measure(points){let total=0;for(let i=1;i<points.length;i++)total+=points[i].distanceTo(points[i-1]);return total;}
 const pworld=points=>points.map(p=>world('BaseAndmetacarpal',p));
 function shiftedGuide(g,offset){return {...g,points:g.points.map(p=>[p[0]+offset,p[1],p[2]])};}
 function fingerBase(drive,digit){
  const flex=drive.kind==='deep'||drive.kind==='superficial';let out;
  if(flex){const trunk=palmBundle.trunks[drive.muscle];out=[world('BaseAndmetacarpal',trunk.at(-1))];append(out,pworld(palmBundle.fans[drive.muscle][digit.id].slice(1)));}
  else out=pworld(backFans[drive.muscle][digit.id]);
  const g=digit.base[flex?'flexor':'extensor'];if(g)append(out,passage(g));return out;
 }
 for(const drive of mechanism.drives){
  const flex=drive.kind==='deep'||drive.kind==='superficial';
  const trunk=cable(drive.muscle,drive.kind,()=>{const points=drive.trunkStart();if(flex)append(points,pworld(palmBundle.trunks[drive.muscle]));return points;},.16);trunk.isTrunk=true;
  if(flex){const ps=palmBundle.trunks[drive.muscle];guideMarker({part:'BaseAndmetacarpal',center:ps[Math.floor(ps.length/2)]},'all',drive.kind);}
  for(const digitId of drive.digits){
   const digit=routes.digits.find(d=>d.id===digitId),key=flex?'flexor':'extensor';
   const offset=drive.muscle==='fds'?.2:['ei','edm','epb'].includes(drive.muscle)?.18:0;
   for(const g of [digit.base[key],...digit.bones.flatMap(b=>b[key])].filter(Boolean))guideMarker(g,digitId,drive.kind);
   if(drive.muscle==='fds'){
    const prox=digit.bones[0],middle=digit.bones[1];
    middle.split.forEach(g=>{
     guideMarker(g,digitId,'superficial');
     const branch=cable(drive.muscle,'superficial',()=>{const out=fingerBase(drive,digit);crossJoint(out,shiftedGuide(prox.flexor[0],offset),jointFor(prox.part));for(const g of prox.flexor.slice(1))append(out,passage(shiftedGuide(g,offset)));crossJoint(out,g,jointFor(middle.part));out.push(world(middle.part,g.attachment));return out;},.12);branch.digit=digitId;
    });
   }else{
    const chosen=drive.muscle==='apl'?digit.bones.slice(0,1):drive.muscle==='epb'?digit.bones.slice(0,2):digit.bones;
    const branch=cable(drive.muscle,drive.kind,()=>{
     const out=fingerBase(drive,digit);
     for(const bone of chosen){let gs=bone[key];if(drive.muscle==='apl')gs=gs.slice(0,1);if(!gs.length)continue;crossJoint(out,shiftedGuide(gs[0],offset),jointFor(bone.part));for(const g of gs.slice(1))append(out,passage(shiftedGuide(g,offset)));}
     const bone=chosen.at(-1);out.push(world(bone.part,drive.muscle==='apl'?bone.aplAttachment:bone.attachments[key]));return out;
    },drive.kind==='deep'?.16:.13);branch.digit=digitId;
   }
  }
 }
 function updateTube(c,points){
  // Piecewise arc-length sampling preserves passage points without spline overshoot.
  const samples=[points[0]];c.length=0;
  for(let i=1;i<points.length;i++){const length=points[i].distanceTo(points[i-1]);if(length<1e-6)continue;c.length+=length;const divisions=Math.max(1,Math.ceil(length/.55));for(let k=1;k<=divisions;k++)samples.push(points[i-1].clone().lerp(points[i],k/divisions));}
  if(samples.length>c.count+1)throw Error('Tendon sampling capacity exceeded');if(c.restLength===null)c.restLength=c.length;
  const tangent=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3(),normal=new THREE.Vector3();
  for(let i=0;i<samples.length;i++){
   const center=samples[i];tangent.subVectors(samples[Math.min(i+1,samples.length-1)],samples[Math.max(0,i-1)]).normalize();
   if(i===0)u.crossVectors(tangent,Math.abs(tangent.z)<.9?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0)).normalize();
   else u.addScaledVector(tangent,-u.dot(tangent)).normalize();
   v.crossVectors(tangent,u);
   for(let k=0;k<c.sides;k++){
    const a=k/c.sides*Math.PI*2;normal.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));const ix=(i*c.sides+k)*3;
    c.positions[ix]=center.x+normal.x*c.radius;c.positions[ix+1]=center.y+normal.y*c.radius;c.positions[ix+2]=center.z+normal.z*c.radius;normal.toArray(c.normals,ix);
   }
  }
  c.mesh.geometry.setDrawRange(0,(samples.length-1)*c.sides*6);
  c.mesh.geometry.attributes.position.needsUpdate=true;c.mesh.geometry.attributes.normal.needsUpdate=true;c.endpoint.position.copy(points.at(-1));
 }
 function jointAngle(j){
  const id=j.ball_part.slice(0,3),L=levels;
  if(id==='1st'){
   if(j.joint==='Thumb CMC')return 11*L.fpl-16*L.apl;
   if(j.joint.includes('MCP'))return 32*L.fpl-25*L.epb-15*L.epl;
   return 44*L.fpl-40*L.epl;
  }
  const fdp=id==='2nd'?L.fdp_index:L.fdp_group,ed=id==='2nd'||id==='3rd'?L.ed_radial:L.ed_ulnar,individual=id==='2nd'?L.ei:id==='5th'?L.edm:0;
  if(j.joint.includes('MCP'))return 14*fdp+14*L.fds-20*ed-12*individual;
  if(j.joint.includes('PIP'))return 20*fdp+28*L.fds-30*ed-16*individual;
  return 36*fdp-25*ed-15*individual;
 }
 function pose(){
  for(const j of joints){const a=jointAngle(j)*Math.PI/180;j.group.matrix.makeRotationAxis(j.axis,a);j.group.matrix.setPosition(j.center.clone().sub(j.center.clone().applyMatrix4(j.group.matrix)));j.group.matrixWorldNeedsUpdate=true;}
  scene.updateMatrixWorld(true);ghostHand.update();
  const strokes={},paths=new Map(),excursions={};
  for(const c of cables){if(c.isTwist||c.isTrunk)continue;const points=c.build(),length=measure(points);paths.set(c,points);if(c.restLength===null)c.restLength=length;(excursions[c.muscle]??=[]).push(c.restLength-length);}
  for(const d of mechanism.drives){const x=excursions[d.muscle]||[0];strokes[d.muscle]=x.reduce((a,b)=>a+b,0)/x.length;}
  mechanism.update(strokes);
  for(const c of cables)updateTube(c,paths.get(c)||c.build());
  for(const m of markers)m.mesh.position.copy(world(m.g.part,m.g.center));
  $('#pull').value=(pull*100).toFixed(1);$('#pull-value').value=Math.round(pull*100)+'%';updateReadout();dirty=true;
 }
 function updateReadout(){
  const d=muscleFor(activeMuscle);
  $('#route-title').textContent=d?d.name:'11 rails · 9 muscle functions';
  $('#route-note').textContent=d?(d.provisional?'Provisional ED split. ':'')+d.label+'. Slider travel '+d.stroke.toFixed(1)+' model units; '+(d.theta/(2*Math.PI)).toFixed(1)+' total turns.':"FDP index is independent of FDP middle/ring/little. Select a muscle to adjust its input; other settings are retained.";
 }
 function activeDrive(d){const finger=selected==='all'||selected==='hand'||selected==='actuators'||selected==='palm'||d.digits.includes(selected);return finger&&(routeMode==='all'||(routeMode==='selected'?(activeMuscle==='curl'||d.muscle===activeMuscle):d.kind===routeMode));}
 function visible(){
  for(const p of parts){const belongs=selected==='all'||selected==='hand'||selected==='actuators'||selected==='palm'||p.name.startsWith(selected)||(p.name==='combination thumb cap'&&selected==='1st')||p.name==='BaseAndmetacarpal';p.mesh.visible=belongs&&surface!=='routes';const ghost=surface==='ghost'||(selected!=='all'&&selected!=='hand'&&selected!=='actuators'&&selected!=='palm'&&p.name==='BaseAndmetacarpal');p.mesh.material.transparent=ghost;p.mesh.material.opacity=ghost?.13:1;p.mesh.material.depthWrite=!ghost;}
  for(const c of cables){const d=muscleFor(c.muscle),on=activeDrive(d)&&(!c.digit||selected==='all'||selected==='hand'||selected==='actuators'||selected==='palm'||selected===c.digit);c.mesh.visible=on;c.endpoint.visible=on&&!c.isTwist&&!c.isTrunk;}
  for(const m of markers)m.mesh.visible=(selected==='all'||selected==='hand'||selected==='actuators'||selected==='palm'||m.digit===selected||m.digit==='all')&&(showGuides||surface==='routes')&&(routeMode==='all'||routeMode==='selected'||routeMode===m.kind);
  ghostHand.appearance({enabled:ghostEnabled,strength:ghostStrength,selected,surface});
  mechanism.appearance({reveal,hidden:surface==='routes',active:activeDrive});$('#status').textContent='Your STL parts · twisted-string study';dirty=true;
 }
 function focus(){
  if(selected==='all'){desiredTarget.set(-18,85,20);desiredDistance=host.clientWidth<600?790:680;}
  else if(selected==='hand'){desiredTarget.copy(V([145,91,76]).sub(origin));desiredDistance=host.clientWidth<600?425:390;}
  else if(selected==='actuators'){desiredTarget.copy(mechanism.focus);desiredDistance=410;}
  else if(selected==='palm'){desiredTarget.copy(V([138,139,85]).sub(origin));desiredDistance=220;}
  else{const d=routes.digits.find(d=>d.id===selected),first=jointFor(d.bones[0].part),last=d.bones.at(-1);desiredTarget.copy(V(first.corrected_center).add(V(last.flexor.at(-1).center)).multiplyScalar(.5).sub(origin));desiredDistance=selected==='1st'?235:240;}
 }
 $('#focus').onchange=e=>{selected=e.target.value;focus();visible();};$('#routing').onchange=e=>{routeMode=e.target.value;visible();};$('#surface').onchange=e=>{surface=e.target.value;visible();};$('#guides').onchange=e=>{showGuides=e.target.checked;visible();};$('#reveal').onchange=e=>{reveal=e.target.checked;visible();};
 $('#ghost').onchange=e=>{ghostEnabled=e.target.checked;visible();};$('#ghost-opacity').oninput=e=>{ghostStrength=Number(e.target.value)/100;$('#ghost-value').textContent=Math.round(ghostStrength*100)+'%';visible();};
 const playButton=$('#play');function playState(){playButton.textContent=playing?'Pause movement':'Play movement';playButton.setAttribute('aria-pressed',String(playing));}
 function setInput(value){pull=value;if(activeMuscle==='curl'){for(const d of mechanism.drives)levels[d.muscle]=d.kind==='deep'||d.kind==='superficial'?value:0;}else levels[activeMuscle]=value;pose();}
 muscles.onchange=e=>{activeMuscle=e.target.value;playing=false;playState();pull=activeMuscle==='curl'?levels.fdp_index:levels[activeMuscle];$('#pull').value=pull*100;$('#pull-value').value=Math.round(pull*100)+'%';updateReadout();visible();};
 playButton.onclick=()=>{playing=!playing;phase=Math.acos(1-2*pull);playState();};$('#pull').oninput=e=>{playing=false;playState();setInput(Number(e.target.value)/100);};$('#release').onclick=()=>{playing=false;playState();for(const k in levels)levels[k]=0;pull=0;pose();};
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{const top=b.dataset.view==='top';theta=top?Math.atan2(-handLongitudinal.x,-handLongitudinal.z):b.dataset.view==='back'?Math.PI:b.dataset.view==='side'?Math.PI/2:0;phi=top?Math.asin(handLongitudinal.y):0;dirty=true;});$('#reset').onclick=()=>{theta=-.25;phi=.11;focus();dirty=true;};$('#zoom-in').onclick=()=>{desiredDistance=Math.max(25,desiredDistance*.8);dirty=true;};$('#zoom-out').onclick=()=>{desiredDistance=Math.min(1100,desiredDistance/.8);dirty=true;};
 host.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,theta,phi};host.setPointerCapture(e.pointerId);});host.addEventListener('pointermove',e=>{if(!drag)return;theta=drag.theta-(e.clientX-drag.x)*.006;phi=THREE.MathUtils.clamp(drag.phi+(e.clientY-drag.y)*.006,-1.45,1.45);dirty=true;});for(const name of ['pointerup','pointercancel'])host.addEventListener(name,()=>drag=null);host.addEventListener('wheel',e=>{e.preventDefault();desiredDistance=THREE.MathUtils.clamp(desiredDistance*Math.exp(e.deltaY*.001),25,1100);dirty=true;},{passive:false});
 function resize(){renderer.setSize(host.clientWidth,host.clientHeight);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();dirty=true;}new ResizeObserver(resize).observe(host);resize();
 pose();visible();focus();loading.remove();
 let previous=performance.now();
 function draw(now){requestAnimationFrame(draw);const dt=Math.min(.05,(now-previous)/1000);previous=now;if(document.hidden)return;
  if(playing){phase+=dt*.7;setInput((1-Math.cos(phase))/2);}
  const moving=Math.abs(distance-desiredDistance)>.01||target.distanceTo(desiredTarget)>.01;if(!dirty&&!moving)return;
  distance=THREE.MathUtils.lerp(distance,desiredDistance,.16);target.lerp(desiredTarget,.16);camera.position.copy(target).add(new THREE.Vector3(Math.sin(theta)*Math.cos(phi),-Math.sin(phi),Math.cos(theta)*Math.cos(phi)).multiplyScalar(distance));camera.lookAt(target);renderer.render(scene,camera);dirty=false;
 }
 requestAnimationFrame(draw);
 // Read-only diagnostics for review; no printing geometry is generated here.
 window.tendonStudy={getDiagnostics:()=>({pull,selected,activeMuscle,levels:{...levels},guides:markers.length,paths:cables.length,cableRoutes:cables.filter(c=>!c.isTwist).map(c=>({muscle:c.muscle,digit:c.digit,visible:c.mesh.visible,length:c.length,first:c.build()[0].toArray(),last:c.build().at(-1).toArray()})),maxCenterError:Math.max(...joints.map(j=>world(j.ball_part,j.corrected_center).distanceTo(world(j.socket_part,j.corrected_center)))),fingerTips:routes.digits.map(d=>({id:d.id,point:world(d.bones.at(-1).part,d.bones.at(-1).attachments.flexor.map((x,i)=>(x+d.bones.at(-1).attachments.extensor[i])/2)).toArray()})),thumbTip:world(routes.digits[0].bones.at(-1).part,routes.digits[0].bones.at(-1).attachments.flexor).toArray(),actuators:mechanism.drives.map(d=>({muscle:d.muscle,stroke:d.stroke,turns:d.theta/(2*Math.PI),clamped:d.clamped,sliderRotation:d.slider.rotation.y,keyAngle:d.keyAngle})),renderer:renderer.info.render})};
}
