import { render,clamp } from './loom.js'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const mix=(a,b,t)=>a+(b-a)*t
function install(logo){
  const big=logo.hasAttribute('data-display')
  const header=!!logo.closest('header')
  const opening=()=>header && document.documentElement.classList.contains('opening')
  function finishOpening(){
    if(opening())document.dispatchEvent(new Event('logo-ready'))
  }
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)return finishOpening()
  canvas.setAttribute('aria-hidden','true')
  logo.append(canvas)
  logo.classList.add('live')
  const state={big,drag:0,x:375,dy:0,hover:0,steer:0,age:2,release:2,origin:0,flight:0,zoom:1,time:0}
  let automatic=false, visible=false, played=false, raf=0, inTime=-1e4, outTime=-1e4, last=0, until=0, pressing=null
  let over=false, focused=false, px=375, py=140, block=false, zoom=1
  const wake=(ms=900)=>{
    if(!visible||reduced.matches||document.hidden)return
    until=Math.max(until,performance.now()+ms)
    if(!raf)raf=requestAnimationFrame(tick)
  }
  function reset(){
    automatic=false
    finishOpening()
    cancelAnimationFrame(raf)
    last=raf=until=0
    inTime=outTime=-1e4
    over=focused=block=false
    pressing=null
    Object.assign(state,{drag:0,dy:0,hover:0,steer:0,zoom:1})
    logo.classList.remove('plucked','threaded')
  }
  function resize(){
    const w=logo.getBoundingClientRect().width
    const dpr=Math.min(3,devicePixelRatio||1)
    const density=w*(big?1:1.55)*dpr/750
    canvas.width=Math.ceil(750*(big?1.14:1.45)*density)
    canvas.height=Math.ceil(284*2.10*density)
    const sx=canvas.width/(750*(big?1.14:1.45)), sy=canvas.height/(284*2.10)
    ctx.setTransform(sx,0,0,sy,sx*(big?52.5:60),sy*156.2)
    const nav=logo.nextElementSibling?.getBoundingClientRect()
    zoom=big?1:clamp(((nav?.left??innerWidth)-logo.getBoundingClientRect().left-8)/w,1,1.44)
    logo.style.setProperty('--reach',(1-zoom)*w+'px')
    if(visible)wake()
  }
  function replay(){
    if(reduced.matches)return
    state.time=0
    played=true
    inTime=performance.now()
    outTime=-1e4
    wake((big?1.6:1)*2000)
  }
  function sync(){
    if(!visible||document.hidden||reduced.matches)return reset()
    resize()
    if(!played){
      // Skip the automatic entrance on deep links or a late module load.
      if(header && !opening())played=true
      else { automatic=header; replay() }
    }
  }
  function tick(now){
    raf=0
    const dt=clamp((now-last)/1000,.001,.06)
    last=now
    const ease=1-Math.exp(-dt*14)
    const s=state
    s.time+=dt
    s.age=clamp((now-inTime)/(big?1600:automatic?700:1000),0,2)
    if(automatic && (!opening() || s.age>=1.9)){
      // Paint the original mark, then leave a brief beat before the type enters.
      automatic=false
      logo.classList.add('settled')
      logo.classList.remove('threaded')
      inTime=-1e4
      setTimeout(finishOpening,90)
      return
    }
    s.release=clamp((now-outTime)/1000,0,2)
    const hot=over||focused||!!pressing
    s.hover=mix(s.hover,hot && !opening() && s.age>1.55 ? 1 : 0,ease)
    s.drag=mix(s.drag,pressing?1:0,ease)
    s.x=mix(s.x,px,ease)
    s.steer=mix(s.steer,clamp((py-140)/96,-1,1),ease)
    s.dy=mix(s.dy,pressing?clamp(py-pressing.y,-124,129):0,ease)
    s.zoom=1+(zoom-1)*s.hover
    if(!hot && s.age>=1.9 && s.release>=1.35 && s.hover<.001){
      if(!big){
        logo.classList.remove('threaded')
        return
      }
      s.drag=s.hover=s.dy=0
      s.age=s.release=2
      until=now
    }
    ctx.clearRect(-60,-157,1090,599)
    render(ctx,s)
    logo.classList.add('threaded')
    if(now<until || pressing || (!hot && s.hover>.001))raf=requestAnimationFrame(tick)
  }
  function locate(e){
    const r=logo.getBoundingClientRect()
    px=clamp(50+((e.clientX-r.left)*750/r.width-50)/state.zoom,50,690)
    py=clamp(136+((e.clientY-r.top)*284/r.height-136)/state.zoom,-60,348)
  }
  function hover(e){
    if(reduced.matches || (pressing && pressing.id!==e.pointerId))return
    if(!pressing && e.pointerType!=='mouse')return
    over=e.pointerType==='mouse'
    locate(e)
    if(pressing && Math.hypot(e.clientX-pressing.clientX,e.clientY-pressing.clientY)>6){
      block=true
      inTime=-1e4
    }
    wake()
  }
  logo.addEventListener('pointerenter',hover)
  logo.addEventListener('pointermove',hover)
  logo.addEventListener('pointerleave',()=>{over=false;wake()})
  logo.addEventListener('focus',()=>{
    if(logo.matches(':focus-visible')){focused=true;px=490;py=110;wake()}
  })
  logo.addEventListener('blur',()=>{focused=false;wake()})
  logo.addEventListener('dragstart',e=>{if(!reduced.matches)e.preventDefault()})
  logo.addEventListener('pointerdown',e=>{
    block=false
    if(reduced.matches||!e.isPrimary||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    locate(e)
    pressing={id:e.pointerId,y:py,clientX:e.clientX,clientY:e.clientY}
    logo.setPointerCapture(e.pointerId)
    logo.classList.add('plucked')
    wake()
  })
  function release(e){
    if(!pressing||pressing.id!==e.pointerId)return
    const r=logo.getBoundingClientRect()
    over=e.pointerType==='mouse'&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom
    pressing=null
    logo.classList.remove('plucked')
    if(e.type==='pointerup'){
      outTime=performance.now()
      state.origin=px
      state.flight=state.dy*.7+15
    }
    wake(1650)
  }
  for(const name of ['pointerup','lostpointercapture','pointercancel'])logo.addEventListener(name,release)
  logo.addEventListener('click',e=>{
    if(e.detail && block){block=false;e.preventDefault();return}
    if(big){replay();return}
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||reduced.matches)return
    // On the homepage a click can replay the mark without reloading the hero.
    if(location.pathname.replace(/index(?:\.html)?$/,'')===new URL(logo.href).pathname.replace(/index(?:\.html)?$/,'') && scrollY<5 && !location.hash){
      e.preventDefault()
      replay()
    }
  })
  if(big)document.querySelector('.again').addEventListener('click',replay)
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  new ResizeObserver(resize).observe(logo)
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    sync()
  },{threshold:.15}).observe(logo)
}
if(window.IntersectionObserver && window.ResizeObserver && window.Path2D)document.querySelectorAll('.logo').forEach(install)
else document.dispatchEvent(new Event('logo-ready'))
