const host=document.querySelector('#handStage');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let model,visible=false,raf=0,last=0,rotation=0,resize=true,loading=false;
function draw(time){
 raf=0;if(!model||!visible||document.hidden)return;
 if(!resize&&last&&time-last<50){wake();return;}
 const elapsed=last?Math.min(time-last,100)/1000:0;last=time;
 if(resize){model.resize();resize=false;}
 if(!reduced.matches)rotation+=elapsed*2*Math.PI/90;
 model.frame({x:-28,y:76,z:19,distance:790*Math.max(1,host.clientHeight/host.clientWidth/1.18),theta:-.3+rotation,phi:.12,roll:0,curl:0,ghost:0,hardware:1,explode:0,spotlight:0,isolated:false});
 host.classList.add('ready');if(!reduced.matches)wake();
}
function wake(){if(!raf&&visible&&model&&!document.hidden)raf=requestAnimationFrame(draw);}
function pause(){cancelAnimationFrame(raf);raf=0;last=0;}
async function load(){
 if(loading)return;loading=true;
 try{const {createHandScene}=await import('../preview/material-study/model.js?v=restored-1');model=await createHandScene(host,{maxPixelRatio:2,includeGhost:false});new ResizeObserver(()=>{resize=true;wake()}).observe(host);wake();}
 catch(error){console.error('Hand preview could not load',error);host.setAttribute('aria-label','Mechanical hand and twisted-string actuator assembly.');}
}
if(host){new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){load();wake()}else pause()},{rootMargin:'100px'}).observe(host);reduced.addEventListener('change',()=>{pause();wake()});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else wake()});}
