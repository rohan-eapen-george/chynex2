import * as THREE from '../vendor/three.module.min.js';
import {createSketchStyle} from './sketch.js?v=dark-hand-1';
import {createTSA} from '../tendons/tsa.js?v=display-detail-1';
import {createGhostHand} from '../tendons/ghost-hand.js?v=ghost-restored';
// Isolated material study derived from ../cinematic/model.js on 2026-09-23.
// Geometry, routing and articulation are retained; the production preview is unchanged.
export async function createHandScene(host,{maxPixelRatio=1.5,includeGhost=true,closeUpStringRadius=.28,displayMesh=false}={}){
 const tier=displayMesh?'standard':'original';
 let finishName='current';
 const paths=['../assembly/assembly.json','../assembly/geometry.bin','../tendons/routes.json','../tendons/palm-bundle.json','../tendons/back-fans.json','../tendons/tsa.json','../tendons/tsa.bin','./outer-hand/ghost-hand.json?v=original-shape','./outer-hand/ghost-hand.bin?v=original-shape','./extensor-clearance.json?v=dark-hand-1'];
 if(displayMesh){
  paths[0]='../cinematic/display/assembly-standard.json';
  paths[1]='../cinematic/display/geometry-standard.bin';
 }
 if(!includeGhost)paths.splice(7,2);
 const responses=await Promise.all(paths.map(p=>fetch(new URL(p,import.meta.url))));
 if(responses.some(r=>!r.ok)) throw Error('Missing assembly assets');
 const [meta,buffer,routes,palmBundle,backFans,tsaMeta,tsaBuffer,ghostMeta,ghostBuffer,extensorClearance]=await Promise.all([responses[0].json(),responses[1].arrayBuffer(),responses[2].json(),responses[3].json(),responses[4].json(),responses[5].json(),responses[6].arrayBuffer(),includeGhost?responses[7].json():null,includeGhost?responses[8].arrayBuffer():null,responses[includeGhost?9:7].json()]);
 const V=p=>new THREE.Vector3(...p), origin=V(meta.origin), scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(34,1,.1,2000);camera.up.set(0,-1,0);
 let pixelRatio=Math.min(devicePixelRatio,maxPixelRatio);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(pixelRatio);renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;host.prepend(renderer.domElement);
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
 const ghostHand=includeGhost?createGhostHand(scene,ghostMeta,ghostBuffer,bones):{mesh:new THREE.Mesh(),update(){},appearance(){}};
 if(!includeGhost)ghostHand.mesh.visible=false;
 const levels=Object.fromEntries(tsaMeta.lanes.map(l=>[l.muscle,0]));
 const world=(part,p)=>V(p).sub(origin).applyMatrix4(bones.get(part).matrixWorld);
 const dotGeo=new THREE.SphereGeometry(.38,10,7),anchorGeo=new THREE.SphereGeometry(.55,12,8);
 function guideMarker(g,digit,kind){
  const mesh=new THREE.Mesh(dotGeo,new THREE.MeshBasicMaterial({color:colors[kind],transparent:true,opacity:.8,depthTest:false}));mesh.renderOrder=3;scene.add(mesh);markers.push({mesh,g,digit,kind});
 }
 function cable(muscle,kind,build,radius=.16){
  radius*=4; // Display thickness: well above the true cable size so tendons read clearly.
  const count=1200,sides=6,geometry=new THREE.BufferGeometry(),positions=new Float32Array((count+1)*sides*3),normals=new Float32Array(positions.length),uvs=new Float32Array((count+1)*sides*2),indices=[];
  for(let i=0;i<=count;i++)for(let k=0;k<sides;k++){const v=i*sides+k;uvs[2*v]=k/sides;uvs[2*v+1]=i/count;if(i<count){const next=i*sides+(k+1)%sides;indices.push(v,next,v+sides,next,next+sides,v+sides);}}
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.setIndex(indices);
  const material=new THREE.MeshStandardMaterial({color:colors[kind],emissive:colors[kind],emissiveIntensity:.18,roughness:.33,metalness:.3});
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
  const endpoint=new THREE.Mesh(anchorGeo,new THREE.MeshStandardMaterial({color:colors[kind],metalness:.6,roughness:.3}));scene.add(endpoint);
  const item={muscle,digit:null,kind,build,radius,count,sides,mesh,endpoint,positions,normals,samples:new Float32Array((count+1)*3),ringCos:Array.from({length:sides},(_,k)=>Math.cos(k/sides*Math.PI*2)),ringSin:Array.from({length:sides},(_,k)=>Math.sin(k/sides*Math.PI*2)),length:0,restLength:null};cables.push(item);return item;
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
 function crossJoint(out,g,j,clearance=.34){
  const next=passage(g),center=world(j.socket_part,j.corrected_center),radius=j.outer_radius+clearance;
  append(out,around(out.at(-1),next[0],center,radius));append(out,next.slice(1));
 }
 function jointFor(part){return joints.find(j=>j.ball_part===part);}
 const mechanism=createTSA(scene,tsaMeta,tsaBuffer,origin,colors,cable);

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
     for(const bone of chosen){
      let gs=bone[key];if(drive.muscle==='apl')gs=gs.slice(0,1);if(!gs.length)continue;
      const supported=drive.kind==='extensor'&&extensorClearance[bone.part];
      if(supported){const path=bone===chosen.at(-1)?{...supported,points:supported.points.slice(0,supported.guideStart+supported.guideCount)}:supported;crossJoint(out,shiftedGuide(path,offset),jointFor(bone.part),.65);}
      else {crossJoint(out,shiftedGuide(gs[0],offset),jointFor(bone.part),drive.kind==='extensor'?.65:.34);for(const g of gs.slice(1))append(out,passage(shiftedGuide(g,offset)));}
     }
     const bone=chosen.at(-1);out.push(world(bone.part,drive.muscle==='apl'?bone.aplAttachment:bone.attachments[key]));return out;
    },drive.kind==='deep'?.16:.13);branch.digit=digitId;
   }
  }
 }
 function updateTube(c,points){
  // Reuse numeric buffers: no per-sample Vector3 allocations or trigonometry.
  const samples=c.samples,spacing=.55;let n=1;c.length=0;
  samples[0]=points[0].x;samples[1]=points[0].y;samples[2]=points[0].z;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=Math.hypot(dx,dy,dz);
   if(length<1e-6)continue;c.length+=length;
   const divisions=Math.max(1,Math.ceil(length/spacing));
   if(n+divisions>c.count+1)throw Error(`Tendon sampling capacity exceeded: ${c.muscle}, twist=${!!c.isTwist}, ${n+divisions}/${c.count+1}`);
   for(let k=1;k<=divisions;k++){const t=k/divisions,j=n++*3;samples[j]=a.x+dx*t;samples[j+1]=a.y+dy*t;samples[j+2]=a.z+dz*t;}
  }
  if(c.restLength===null)c.restLength=c.length;
  let ux=0,uy=0,uz=0;
  for(let i=0;i<n;i++){
   const prev=Math.max(0,i-1)*3,next=Math.min(n-1,i+1)*3;
   let tx=samples[next]-samples[prev],ty=samples[next+1]-samples[prev+1],tz=samples[next+2]-samples[prev+2];
   const tl=Math.hypot(tx,ty,tz)||1;tx/=tl;ty/=tl;tz/=tl;
   if(i===0){if(Math.abs(tz)<.9){ux=ty;uy=-tx;uz=0;}else{ux=0;uy=tz;uz=-ty;}}
   else{const dot=ux*tx+uy*ty+uz*tz;ux-=tx*dot;uy-=ty*dot;uz-=tz*dot;}
   const ul=Math.hypot(ux,uy,uz)||1;ux/=ul;uy/=ul;uz/=ul;
   const vx=ty*uz-tz*uy,vy=tz*ux-tx*uz,vz=tx*uy-ty*ux;
   for(let k=0;k<c.sides;k++){
    const cos=c.ringCos[k],sin=c.ringSin[k],nx=ux*cos+vx*sin,ny=uy*cos+vy*sin,nz=uz*cos+vz*sin,j=(i*c.sides+k)*3;
    c.positions[j]=samples[i*3]+nx*c.radius;c.positions[j+1]=samples[i*3+1]+ny*c.radius;c.positions[j+2]=samples[i*3+2]+nz*c.radius;
    c.normals[j]=nx;c.normals[j+1]=ny;c.normals[j+2]=nz;
   }
  }
  c.mesh.geometry.setDrawRange(0,(n-1)*c.sides*6);
  for(const attribute of [c.mesh.geometry.attributes.position,c.mesh.geometry.attributes.normal]){attribute.clearUpdateRanges();attribute.addUpdateRange(0,n*c.sides*3);attribute.needsUpdate=true;}
  c.endpoint.position.copy(points.at(-1));
 }
 let gestureDigits=null;
 function jointAngle(j){
  const id=j.ball_part.slice(0,3),L=levels;
  if(gestureDigits){
   const amount=gestureDigits[Number(id[0])-1];
   // Keep the thumb outside the closed fingers rather than folding through them.
   if(id==='1st')return amount*(j.joint==='Thumb CMC'?-35:j.joint.includes('MCP')?45:40);
   return amount*(j.joint.includes('MCP')?62:j.joint.includes('PIP')?88:52);
  }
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
 function pose(presentation={hardware:1,explode:0,spotlight:0},indexOnly=false){
  for(const j of joints){
   const a=jointAngle(j)*Math.PI/180;
   // The gesture study uses a parallel index curl plane. The earlier inward
   // fan converged into the middle finger when making a closed fist.
   const axis=gestureDigits&&j.ball_part.startsWith('2nd')&&j.joint.includes('MCP')?handLateral:j.axis;
   j.group.matrix.makeRotationAxis(axis,a);j.group.matrix.setPosition(j.center.clone().sub(j.center.clone().applyMatrix4(j.group.matrix)));j.group.matrixWorldNeedsUpdate=true;
  }
  root.updateMatrixWorld(true);ghostHand.update();
  const strokes={},paths=new Map(),excursions={};
  for(const c of cables){
   if(c.isTwist||c.isTrunk)continue;
   // Every branch contributes to shared actuator travel, even if only
   // the index moves. Reuse the measured length of fixed branches.
   if(!indexOnly||c.digit==='2nd'){
    const points=c.build();
    paths.set(c,points);
    c.measuredLength=measure(points);
    if(c.restLength===null)c.restLength=c.measuredLength;
   }
   (excursions[c.muscle]??=[]).push(c.restLength-c.measuredLength);
  }
  for(const d of mechanism.drives){const x=excursions[d.muscle]||[0];strokes[d.muscle]=x.reduce((a,b)=>a+b,0)/x.length;}
  mechanism.update(strokes);
  for(const c of cables){
   if(presentation.explode>=.025)continue;
   if((c.isTwist||c.isTrunk)&&presentation.hardware<=.01)continue;
   if(presentation.spotlight>.98&&c.muscle!=='fdp_index')continue;
   if(c.isTwist||c.isTrunk){
    // String and trunk shape depend on the drive, not camera motion.
    const drive=muscleFor(c.muscle);
    if(indexOnly && c.lastStroke===drive.stroke && c.lastRadius===drive.displayTwistRadius)continue;
    c.lastStroke=drive.stroke;
    c.lastRadius=drive.displayTwistRadius;
   }else if(!paths.has(c))continue;
   updateTube(c,paths.get(c)||c.build());
  }
  if(!indexOnly)for(const m of markers)m.mesh.position.copy(world(m.g.part,m.g.center));

 }

 const baseMatrix=mechanism.root.matrix.clone();
 const rail=mechanism.root.children[0],hub=mechanism.root.children[1];
 const savedPositions=new Map(parts.map(p=>[p.mesh,p.mesh.position.clone()]));
 const hubY=hub.position.y;
 const drivePositions=new Map(mechanism.drives.flatMap(d=>[d.rotor,d.motor,d.shaft].map(o=>[o,o.position.clone()])));
 const featured=muscleFor('fdp_index');
 const actuatorTarget=featured.world(V(featured.rotorFace).lerp(featured.centerAt(featured.restY),.5));
 const handTarget=V([145,91,76]).sub(origin);
 let previousCurl=-1,previousIsolated=-1,previousMask='',previousGesture='';
 let viewWidth=host.clientWidth,viewHeight=host.clientHeight;const frameTimes=[];
 function opacity(material,value){
  const transparent=value<.999;if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true;}material.opacity=value;material.depthWrite=value>.95;
 }
 function frame(s){
  const frameStart=performance.now();
  // Close-up string separation is a display aid; TSA travel still uses its ideal .28 radius.
  featured.displayTwistRadius=s.spotlight>.98?closeUpStringRadius:.28;
  // Kinematics are evaluated in the assembled frame. Exploded offsets are display only.
  mechanism.root.matrix.copy(baseMatrix);
  for(const [o,p] of drivePositions)o.position.copy(p);
  hub.position.y=hubY;
  const mask=`${s.hardware>.01}:${s.explode<.025}:${s.spotlight>.98}`;
  const gestureKey=s.digits? s.digits.join(','):'';
  gestureDigits=s.digits||null;
  const modeChanged=s.isolated!==previousIsolated||mask!==previousMask||gestureKey!==previousGesture;
  if(s.curl!==previousCurl||modeChanged){
   for(const d of mechanism.drives)levels[d.muscle]=(d.kind==='deep'||d.kind==='superficial')?s.curl*(s.isolated&&d.muscle!=='fdp_index'?0:1):0;
   const indexOnly=displayMesh && s.isolated && !s.digits && !modeChanged && !s.explode;
   pose(s,indexOnly);previousCurl=s.curl;previousIsolated=s.isolated;previousMask=mask;previousGesture=gestureKey;
  }
  const spread=s.explode;
  for(const p of parts){
   p.mesh.position.copy(savedPositions.get(p.mesh));
   if(p.name==='2nd Metacarpal cap')p.mesh.position.addScaledVector(V([.5,-.15,1]),spread*30);
   opacity(p.mesh.material,1-s.spotlight*.92);
   // Retain the index as the destination of the highlighted tendon.
   if(p.name.startsWith('2nd'))opacity(p.mesh.material,1-s.spotlight*.5);
  }
  mechanism.root.matrix.elements[12]+=handLongitudinal.x*spread*48;
  mechanism.root.matrix.elements[13]+=handLongitudinal.y*spread*48;
  mechanism.root.matrix.elements[14]+=handLongitudinal.z*spread*48;
  mechanism.root.matrixWorldNeedsUpdate=true;
  hub.position.y=hubY+spread*62;
  for(const [o,p] of drivePositions)o.position.copy(p).addScaledVector(V([0,1,0]),spread*62);
  rail.visible=hub.visible=s.hardware>.01;
  opacity(rail.material,s.hardware*THREE.MathUtils.lerp(.16+spread*.24,.035,s.spotlight));
  opacity(hub.material,s.hardware*THREE.MathUtils.lerp(.48+spread*.3,.06,s.spotlight));
  for(const d of mechanism.drives){
   const strength=s.hardware*(d.muscle==='fdp_index'?1:1-s.spotlight*.98);
   for(const o of [d.slider,d.rotor,d.motor,d.shaft]){o.visible=s.hardware>.01&&(s.spotlight<=.98||d.muscle==='fdp_index');o.traverse(c=>{if(c.isMesh)opacity(c.material,strength);});}
  }
  for(const c of cables){
   c.mesh.visible=(s.spotlight<=.98||c.muscle==='fdp_index')&&spread<.025&&(!(c.isTwist||c.isTrunk)||s.hardware>.01);
   c.endpoint.visible=c.mesh.visible&&!c.isTwist&&!c.isTrunk;
   const strength=c.muscle==='fdp_index'?1:1-s.spotlight*.98;
   c.mesh.material.emissiveIntensity=(finishName==='graphite'?.06:.18)+(c.muscle==='fdp_index'?s.spotlight*.35:0);
   opacity(c.mesh.material,strength*((c.isTwist||c.isTrunk)?s.hardware:1));opacity(c.endpoint.material,strength);
  }
  for(const m of markers)m.mesh.visible=false;
  ghostHand.appearance({enabled:true,strength:s.ghost,selected:'hand',surface:'solid'});
  const focus=new THREE.Vector3(s.x,s.y,s.z);
  const mobile=viewWidth<600;
  const d=s.distance*(mobile?(.87+.25*s.spotlight):1);
  camera.position.copy(focus).add(new THREE.Vector3(Math.sin(s.theta)*Math.cos(s.phi),-Math.sin(s.phi),Math.cos(s.theta)*Math.cos(s.phi)).multiplyScalar(d));
  camera.up.set(0,-1,0);
  if(s.roll)camera.up.applyAxisAngle(camera.position.clone().sub(focus).normalize(),s.roll);
  camera.lookAt(focus);const envelope=ghostHand.mesh.visible;sketchStyle.update();
  // The sketch style hides the envelope; keep the ghost outline in both finishes.
  ghostHand.mesh.visible=envelope;renderer.render(scene,camera);
  frameTimes.push(performance.now()-frameStart);if(frameTimes.length>120)frameTimes.shift();
 }
 function resize(){viewWidth=host.clientWidth;viewHeight=host.clientHeight;const nextRatio=Math.min(devicePixelRatio,maxPixelRatio);if(nextRatio!==pixelRatio){pixelRatio=nextRatio;renderer.setPixelRatio(pixelRatio);}renderer.setSize(viewWidth,viewHeight);camera.aspect=viewWidth/viewHeight;camera.updateProjectionMatrix();}
 resize();
 function project(point){const p=point.clone().project(camera);return {x:(p.x*.5+.5)*viewWidth,y:(-.5*p.y+.5)*viewHeight,visible:Math.abs(p.x)<.95&&Math.abs(p.y)<.93&&p.z<1};}
 function labels(){return {
  hand:project(handTarget.clone()),
  rail:project(V([32,260,35]).applyMatrix4(mechanism.root.matrix)),
  hub:project(V([32,348+hub.position.y-hubY,35]).applyMatrix4(mechanism.root.matrix)),
  rotor:project(featured.world(V(featured.rotorFace))),
  slider:project(featured.output())
 };}
 pose();

 // The woven yarn is no longer loaded; a detached stand-in satisfies the sketch style's hook.
 renderer.render(scene,camera); // initialise the renderer before the environment bake
 const sketchStyle=createSketchStyle(scene,renderer,{parts,cables,ghostHand,wovenHand:{mesh:new THREE.Mesh(ghostHand.mesh.geometry,ghostHand.mesh.material)},rail,hub,motors:mechanism.drives.map(d=>d.motor)});
 function setFinish(name){
  finishName=name==='graphite'?'graphite':'current';
  sketchStyle.setEnabled(finishName==='graphite');
 }
 setFinish('graphite');
 return {setFinish,frame,camera,handMeshes:parts.map(p=>p.mesh),resize,labels,handTarget:handTarget.toArray(),actuatorTarget:actuatorTarget.toArray(),
  diagnostics:()=>({tier,cpuFrameMedianMs:frameTimes.length?[...frameTimes].sort((a,b)=>a-b)[Math.floor(frameTimes.length*.5)]:0,cpuFrameP95Ms:frameTimes.length?[...frameTimes].sort((a,b)=>a-b)[Math.floor(frameTimes.length*.95)]:0,drawCalls:renderer.info.render.calls,joints:joints.length,drives:mechanism.drives.length,cables:cables.length,ghost:ghostHand.mesh.visible,triangles:renderer.info.render.triangles,stroke:featured.stroke,turns:featured.theta/(2*Math.PI)})};
}
