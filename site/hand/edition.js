const get = id => document.getElementById(id)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const reach = document.querySelector('.reach')
if (reach) {
  const stage = reach.parentElement
  let x = 0, y = 0, pending = 0
  function update() {
    pending = 0
    if (reduced.matches) {
      reach.style.translate = reach.style.rotate = ''
      return
    }
    const progress = Math.min(1, scrollY / stage.offsetHeight)
    reach.style.translate = `${x * 1.1}% ${y * .8 + progress * 4}%`
    reach.style.rotate = `${x * 1.5 - progress * 4}deg`
  }
  function request() { if (!pending) pending = requestAnimationFrame(update) }
  stage.parentElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return
    x = e.clientX / innerWidth - .5
    y = e.clientY / innerHeight - .5
    request()
  })
  addEventListener('scroll', request, { passive: true })
  reduced.addEventListener('change', request)
  request()
}

// A schematic. The separation and travel are exaggerated for legibility.
function illustrate(t) {
  const end = 484 - 56 * t
  const a = .44 * t, b = .72 * t
  get('slider').setAttribute('transform', 'translate(' + (-56*t) + ' 0)')
  get('joint').setAttribute('transform', 'rotate(' + a*180/Math.PI + ')')
  get('tip').setAttribute('transform', 'rotate(' + (b-a)*180/Math.PI + ')')
  const px = 742 + 122*Math.cos(a), py = 135 + 122*Math.sin(a)
  get('tendon').setAttribute('d',`M${end+42} 135 H598 L636 164 H742 L${px-26*Math.sin(a)} ${py+26*Math.cos(a)} L${px+95*Math.cos(b)-16*Math.sin(b)} ${py+95*Math.sin(b)+16*Math.cos(b)}`)
  for (const sign of [-1,1]) {
    let path = ''
    for (let i = 0; i <= 240; i++) {
      const u = i/240
      const offset = 13 * Math.cos((1-u) * (2 + 4*t)*Math.PI)
      path += (i ? 'L' : 'M') + (218+(end-218)*u).toFixed(2)+' '+(135+sign*offset).toFixed(2)
    }
    get(sign===1 ? 'front':'back').setAttribute('d',path)
  }
}

function playback(stage, button, paint) {
  let visible=false, paused=reduced.matches, time=0, last=0, raf=0
  function tick(now) {
    if (now-last>=1000/30-1) {
      if(last)time+=Math.min(100,now-last)
      last=now
      paint((1-Math.cos(time*Math.PI/3500))/2)
    }
    raf=requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(raf)
    last=0
    if (button) {
      button.classList.toggle('paused',paused)
      button.textContent=paused?'Play motion':'Pause motion'
    }
    if(visible&&!paused&&!document.hidden)raf=requestAnimationFrame(tick)
  }
  paint(0)
  if (button) {
    button.hidden=false
    button.onclick=()=>{paused=!paused;sync()}
  }
  reduced.addEventListener('change',()=>{paused=reduced.matches;sync()})
  document.addEventListener('visibilitychange',sync)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(stage)
  } else {
    visible=true
    sync()
  }
}
if(get('play'))playback(document.querySelector('.drive'),get('play'),illustrate)
if (get('handStage')) {
  const retry = get('retryViewer')
  retry.onclick = () => location.reload()
  function unavailable(error) {
    console.error(error)
    get('handStage').classList.remove('ready')
    get('inspect').hidden = true
    get('viewerStatus').textContent = /WebGL/i.test(error.message)
      ? '3D view requires WebGL 2.' : 'Couldn’t load the 3D hand.'
    retry.hidden = false
  }
  import('./assembly.js?v=4').then(({init}) => init()).catch(unavailable)
}

// Let the impression spread once, when it reaches the reader.
const print = document.querySelector('.impression')
if (print && !reduced.matches && 'IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return
    observer.disconnect()
    const image = print.querySelector('img')
    if (image.complete) print.classList.add('ink')
    else image.addEventListener('load', () => print.classList.add('ink'), {once:true})
  }, {threshold: .15})
  reveal.observe(print)
}
