// Two folded tendon ribbons in the original 750 × 284 wordmark coordinates.
// The caller owns the transform, clearing and animation clock.
export function drawCross(ctx, phase, steer = 0) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
  const p = clamp(Number.isFinite(phase) ? phase : 0, 0, 1)
  const s = clamp(Number.isFinite(steer) ? steer : 0, -1, 1)
  const mix = (a, b, t) => a + (b - a) * t
  const rgb = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(mix(v, b[i], t))).join(',') + ')'
  const black = [0, 0, 0]
  const ink = [32, 29, 27]
  const red = [231, 65, 28]
  const hot = [255, 119, 67]
  const deep = [133, 34, 17]
  const silver = [91, 80, 73]
  const samples = 80

  // Rotate the width of each strip about its own diagonal spine. Perspective
  // changes gently along the strip, preserving the cut ends at either side.
  function section(t, direction) {
    const wave = Math.sin(Math.PI * t)
    const start = direction === 1 ? 576 : 671.5
    const end = direction === 1 ? 673 : 575
    const dx = end - start
    const dy = 140
    const length = Math.hypot(dx, dy)
    const ax = dx / length, ay = dy / length
    const bend = direction * p * wave * (7 * Math.sin(2 * Math.PI * t) + 3 * s)
    const cx = mix(start, end, t) + bend
    const cy = 68 + dy * t + p * s * 3 * wave
    const twist = direction * p * wave * ((1.03 + 3.2 * (1 - p)) * Math.cos(2 * Math.PI * t) + .48 * s)
    const c = Math.cos(twist), sn = Math.sin(twist)
    const width = direction === 1 ? mix(18, 19, t) : mix(18.5, 19, t)
    const vx = width * (c + ax * ax * (1 - c))
    const vy = width * ax * ay * (1 - c)
    const vz = -width * ay * sn
    const z = direction * p * wave * (12 + 3 * s * Math.cos(Math.PI * t))
    function project(side) {
      const depth = z + side * vz
      const scale = 1 / (1 - depth / 700)
      return [624 + (cx + side * vx - 624) * scale,
              138 + (cy + side * vy - 138) * scale]
    }
    return [project(-1), project(1)]
  }

  // A single closed path per strip avoids seams at high magnification.
  function surface(direction) {
    const left = [], right = []
    for (let i = 0; i <= samples; i++) {
      const [a, b] = section(i / samples, direction)
      left.push(a); right.push(b)
    }
    const path = new Path2D()
    path.moveTo(left[0][0], left[0][1])
    function edge(points) {
      for (let i = 1; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1]
        path.quadraticCurveTo(a[0], a[1], (a[0]+b[0])/2, (a[1]+b[1])/2)
      }
      const end = points[points.length - 1]
      path.lineTo(end[0], end[1])
    }
    edge(left)
    const last = right[right.length - 1]
    path.lineTo(last[0], last[1])
    edge(right.reverse())
    path.closePath()
    return path
  }

  ctx.save()
  if (p === 0) {
    ctx.fillStyle = '#000'
    ctx.fill(surface(-1)); ctx.fill(surface(1))
    ctx.restore()
    return
  }

  // The vermilion strip passes over the ink strip at the crossing.
  for (const direction of [-1, 1]) {
    const shape = surface(direction)
    const warm = direction === 1
    const start = direction === 1 ? 576 : 671.5
    const end = direction === 1 ? 673 : 575
    const body = ctx.createLinearGradient(start, 68, end, 208)
    if (warm) {
      body.addColorStop(0, rgb(black, red, p * .84))
      body.addColorStop(.23, rgb(black, hot, p * .92))
      body.addColorStop(.48, rgb(black, red, p))
      body.addColorStop(.68, rgb(black, deep, p))
      body.addColorStop(1, rgb(black, red, p * .88))
    } else {
      body.addColorStop(0, rgb(black, ink, p))
      body.addColorStop(.28, rgb(black, silver, p * .82))
      body.addColorStop(.51, rgb(black, ink, p))
      body.addColorStop(.75, rgb(black, silver, p * .7))
      body.addColorStop(1, rgb(black, ink, p))
    }
    ctx.fillStyle = body
    ctx.fill(shape)
    ctx.save()
    ctx.clip(shape)
    // A broad reflection across the width rolls the surface into the fold.
    const mid = section(.5, direction)
    const sheen = ctx.createLinearGradient(mid[0][0], mid[0][1], mid[1][0], mid[1][1])
    sheen.addColorStop(0, 'rgba(0,0,0,' + (.28 * p) + ')')
    sheen.addColorStop(.18, 'rgba(255,217,183,0)')
    sheen.addColorStop(.38, 'rgba(255,217,183,' + (.19 * p) + ')')
    sheen.addColorStop(.68, 'rgba(255,217,183,0)')
    sheen.addColorStop(1, 'rgba(0,0,0,' + (.24 * p) + ')')
    ctx.fillStyle = sheen
    ctx.fill(shape)
    ctx.restore()
  }
  ctx.restore()
}
