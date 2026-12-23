import {letters, rails} from './mark-paths.js'
import {drawCross} from './cross.js'

// The writing spines follow the ink in the original ChyneX mark. Each
// filament has an arc-length coordinate shared by the rail and the letter.
const skeletons = [
  ['M164 148 C148 196 66 188 66 128 C66 64 149 63 164 106'],
  ['M201.5 183 L201.5 65','M201.5 142 C201.5 95 265 91 265 136 L265 183'],
  ['M292 101 L330 181','M363 101 L324 197 Q321 210 306 209 L294 209'],
  ['M394 183 L394 101','M394 142 C394 94 458 93 458 135 L458 183'],
  ['M494 141 H564 C563 92 493 94 493 142 C494 187 548 188 561 161']
]
const widths = [[50,182],[182,277],[277,349],[349,474],[474,578]]
const shapes = letters.map(d=>new Path2D(d))
const bases = rails.map(d=>new Path2D(d))
export const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x))
const mix = (a,b,k) => a+(b-a)*k
const smooth = x => (x=clamp(x),x*x*(3-2*x))
const bell = x => Math.exp(-x*x)
const pi=Math.PI

function sample(d){
  const segment=document.createElementNS('http://www.w3.org/2000/svg','path')
  segment.setAttribute('d',d)
  const length=segment.getTotalLength()
  const count=Math.ceil(length/2.6)
  const pts=[]
  for(let j=0;j<=count;j++){
    const t=j/count
    const a=segment.getPointAtLength(Math.max(0,t*length-1.8))
    const b=segment.getPointAtLength(Math.min(length,t*length+1.8))
    const pt=segment.getPointAtLength(length*t)
    const theta=Math.atan2(b.y-a.y,b.x-a.x)
    pts.push({x:pt.x,y:pt.y,t,nx:-Math.sin(theta),ny:Math.cos(theta)})
  }
  return pts
}
const strokes=skeletons.map(parts=>parts.map(sample))

export function render(ctx,state) {
  const {big,drag,x,dy,hover,steer,age,release,origin,flight,zoom,time}=state
  const intro=age<1.9
  const ripple=release<1.35
  const stress=clamp(hover*.89+drag*.35)
  // As a pulse moves toward the X, the underline separates into two
  // bundles. The grabbing point is local to the logo, even beyond its box.
  const pull=drag*dy
  const activity=intro ? 1-smooth((age-1.15)/.63) : 0
  const recoil=ripple ? Math.sin(release*18)*Math.exp(-release*3.5) : 0
  const twist=clamp(activity+stress+Math.abs(recoil))
  const beat=u=>ripple ? bell((Math.abs(origin-u)-release*630)/112)*Math.exp(-release*1.6) : 0
  const proximity=u=>bell((x-u)/129)
  const flex=u=> {
    const w=Math.sin(pi*clamp((u-50)/530))
    return w*(pull*bell((u-x)/225)+recoil*flight*1.2+hover*(7+6*steer)*proximity(u))
  }
  ctx.save()
  ctx.translate(50,136)
  ctx.scale(zoom,zoom)
  ctx.translate(-50,-136)
  ctx.lineCap='round'
  ctx.lineJoin='round'
  const amber='#f04b18', ink='#090907'
  // The X opens in the centre. Both ends of the thread move apart, so
  // every strand stays attached while the spindle takes its final place.
  const travel=intro?smooth((age-.16)/.67):1
  const arrive=intro ? 1-smooth(age/.6) : 0
  const crossX=375+249*travel
  const railStart=mix(375,50,travel)
  const railEnd=crossX-40*travel
  const gap=smooth((age-1.17)/.34)*(1-drag)
  if(twist<.001){
    ctx.fillStyle='#000'
    for(const path of bases)ctx.fill(path)
  } else {
    const n=big?10:3
    for(let j=0;j<n;j++){
      const a=j/(n-1)*2-1
      ctx.beginPath()
      for(let u=0;u<=204;u++){
        const v=mix(railStart,railEnd,u/204)
        const fall=Math.sin(u*pi/204)
        const bend=twist*(15+12*drag+15*activity)*fall
        const angle=(v-50)*.027-steer*1.6-time*2.2+3.3*age
        const lobe=a*Math.cos(angle)+Math.sin(angle)*Math.sin(a*pi)*.38
        const y=mix(138,201,travel)+flex(v)+a*6*(1-twist)+lobe*bend+11*beat(v)*a
        if(u===0 || (v>313-gap*36 && v<313+gap*36))ctx.moveTo(v,y)
        else ctx.lineTo(v,y)
      }
      ctx.strokeStyle=j%3===0 || j===n-1 ? amber:ink
      ctx.lineWidth=mix(15/n+.9,big?1.4:5.3,twist)
      ctx.stroke()
    }
  }
  for(let i=0;i<5;i++){
    const [left,right]=widths[i]
    const mid=(left+right)/2
    const local=proximity(mid)
    const impact=beat(mid)
    const t=intro?clamp((age-.59-Math.abs(i-2)*.106-i*.035)/.61):1
    if(t===0)continue
    const progress=smooth(t)
    const spread=clamp(hover*(.14+.83*local)+drag*.54+impact*1.24)
    const flatten=smooth((Math.abs(pull)-40)/92)*(.36+.63*local)
    const length=progress*(1-flatten)
    const lift=-(1-flatten)*(19*spread+drag*local*15+impact*26+Math.sin(progress*pi)*25)
    const shiftX=-steer*spread*6
    const shiftY=lift+pull*.56*local
    const open=clamp(Math.sin(progress*pi)*1.4+spread+flatten)
    const solid=smooth((length-.72)/.28)*(1-smooth((open-.15)/.8)*.99)
    if(solid<.999){
      const rows=big?9:3
      const paths=strokes[i]
      for(let k=0;k<paths.length;k++){
        const stroke=paths[k]
        for(let j=0;j<rows;j++){
          const a=j/(rows-1)*2-1
          const route=clamp(length+.17*a*Math.sin(length*pi))
          ctx.beginPath()
          for(const q of stroke){
            const u=mix(left,right,(k+q.t)/paths.length)
            const phi=pi*(q.t*2.8-a*.23)+i+steer*1.3+length*4+time*1.75
            const braid=a*(big? 8+open*(4+6.8*Math.cos(phi)) : 7+open*(3+2.35*Math.cos(phi)))
            const xf=q.x+shiftX+braid*q.nx
            const yf=q.y+shiftY+braid*q.ny
            const vx=mix(u,xf,route)
            const vy=mix(201+flex(u)+a*7,yf,route)-Math.sin(route*pi)*a*33
            if(q.t===0)ctx.moveTo(vx,vy)
            else ctx.lineTo(vx,vy)
          }
          ctx.globalAlpha=(1-solid)*smooth(t*6)
          ctx.lineWidth=big?1.37:5.9
          ctx.strokeStyle=big ? (j%3===0 || j===rows-1 ? ink:amber) : (j===1 ? ink:amber)
          ctx.stroke()
        }
      }
    }
    if(solid>.001){
      ctx.save()
      ctx.translate(shiftX,shiftY)
      ctx.globalAlpha=solid
      ctx.fillStyle='#000'
      ctx.fill(shapes[i],'evenodd')
      ctx.restore()
    }
    ctx.globalAlpha=1
  }
  const phase=clamp(activity+stress+.43*drag+beat(614))
  ctx.translate(crossX,138)
  ctx.rotate(-arrive*pi*.51+steer*phase*.1)
  const size=1+.46*arrive+.06*phase
  ctx.scale(size,size)
  ctx.translate(-624,-138)
  drawCross(ctx,phase,steer)
  ctx.restore()
}
