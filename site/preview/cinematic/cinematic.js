import {createTimeline} from '../vendor/anime.esm.min.js';
// The sequence uses the approved material-study hand (silver bones, silver housings,
// ghost outline, coloured tendons). ./model.js is the previous look, kept for reference.
import {createHandScene} from '../material-study/model.js?v=dark-hand-1';

const film=document.querySelector('#film'),host=document.querySelector('#scene');
const chapters=[...document.querySelectorAll('.chapter')],buttons=[...document.querySelectorAll('[data-jump]')];
const anchors=[...document.querySelectorAll('[data-anchor]')];
const watch=document.querySelector('#watch'),pause=document.querySelector('#pause');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const boundaries=[0,.18,.33,.49,.78,1.001],destinations=[0,.235,.395,.565,.825];
const clamp=v=>Math.min(1,Math.max(0,v));
let auto=false,autoStart=0,autoFrom=0,model,timeline,lastP=-1,lastTime=0,needsResize=true,currentChapter=-1,rafId=0,inView=true,renderCount=0;
const state={x:-8,y:1,z:11,distance:440,theta:-.38,phi:.12,curl:.06,ghost:.85,explode:0,spotlight:0,hardware:0};
function extent(){return Math.max(1,film.offsetHeight-innerHeight);}
function progress(){return clamp((scrollY-film.offsetTop)/extent());}
function wake(){if(!rafId&&model&&!document.hidden&&inView)rafId=requestAnimationFrame(loop);}
function stop(){auto=false;pause.hidden=true;document.querySelector('#scroll-label').textContent='Scroll to discover';}
function go(p,smooth=true){stop();window.scrollTo({top:film.offsetTop+p*extent(),behavior:smooth&&!reduced.matches?'smooth':'instant'});}
buttons.forEach((b,i)=>b.addEventListener('click',()=>go(destinations[i])));
document.querySelector('#replay').addEventListener('click',()=>go(0));
for(const name of ['wheel','touchstart','pointerdown'])window.addEventListener(name,e=>{if(e.target.closest?.('#watch'))return;if(auto)stop();},{passive:true});
window.addEventListener('keydown',e=>{if(['Escape','ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)&&auto)stop();});
pause.addEventListener('click',stop);
function playFrom(start){auto=true;autoStart=performance.now();autoFrom=start;pause.hidden=false;document.querySelector('#scroll-label').textContent='Playing · scroll to take control';wake();}
watch.addEventListener('click',()=>{if(reduced.matches){go(destinations[1],false);return;}playFrom(progress()>.95?0:progress());});
document.querySelector('#watch-motion').addEventListener('click',()=>{if(reduced.matches){go(.99,false);return;}playFrom(.815);});
function writeCopy(p){
 const which=Math.min(4,boundaries.findIndex((v,i)=>i<5&&p>=v&&p<boundaries[i+1]));
 if(which!==currentChapter){
  chapters.forEach((el,i)=>{el.classList.toggle('is-active',i===which);el.setAttribute('aria-hidden',String(i!==which));el.inert=i!==which;});
  buttons.forEach((b,i)=>{if(i===which)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});currentChapter=which;
 }
 chapters.forEach((el,i)=>{
  const fadeIn=i===0?1:clamp((p-boundaries[i])/.026),fadeOut=i===4?1:clamp((boundaries[i+1]-p)/.026);
  const a=Math.min(fadeIn,fadeOut);el.style.opacity=i===which?a:0;el.style.transform=`translateY(${(1-a)*12}px)`;
 });
 buttons.forEach((b,i)=>b.querySelector('i').style.transform=`scaleX(${clamp((p-boundaries[i])/(boundaries[i+1]-boundaries[i]))})`);
}
function addShot(at,next){
 const previous=timeline.duration;
 timeline.add(state,{...next,duration:at-previous,ease:'inOut(3)'},previous);
}
function setupTimeline(){
 timeline=createTimeline({autoplay:false});
 addShot(1200,{curl:1,distance:420,theta:-.24});
 addShot(2300,{ghost:0,curl:.5,distance:430,theta:.65});
 addShot(2900,{hardware:1,curl:0,distance:500,theta:.9});
 addShot(3700,{explode:1,x:-22,y:101,z:15,distance:860,theta:-.58,phi:.08});
 addShot(4350,{explode:1,theta:-.44});
 const [x,y,z]=model.actuatorTarget;
 addShot(5200,{explode:0,spotlight:1,x,y,z,distance:252,theta:.08,phi:.03,curl:0});
 addShot(5950,{curl:1,distance:235,theta:.16});
 addShot(6300,{curl:.3});
 addShot(7100,{x:33,y:-7,z:0,distance:270,theta:.32,phi:.16,curl:1});
 addShot(7400,{curl:0});
 // Establish the complete assembly at rest before starting the final gesture.
 addShot(7950,{hardware:1,spotlight:0,ghost:.65,x:-20,y:83,z:20,distance:760,theta:-.3,phi:.12,curl:0});
 addShot(8600,{curl:0,distance:760});
 // Flexion and the camera approach start together; all hardware stays assembled.
 addShot(9750,{x:-8,y:1,z:11,distance:440,theta:-.5,phi:.26,curl:1,ghost:.9});
 addShot(10000,{curl:1});
 timeline.seek(0);
}
function updateLabels(p){
 const points=model.labels();
 const explodeAlpha=clamp((p-.35)/.025)*clamp((.46-p)/.035);
 const detailAlpha=clamp((p-.535)/.025)*clamp((.63-p)/.025);
 for(const el of anchors){const point=points[el.dataset.anchor],alpha=el.classList.contains('detail')?detailAlpha:explodeAlpha;el.style.opacity=point.visible?alpha:0;el.style.transform=`translate(${point.x+8}px,${point.y-8}px)`;}
}
function loop(now){
 rafId=0;
 if(document.hidden||!inView)return;
 if(auto){const next=autoFrom+(now-autoStart)/26000;window.scrollTo(0,film.offsetTop+Math.min(1,next)*extent());if(next>=1)stop();else wake();}
 let p=progress();
 if(reduced.matches){const i=Math.max(0,boundaries.findIndex((v,i)=>i<5&&p>=v&&p<boundaries[i+1]));p=destinations[i];}
 if(Math.abs(p-lastP)<.000025&&!needsResize)return;
 lastTime=now;lastP=p;
 if(needsResize){model.resize();needsResize=false;}
 timeline.seek(p*10000,true);
 // One independent index actuator is featured in the close-up; full-hand curl
 // resumes only after the camera returns. Motion retains the verified joint axes.
 model.frame({...state,isolated:p>=.485&&p<.745});
 writeCopy(p);updateLabels(p);
 if(++renderCount%30===0||renderCount===1)host.dataset.performance=JSON.stringify(model.diagnostics());
}
try{
 model=await createHandScene(host);setupTimeline();
 document.querySelector('#loading').remove();watch.disabled=false;
 if(reduced.matches)document.querySelector('#watch-label').textContent='Explore the scenes';
 new ResizeObserver(()=>{needsResize=true;wake();}).observe(host);
 window.addEventListener('scroll',wake,{passive:true});
 new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;if(inView)wake();else stop();}).observe(film);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(rafId)cancelAnimationFrame(rafId);rafId=0;}else wake();});
 reduced.addEventListener('change',()=>{stop();lastP=-1;document.querySelector('#watch-label').textContent=reduced.matches?'Explore the scenes':'Watch the sequence';wake();});
 wake();
 // A compact diagnostic hook for local preview verification.
 window.cinematicPreview={seek:p=>go(clamp(p),false),getState:()=>({progress:progress(),chapter:currentChapter,...state,...model.diagnostics()})};
}catch(error){
 console.error(error);host.classList.add('error');
 document.querySelector('#loading').textContent='The 3D preview could not load. Reload this page to try again, or use “Explore the hand” above.';
}
