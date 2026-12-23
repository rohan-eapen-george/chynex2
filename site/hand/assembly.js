import {createHandScene} from '../preview/material-study/model.js?v=display-2'
export async function init() {
  const host=document.querySelector('#handStage')
  const inspect=document.querySelector('#inspect')
  const model=await createHandScene(host,{displayMesh:true,includeGhost:false,maxPixelRatio:2,closeUpStringRadius:1.15})
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let selected=false, progress=0, zoom=0, transition=null
  let orbit=null, queued=0, visible=false, last=null, elapsed=0

  // Use one display clock for articulation, camera transitions and input.
  function requestDraw(){
    if (!queued && visible && !document.hidden) queued=requestAnimationFrame(render)
  }
  function render(now){
    queued=0
    if (!reduced.matches) {
      if (last !== null) elapsed += Math.min(100, now-last)
      progress = (1-Math.cos(elapsed*Math.PI/3500))/2
      last=now
    }
    if (transition) {
      const {start,from,to}=transition
      const u=reduced.matches ? 1 : Math.max(0,Math.min(1,(now-start)/850))
      zoom=from+(to-from)*u*u*(3-2*u)
      if (u===1) transition=null
    }
    const t=progress
    const [x,y,z]=[-28,76,19].map((value,i)=>value+(model.actuatorTarget[i]-value)*zoom)
    model.frame({x,y,z,distance:790-410*zoom,theta:orbit ? orbit.theta : -.62+.75*t,phi:orbit ? orbit.phi : .1,roll:0,
      curl:.6*t,hardware:1,ghost:0,explode:0,spotlight:zoom,isolated:true})
    if (!reduced.matches) requestDraw()
  }
  const camera = model.camera
  const pointers = new Map()
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
  let panX = 0, panY = 0
  function holdAngle() {
    if (!orbit) orbit = {theta: -.62 + .75 * progress, phi: .1}
  }
  function rotate(dx, dy) {
    holdAngle()
    orbit.theta += dx * .008
    orbit.phi = clamp(orbit.phi + dy * .008, -1.35, 1.35)
    requestDraw()
  }

  // Move the projection in screen space so dragging follows the pointer
  // even when the hand is rotated. Keep zoom anchored under the cursor.
  function reframe(factor, dx = 0, dy = 0, anchor = null) {
    holdAngle()
    const rect = host.getBoundingClientRect()
    const next = clamp(camera.zoom * factor, .65, 4)
    const scale = next / camera.zoom
    const ax = anchor ? (anchor.x - rect.left) / rect.width - .5 : 0
    const ay = anchor ? (anchor.y - rect.top) / rect.height - .5 : 0
    const limit = .42 * next
    panX = clamp(ax + (panX - ax) * scale + dx / rect.width, -limit, limit)
    panY = clamp(ay + (panY - ay) * scale + dy / rect.height, -limit, limit)
    camera.zoom = next
    camera.setViewOffset(rect.width, rect.height, -panX * rect.width, -panY * rect.height, rect.width, rect.height)
    requestDraw()
  }
  function center() {
    camera.zoom = 1
    panX = panY = 0
    camera.clearViewOffset()
    requestDraw()
  }
  function reset() {
    orbit = null
    center()
  }

  const midpoint = (a, b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2})
  const separation = (a, b) => Math.max(1, Math.hypot(a.x-b.x, a.y-b.y))
  host.addEventListener('pointerdown', e => {
    if (pointers.size >= 2 || e.button > 2) return
    e.preventDefault()
    host.classList.add('pointer-input')
    host.setPointerCapture(e.pointerId)
    if (e.pointerType === 'mouse') host.focus({preventScroll:true})
    pointers.set(e.pointerId, {x:e.clientX, y:e.clientY, pan:e.button !== 0 || e.shiftKey})
  })
  host.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const next = {x:e.clientX, y:e.clientY, pan:prev.pan}
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(point => point !== prev)
      const before = midpoint(prev, other), after = midpoint(next, other)
      reframe(separation(next, other) / separation(prev, other), after.x-before.x, after.y-before.y, before)
    } else if (prev.pan || e.shiftKey) {
      reframe(1, next.x-prev.x, next.y-prev.y)
    } else {
      rotate(next.x-prev.x, next.y-prev.y)
    }
    pointers.set(e.pointerId, next)
  })
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    host.addEventListener(event, e => pointers.delete(e.pointerId))
  }
  host.addEventListener('contextmenu', e => e.preventDefault())
  host.addEventListener('dblclick', reset)
  host.addEventListener('wheel', e => {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? host.clientHeight : 1
    const delta = e.deltaY * unit
    if (!delta || (!e.ctrlKey && ((delta < 0 && camera.zoom >= 4) || (delta > 0 && camera.zoom <= .65)))) return
    e.preventDefault()
    reframe(Math.exp(-clamp(delta * (e.ctrlKey ? .012 : .002), -.45, .45)), 0, 0, {x:e.clientX,y:e.clientY})
  }, {passive:false})
  host.addEventListener('blur', () => host.classList.remove('pointer-input'))
  host.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const arrows = {ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}
    const step = arrows[e.key]
    if (step && e.shiftKey) reframe(1, ...step)
    else if (step) rotate(...step)
    else if (e.key === '+' || e.key === '=') reframe(1.2)
    else if (e.key === '-') reframe(1/1.2)
    else if (e.key === 'Home' || e.key === '0') reset()
    else return
    host.classList.remove('pointer-input')
    e.preventDefault()
  })
  host.tabIndex = 0
  host.setAttribute('role','region')
  host.setAttribute('aria-label','Interactive 3D hand. Arrow keys rotate, Shift and arrows pan, plus and minus zoom. Home or double-click to recenter.')
  function sync(){
    cancelAnimationFrame(queued)
    queued=0
    last=null
    requestDraw()
  }
  render(performance.now())
  host.classList.add('ready')
  inspect.hidden=false
  inspect.onclick=()=>{
    center()
    selected=!selected
    inspect.textContent=selected?'Show full hand':'Isolate index tendon'
    transition={start:performance.now(),from:zoom,to:Number(selected)}
  }
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    sync()
  }).observe(host)
  new ResizeObserver(()=>{model.resize();requestDraw()}).observe(host)
}
