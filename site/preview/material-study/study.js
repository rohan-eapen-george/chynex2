import {createHandScene} from './model.js?v=dark-hand-1';

const host=document.querySelector('#scene');
const curl=document.querySelector('#curl'),envelope=document.querySelector('#envelope');
const titles={graphite:'Satin <br>graphite.',current:'The current <br>finish.'};
const descriptions={graphite:'Soft grey joints. Muted colored tendons.<br>A hand shaped by light and shadow.',current:'Blue-grey structure. Warm gold caps.<br>The original lighting and outer shell.'};
const swatches={graphite:['#55585a','#929492','#292c2e','#c39169','#a395b9','#7eafae','#9ea986'],current:['#98a9b7','#b59a71','#52616d','#f0ab6e','#be9aee','#79d9da','#b8d68a']};
let model,view='hand',finish='graphite',frame=0,turn=0,tilt=0,drag;
function draw(){
 frame=0;if(!model)return;
 const mobile=host.clientWidth<500;
 let state={x:-8,y:1,z:11,distance:mobile?470:445,theta:-.38+turn,phi:.12+tilt,curl:Number(curl.value)/100,ghost:envelope.checked?.65:0,explode:0,spotlight:0,hardware:0,isolated:false};
 if(view==='assembly')Object.assign(state,{x:-20,y:83,z:20,distance:mobile?835:790,hardware:1});
 if(view==='actuator'){const [x,y,z]=model.actuatorTarget;Object.assign(state,{x,y,z,distance:mobile?295:275,theta:.12+turn,phi:.03+tilt,ghost:0,hardware:1,spotlight:1,isolated:true});}
 model.frame(state);
}
function requestDraw(){if(!frame)frame=requestAnimationFrame(draw);}
function updateGroup(selector,value,key){document.querySelectorAll(selector).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===value)));}
document.querySelectorAll('[data-finish]').forEach(b=>b.addEventListener('click',()=>{
 finish=b.dataset.finish;model.setFinish(finish);updateGroup('[data-finish]',finish,'finish');
 document.querySelector('#finish-title').innerHTML=titles[finish];document.querySelector('#finish-description').innerHTML=descriptions[finish];
 document.querySelector('#finish-note').textContent=finish==='graphite'?'Matte polymer · satin joints · neutral smoke':'Blue-grey body · gold caps · cool transparent shell';
 document.querySelectorAll('#palette i').forEach((s,i)=>s.style.setProperty('--swatch',swatches[finish][i]));
 document.querySelector('#palette').setAttribute('aria-label',finish==='graphite'?'Graphite, satin grey, charcoal, and muted tendon colors':'Blue-grey, gold, dark metal, and original tendon colors');
 host.setAttribute('aria-label',finish==='graphite'?'ChyneX hand in satin graphite with lighter joints and colored tendons':'ChyneX hand with original blue-grey structure and gold caps');requestDraw();
}));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;turn=tilt=0;updateGroup('[data-view]',view,'view');envelope.disabled=view==='actuator';requestDraw();}));
curl.addEventListener('input',()=>{document.querySelector('#curl-value').textContent=curl.value+'%';requestDraw();});envelope.addEventListener('change',requestDraw);
host.addEventListener('pointerdown',e=>{if(!model||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,turn,tilt};host.setPointerCapture(e.pointerId);host.classList.add('dragging');});
host.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;turn=drag.turn+(e.clientX-drag.x)*.008;tilt=Math.max(-.5,Math.min(.5,drag.tilt+(e.clientY-drag.y)*.004));requestDraw();});
function endDrag(){drag=null;host.classList.remove('dragging');}
host.addEventListener('pointerup',endDrag);host.addEventListener('pointercancel',endDrag);host.addEventListener('lostpointercapture',endDrag);
try{
 model=await createHandScene(host);document.querySelector('#loading').remove();
 document.querySelectorAll('button,input').forEach(el=>el.disabled=false);
 new ResizeObserver(()=>{model.resize();requestDraw();}).observe(host);requestDraw();
}catch(error){console.error(error);document.querySelector('#loading').textContent='The model could not load. Please reload the preview.';}
