import glyphs from './contours.js'
import { Wave } from './wave.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (v, lo=0, hi=1) => Math.max(lo,Math.min(hi,v))
const mix = (a,b,t) => a+(b-a)*t
const bell = x => Math.exp(-x*x)
const SIZE = 81

// Measure the browser's shaping, including pair spacing and line breaks.
// A zero-width baseline probe never becomes part of the readable text.
function trace(title) {
  const root = title.getBoundingClientRect()
  const range = document.createRange()
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push(walker.currentNode)
  const rings = [], bounds = []
  for (const text of nodes) {
    const style = getComputedStyle(text.parentElement)
    const face = glyphs[text.parentElement.matches('em') ? 'Instrument' : 'DM']
    const scale = parseFloat(style.fontSize)/1000
    const marker = document.createElement('i')
    marker.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline'
    text.after(marker)
    range.selectNodeContents(text)
    const last = [...range.getClientRects()].at(-1)
    const baseline = marker.getBoundingClientRect().top-last.top
    marker.remove()
    for (let i=0;i<text.length;i++) {
      const char = text.data[i]
      if (char===' ') continue
      if (!face[char]) return null
      range.setStart(text,i)
      range.setEnd(text,i+1)
      const rect = range.getBoundingClientRect()
      const x = rect.left-root.left, y = rect.top-root.top+baseline
      bounds.push({x,y,w:rect.width,h:scale*740})
      for (const contour of face[char]) {
        const pos = new Float32Array(contour.length)
        for (let j=0;j<contour.length;j+=2) {
          pos[j]=x+contour[j]*scale
          pos[j+1]=y-contour[j+1]*scale
        }
        rings.push({pos,front:pos.slice(),back:pos.slice()})
      }
    }
  }
  return {rings,bounds,width:Math.max(...bounds.map(b=>b.x+b.w)),height:root.height}
}

function install(title) {
  const hero = title.matches('h1')
  const small = title.matches('h3')
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const wave = new Wave(SIZE)
  let layout, em, pad, ink, light, frame=0, last=0, visible=false, ready=false
  let target=null, anchor=null, focus=null, demo=0, pressed=0, power=0, started=0
  let timer, played=false, pulse=null, idleAt=0
  const draw = () => {
    if (!frame && visible && ready && !reduced.matches) frame=requestAnimationFrame(tick)
  }
  function clear() {
    cancelAnimationFrame(frame)
    frame=last=demo=pressed=power=0
    target=anchor=focus=pulse=null
    wave.position.fill(0)
    wave.velocity.fill(0)
    title.classList.remove('is-drawing','pulling')
    canvas.remove()
  }
  function measure() {
    clear()
    layout=null
    if (!visible || reduced.matches) return
    em=parseFloat(getComputedStyle(title).fontSize)
    pad=Math.ceil(em*.87)
    ink=getComputedStyle(title).color
    light=!!title.closest('.dark')
    layout=trace(title)
    if (!layout) return
    const w=Math.ceil(layout.width+2*pad), h=Math.ceil(layout.height+2*pad)
    const ratio=window.devicePixelRatio||1
    canvas.width=Math.ceil(w*ratio)
    canvas.height=Math.ceil(h*ratio)
    canvas.style.cssText='width:'+w+'px;height:'+h+'px;left:-'+pad+'px;top:-'+pad+'px'
    ctx.setTransform(ratio,0,0,ratio,pad*ratio,pad*ratio)
    ctx.lineJoin='round'
    if (!played && !small) {
      played=true
      demo=performance.now()
      draw()
    }
  }

  // Each contour has a solid face and a hollow back. Interpolate between
  // them to expose a stack of fine tendon-coloured cross sections under load.
  function paint(time) {
    const {rings,width,height}=layout
    ctx.clearRect(-pad,-pad,width+2*pad+1,height+2*pad+1)
    const x=focus.x, y=focus.y, radius=em*(.87+.35*pressed)
    const fx=anchor ? clamp((target.x-anchor.x)/em,-.85,.85) : 0
    const fy=anchor ? clamp((target.y-anchor.y)/em,-.68,.68) : 0
    focus.fx=mix(focus.fx,fx,focus.ease)
    focus.fy=mix(focus.fy,fy,focus.ease)
    const travel=pulse ? clamp((time-pulse.start)/1150) : 0
    const reach=pulse ? pulse.distance*travel*1.38 : 0
    const intensity=pulse ? Math.sin(Math.PI*travel)**.68 : 0
    if(travel===1) pulse=null
    const depth=power*(demo?.13:.19)+pressed*.21
    const twist=pressed*.14*Math.sin((time-started)*.005)
    for (const {pos,front,back} of rings) {
      for (let j=0;j<pos.length;j+=2) {
        const u=pos[j],v=pos[j+1],dx=(u-x)/radius,dy=(v-y)/radius
        const d2=dx*dx+dy*dy
        const field=Math.exp(-1.4*d2-.7*dy*dy)
        const step=clamp(u/width)*(SIZE-1), ix=Math.min(SIZE-2,step|0)
        const spring=mix(wave.position[ix],wave.position[ix+1],step-ix)
        const lift=spring*em*.22*Math.exp(-dy*dy*.63)
        const scale=em*field
        const lens=power*.35+pressed*.24
        const pullX=scale*(focus.fx*.56+dx*lens-dy*twist)
        const pullY=scale*(focus.fy*.63+dy*lens+dx*twist)
        // A release travels across the actual outline. The front and back
        // sweep out of phase so the strands unspool and wind back together.
        let flareX=0, flareY=0
        if (pulse) {
          const r=Math.hypot(u-pulse.x,v-pulse.y)
          const offset=(r-reach)/em
          const amp=intensity*em*bell(offset/1.03)
          const theta=offset*1.95+.55*(v-pulse.y)/em
          flareX=amp*.17*Math.sin(theta)
          flareY=amp*.32*Math.cos(theta)
        }
        front[j]=u+pullX+flareX-scale*depth*.28
        front[j+1]=v+pullY-lift-flareY-scale*depth*.19
        back[j]=u-.53*flareX+scale*depth*(.6+dy*.58)+pullX*.25
        back[j+1]=v+.49*flareY+scale*depth*(.60-dx*.78)+pullY*.15+lift*.16
      }
    }
    function path(t) {
      ctx.beginPath()
      for(const {front:f,back:b} of rings) {
        ctx.moveTo(mix(f[0],b[0],t),mix(f[1],b[1],t))
        for(let j=2;j<f.length;j+=2) ctx.lineTo(mix(f[j],b[j],t),mix(f[j+1],b[j+1],t))
        ctx.closePath()
      }
    }
    const orange=light?'#ff7040':'#ec4814'
    const lines=small?4:9
    const center=pulse || focus
    const outer=pulse ? reach+1.9*em : radius*1.7
    const layers=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,outer)
    if(pulse && reach>1.9*em) layers.addColorStop((reach-1.9*em)/outer,orange+'00')
    layers.addColorStop(pulse ? reach/outer : .42,orange)
    layers.addColorStop(1,orange+'00')
    ctx.strokeStyle=layers
    ctx.lineWidth=Math.max(.46,em*.0068)
    for(let i=lines;i>0;i--){
      path(i/lines)
      ctx.globalAlpha=clamp((power+pressed+intensity*1.35)*(.91-i/lines*.54))
      ctx.stroke()
    }
    ctx.globalAlpha=1
    path(0)
    ctx.fillStyle=ink
    ctx.fill()
    // The pressure point warms as the user pulls the ink away.
    const glow=ctx.createRadialGradient(x,y,0,x,y,radius*.95)
    glow.addColorStop(0,orange)
    glow.addColorStop(.52,light?'#ff7040b0':'#ec4814a0')
    glow.addColorStop(1,light?'#ff704000':'#ec481400')
    ctx.globalAlpha=clamp(power*.27+pressed*.92)
    ctx.fillStyle=glow
    ctx.fill()
    ctx.globalAlpha=1
  }
  function tick(now) {
    frame=0
    if (!layout || reduced.matches || !visible) return clear()
    const dt=clamp((now-last)/1000,.001,.045)
    last=now
    const ease=1-Math.exp(-dt*15)
    let aim=anchor||target, weight=aim?1:0
    if (demo) {
      const t=clamp((now-demo)/(hero?1360:1000))
      const letters=layout.bounds
      const p=t*(letters.length-1),i=Math.floor(p)
      const a=letters[i],b=letters[Math.min(i+1,letters.length-1)]
      const u=p-i
      aim={x:mix(a.x+a.w/2,b.x+b.w/2,u),y:mix(a.y-a.h*.38,b.y-b.h*.38,u)}
      weight=Math.sin(t*Math.PI)*(hero?.84:.55)
      if(t===1) demo=0
    }
    if (!focus && aim) focus={...aim,fx:0,fy:0}
    if (!focus) return clear()
    focus.ease=ease
    if(aim){
      focus.x=mix(focus.x,aim.x,ease)
      focus.y=mix(focus.y,aim.y,ease)
    }
    power=mix(power,weight,ease)
    pressed=mix(pressed,anchor?1:0,ease)
    wave.step(dt,focus.x/layout.width,weight*(.56+pressed*.45))
    if(!pulse && !aim && power<.005 && pressed<.005 && !wave.position.some(v=>Math.abs(v)>.009)) return clear()
    paint(now)
    if(!canvas.isConnected) {
      title.append(canvas)
      title.classList.add('is-drawing')
    }
    // A stationary pointer can hold the finished shape with zero redraws.
    if(demo || pulse || anchor || !target || now<idleAt) draw()
  }
  function point(e) {
    const box=title.getBoundingClientRect()
    return {x:e.clientX-box.left,y:e.clientY-box.top}
  }
  function aim(e) {
    if (!ready || !layout || reduced.matches) return false
    const p=point(e)
    if (!anchor && !layout.bounds.some(b=>p.x>b.x-em*.1 && p.x<b.x+b.w+em*.1 && p.y>b.y-b.h-em*.1 && p.y<b.y+em*.13)) {
      if(!demo) { target=null;draw() }
      return false
    }
    demo=0
    if (e.type==="pointermove" && pulse && !anchor && Math.hypot(p.x-pulse.x,p.y-pulse.y)<em*.1) return true
    target=p
    pulse=null
    idleAt=performance.now()+1300
    draw()
    return true
  }
  title.addEventListener('pointermove',e=>{
    if (anchor ? anchor.id===e.pointerId : e.pointerType==='mouse') aim(e)
  })
  title.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0 || !aim(e)) return
    anchor={...target,id:e.pointerId}
    focus={...target,fx:0,fy:0}
    started=performance.now()
    wave.excite(target.x/layout.width,1)
    title.classList.add('pulling')
    title.setPointerCapture(e.pointerId)
  })
  title.addEventListener('pointerleave',()=>{if(!anchor && !demo){target=null;draw()}})
  function release(e) {
    if (anchor?.id!==e.pointerId) return
    wave.excite(anchor.x/layout.width,-1)
    if(e.type==='pointerup') {
      const {x,y}=anchor
      const distance=Math.hypot(Math.max(x,layout.width-x),Math.max(y,layout.height-y))
      pulse={x,y,distance,start:performance.now()}
    }
    anchor=target=null
    title.classList.remove('pulling')
    draw()
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture']) title.addEventListener(event,release)
  function schedule() {
    clearTimeout(timer)
    if (!visible || reduced.matches) return clear()
    // Wait for the existing phrase entrance before measuring its final layout.
    timer=setTimeout(()=>{
      ready=true
      measure()
    },ready?60:hero?1190:1070)
  }
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    schedule()
  })
  title.classList.add('elastic')
  observer.observe(title)
  new ResizeObserver(schedule).observe(title)
  reduced.addEventListener('change',schedule)
  window.addEventListener('resize',schedule)
}
if ('IntersectionObserver' in window && 'ResizeObserver' in window) {
  Promise.all([document.fonts.ready,window.chynexOpening]).then(()=>document.querySelectorAll('h1,h2,h3').forEach(install))
}
