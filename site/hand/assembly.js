import {createHandScene} from '../preview/material-study/model.js'
export async function init(playback) {
  const host=document.querySelector('#handStage')
  const inspect=document.querySelector('#inspect')
  const model=await createHandScene(host,{includeGhost:false,maxPixelRatio:2,closeUpStringRadius:1.15})
  let selected=false,progress=0,zoom=0,transition=0
  let orbit=null,drag=null,queued=0
  function paint(t){
    progress=t
    // Coalesce playback, zoom and pointer updates into one draw per frame.
    if (!queued) queued=requestAnimationFrame(render)
  }
  function render(){
    queued=0
    const t=progress
    const [x,y,z]=[-28,76,19].map((value,i)=>value+(model.actuatorTarget[i]-value)*zoom)
    model.frame({x,y,z,distance:790-410*zoom,theta:orbit ? orbit.theta : -.62+.75*t,phi:orbit ? orbit.phi : .1,roll:0,
      curl:.6*t,hardware:1,ghost:0,explode:0,spotlight:zoom,isolated:true})
  }
  function orient(dx,dy){
    if(!orbit)orbit={theta:-.62+.75*progress,phi:.1}
    orbit.theta+=dx
    orbit.phi=Math.max(-1.35,Math.min(1.35,orbit.phi+dy))
    paint(progress)
  }
  host.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return
    host.classList.add('pointer-input')
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,started:false}
    host.setPointerCapture(e.pointerId)
    if(e.pointerType==='mouse')host.focus({preventScroll:true})
  })
  host.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.started && e.pointerType==='touch' && Math.abs(dx)<5)return
    drag.started=true
    drag.x=e.clientX;drag.y=e.clientY
    if(dx || dy)orient(dx*.008,e.pointerType==='touch'?0:dy*.008)
  })
  function endDrag(e){if(drag?.id===e.pointerId)drag=null}
  host.addEventListener('pointerup',endDrag)
  host.addEventListener('pointercancel',endDrag)
  host.addEventListener('lostpointercapture',endDrag)
  host.addEventListener('blur',()=>host.classList.remove('pointer-input'))
  host.addEventListener('keydown',e=>{
    host.classList.remove('pointer-input')
    const directions={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}
    if(e.key==='Home'){e.preventDefault();orbit={theta:-.62,phi:.1};paint(progress)}
    else if(directions[e.key]){e.preventDefault();orient(...directions[e.key])}
  })
  host.tabIndex=0
  host.setAttribute('role','region')
  host.setAttribute('aria-label','Interactive 3D hand. Drag to rotate, or use arrow keys. Press Home to reset the view.')
  playback(host,null,paint)
  cancelAnimationFrame(queued)
  render()
  host.classList.add('ready')
  inspect.hidden=false
  inspect.onclick=()=>{
    selected=!selected
    inspect.textContent=selected?'Show full hand':'Isolate index tendon'
    cancelAnimationFrame(transition)
    const begin=performance.now(),from=zoom,to=Number(selected)
    function move(now){
      const u=Math.max(0,Math.min(1,(now-begin)/850))
      zoom=from+(to-from)*u*u*(3-2*u)
      paint(progress)
      if(u<1)transition=requestAnimationFrame(move)
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){zoom=to;paint(progress)}
    else transition=requestAnimationFrame(move)
  }
  new ResizeObserver(()=>{model.resize();paint(progress)}).observe(host)
}
