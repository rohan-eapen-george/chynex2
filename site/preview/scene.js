import * as THREE from './vendor/three.module.min.js';

const stage = document.querySelector('#stage');
const slider = document.querySelector('#tension');
const play = document.querySelector('#play');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let renderer;
try { renderer = new THREE.WebGLRenderer({antialias:true,alpha:true}); }
catch { document.querySelector('#loading').textContent = 'This study needs WebGL. Try opening it in a browser with graphics acceleration enabled.'; }
if (renderer) init();

function init(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setClearColor(0,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.35;
  stage.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(32,1,.1,100);
  camera.position.set(.5,3.3,17);
  camera.lookAt(.3,-.25,0);
  scene.add(new THREE.HemisphereLight(0xffffff,0x292929,2));
  function light(x,y,z,power){const l=new THREE.DirectionalLight(0xffffff,power);l.position.set(x,y,z);scene.add(l);}
  light(-3,7,6,5);light(4,1,-4,5);light(5,-3,6,1.7);
  const root=new THREE.Group();scene.add(root);root.position.set(.9,-.15,0);root.rotation.set(.05,-.16,.1);
  const ceramic=new THREE.MeshStandardMaterial({color:0xb9b9b4,roughness:.3,metalness:.42});
  const dark=new THREE.MeshStandardMaterial({color:0x252729,roughness:.38,metalness:.7});
  const titanium=new THREE.MeshStandardMaterial({color:0x85898b,roughness:.24,metalness:.78});
  const cableMat=new THREE.MeshStandardMaterial({color:0xf2f0df,roughness:.4,metalness:.28,emissive:0x454437,emissiveIntensity:.18});
  const inset=new THREE.MeshStandardMaterial({color:0x080909,roughness:.65,metalness:.15});
  const v=(x,y,z=0)=>new THREE.Vector3(x,y,z);
  function mesh(geometry,material,parent=root){const m=new THREE.Mesh(geometry,material);parent.add(m);return m;}
  function cylinder(radius,depth,material,parent,x=0,y=0,z=0){const m=mesh(new THREE.CylinderGeometry(radius,radius,depth,40),material,parent);m.rotation.x=Math.PI/2;m.position.set(x,y,z);return m;}
  function tube(points,radius,material,parent,segments=60){return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),segments,radius,8,false),material,parent);}
  function plate(length,width,depth,material,parent,z){
    const s=new THREE.Shape(), a=.18,b=length-.17,w=width/2;
    s.moveTo(a,-w*.55);s.quadraticCurveTo(.02,-w,.28,-w);s.lineTo(b-.2,-w*.78);s.quadraticCurveTo(b+.08,-w*.6,b+.08,0);s.quadraticCurveTo(b+.08,w*.6,b-.2,w*.78);s.lineTo(.28,w);s.quadraticCurveTo(.02,w,a,w*.55);s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.065,bevelThickness:.055,curveSegments:16});
    const m=mesh(g,material,parent);m.position.z=z;return m;
  }
  // Three linked rigid bodies. Rotation is prescribed for an explanatory study,
  // not solved as a biomechanical or force simulation.
  const lengths=[2.15,1.62,1.19], joints=[], guides=[];
  const base=new THREE.Group();base.position.set(-1.3,.45,0);root.add(base);
  let parent=base;
  lengths.forEach((length,i)=>{
    const joint=new THREE.Group();parent.add(joint);if(i)joint.position.x=lengths[i-1];joints.push(joint);
    const width=.62-i*.09;
    plate(length,width,.17,dark,joint,-.14);
    plate(length,width,.06,ceramic,joint,.24);
    plate(length,width,.055,titanium,joint,-.32);
    // Recessed longitudinal channel and a fine machined seam.
    const slot=mesh(new THREE.CapsuleGeometry(.044,length*.48,4,10),inset,joint);slot.rotation.z=Math.PI/2;slot.position.set(length*.52,.03,.365);slot.scale.z=.23;
    cylinder(.29-i*.035,.72,dark,joint);
    for(const z of [-.405,.405]){
      cylinder(.225-i*.024,.06,titanium,joint,0,0,z);
      const ring=mesh(new THREE.TorusGeometry(.172-i*.02,.017,8,48),ceramic,joint);ring.position.set(0,0,z+(z>0?.04:-.04));
      cylinder(.067,.025,inset,joint,0,0,z+(z>0?.04:-.04));
      for(let n=0;n<3;n++){const a=n*Math.PI*2/3;cylinder(.025,.023,dark,joint,Math.cos(a)*.123,Math.sin(a)*.123,z+(z>0?.044:-.044));}
    }
    for(const x of [length*.32,length*.74]){
      const guide=new THREE.Group();guide.position.set(x,-width*.55,.38);joint.add(guide);guides.push(guide);
      const loop=mesh(new THREE.TorusGeometry(.072,.02,8,20),titanium,guide);loop.rotation.y=Math.PI/2;
      const foot=mesh(new THREE.BoxGeometry(.12,.12,.11),dark,joint);foot.position.set(x,-width*.39,.32);
    }
    parent=joint;
  });
  const anchor=new THREE.Object3D();anchor.position.set(lengths[2]-.08,-.1,.4);joints[2].add(anchor);
  cylinder(.1,.08,titanium,joints[2],lengths[2]-.08,-.1,.36);

  // Fixed actuator body with a moving carriage and a braided, contracting sleeve.
  const actuator=new THREE.Group();actuator.position.set(-4.25,.11,.36);root.add(actuator);
  for(const x of [0,1.38]){
    const collar=cylinder(.24,.17,titanium,actuator,x,0,0);collar.rotation.set(0,0,Math.PI/2);
  }
  const core=mesh(new THREE.CylinderGeometry(.115,.115,1.35,32),dark,actuator);core.rotation.z=Math.PI/2;core.position.x=.69;
  const braid=new THREE.Group();actuator.add(braid);
  for(let n=0;n<16;n++){
    const points=[];for(let k=0;k<=72;k++){let t=k/72,a=n*Math.PI/8+t*Math.PI*4*(n%2?1:-1);points.push(v(t*1.3+.04,Math.cos(a)*.165,Math.sin(a)*.165));}
    tube(points,.012,n%2?titanium:ceramic,braid,72);
  }
  const carriage=new THREE.Group();actuator.add(carriage);
  const nose=cylinder(.2,.2,ceramic,carriage);nose.rotation.set(0,0,Math.PI/2);
  const cableStart=new THREE.Object3D();cableStart.position.set(.12,0,.04);carriage.add(cableStart);
  const sleeve=mesh(new THREE.CylinderGeometry(.055,.055,1.35,24),titanium,root);sleeve.rotation.z=Math.PI/2;sleeve.position.set(-1.95,.1,.38);
  // Reference extension contour, quiet enough to read as a motion study.
  const ghostMat=new THREE.LineBasicMaterial({color:0x414141,transparent:true,opacity:.48});
  const trace=new THREE.Line(new THREE.BufferGeometry().setFromPoints([v(-1.3,.45,-.05),v(3.65,.45,-.05)]),ghostMat);root.add(trace);
  const route=new THREE.CatmullRomCurve3([v(-2.6,.1,.4),v(-1.3,.1,.4),v(3.5,.1,.4)]);
  const cableGeometry=new THREE.TubeGeometry(route,112,.028,8,false);
  const cable=mesh(cableGeometry,cableMat);
  const particles=Array.from({length:6},()=>mesh(new THREE.SphereGeometry(.045,10,8),new THREE.MeshBasicMaterial({color:0xffffff})));
  const cableVertices=cableGeometry.attributes.position;
  const cableNormals=cableGeometry.attributes.normal;
  const temp=new THREE.Vector3(), normal=new THREE.Vector3();
  const markers=[document.querySelector('#label-actuator'),document.querySelector('#label-tendon'),document.querySelector('#label-joint')];
  let width=1,height=1,auto=!reduced.matches,value=0,target=0,clock=0,last=0,drag=null,yaw=-.16,pitch=.05,visible=true,lastPhase='';
  function resize(){width=stage.clientWidth;height=stage.clientHeight;renderer.setSize(width,height);camera.aspect=width/height;camera.position.z=width<700?22:17;camera.fov=width<700?38:32;camera.updateProjectionMatrix();}
  new ResizeObserver(resize).observe(stage);resize();
  function state(){play.innerHTML=auto?'Pause <span aria-hidden="true">Ⅱ</span>':'Play <span aria-hidden="true">▷</span>';play.setAttribute('aria-label',auto?'Pause animation':'Play animation');}
  play.addEventListener('click',()=>{auto=!auto;clock=Math.acos(1-2*value)/Math.PI*5;state();});
  slider.addEventListener('input',()=>{auto=false;target=Number(slider.value)/100;state();});
  window.addEventListener('scroll',()=>{if(reduced.matches)return;auto=false;target=Math.min(1,window.scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight));slider.value=String(Math.round(target*100));state();},{passive:true});
  document.querySelector('#reset').addEventListener('click',()=>{yaw=-.16;pitch=.05;});
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button,input'))return;drag={x:e.clientX,y:e.clientY,yaw,pitch};stage.setPointerCapture(e.pointerId);});
  stage.addEventListener('pointermove',e=>{if(!drag)return;yaw=THREE.MathUtils.clamp(drag.yaw+(e.clientX-drag.x)*.004,-.85,.85);pitch=THREE.MathUtils.clamp(drag.pitch+(e.clientY-drag.y)*.003,-.4,.6);});
  for(const event of ['pointerup','pointercancel'])stage.addEventListener(event,()=>drag=null);
  document.addEventListener('visibilitychange',()=>{last=0;});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;}).observe(stage);
  reduced.addEventListener('change',()=>{auto=false;document.body.classList.toggle('reduced',reduced.matches);state();});
  document.body.classList.toggle('reduced',reduced.matches);state();
  function localPosition(object){return root.worldToLocal(object.getWorldPosition(new THREE.Vector3()));}
  function label(el,point,dx,dy){const p=root.localToWorld(point.clone()).project(camera);el.style.transform=`translate(${(p.x*.5+.5)*width+dx}px,${(-p.y*.5+.5)*height+dy}px)`;el.style.opacity='1';}
  function frame(time){
    requestAnimationFrame(frame);
    if(document.hidden||!visible){last=0;return;}
    const dt=last?Math.min((time-last)/1000,.05):0;last=time;
    if(auto){clock+=dt;target=(1-Math.cos(clock*Math.PI/5))*.5;}
    value+=(target-value)*(reduced.matches?1:1-Math.exp(-dt*9));
    if(auto)slider.value=String(Math.round(value*100));
    joints[0].rotation.z=-value*.72;joints[1].rotation.z=-value*1.02;joints[2].rotation.z=-value*.72;
    root.rotation.y+=(yaw-root.rotation.y)*.09;root.rotation.x+=(pitch-root.rotation.x)*.09;
    braid.scale.set(1-value*.21,1+value*.11,1+value*.11);
    carriage.position.x=1.39-value*.29;
    root.updateMatrixWorld(true);
    const points=[localPosition(cableStart),v(-1.47,.08,.4),...guides.map(localPosition),localPosition(anchor)];
    route.points=points;route.updateArcLengths();
    const frames=route.computeFrenetFrames(112,false);
    for(let i=0;i<=112;i++){
      route.getPointAt(i/112,temp);
      for(let j=0;j<=8;j++){
        const a=j/8*Math.PI*2,index=i*9+j;
        normal.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i],Math.sin(a));
        cableVertices.setXYZ(index,temp.x+normal.x*.028,temp.y+normal.y*.028,temp.z+normal.z*.028);
        cableNormals.setXYZ(index,normal.x,normal.y,normal.z);
      }
    }
    cableVertices.needsUpdate=true;cableNormals.needsUpdate=true;cableGeometry.computeBoundingSphere();
    particles.forEach((p,i)=>{p.visible=auto&&value>.06&&!reduced.matches;p.position.copy(route.getPointAt(1-((clock*.11+i/6)%1)));p.scale.setScalar(.7+value*.3);});
    label(markers[0],v(-3.6,.1,.4),-25,60);
    label(markers[1],points[3],-14,58);
    label(markers[2],localPosition(joints[2]),24,-45);
    const phase=value<.12?'At rest':value<.7?'Tendon travels':'Joints coordinate';
    if(phase!==lastPhase){document.querySelector('#phase').textContent=phase;document.querySelector('#explanation').textContent=phase==='At rest'?'The mechanism rests in extension.':phase==='Tendon travels'?'A contracting element draws the tendon inward.':'One continuous tendon links the movement.';lastPhase=phase;}
    renderer.render(scene,camera);
  }
  document.querySelector('#loading').remove();
  requestAnimationFrame(frame);
}
