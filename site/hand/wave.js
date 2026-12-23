// A damped, coupled spring line. Coordinates and displacement are normalized.
export class Wave {
  constructor(count) {
    if (!Number.isInteger(count) || count < 2) throw new RangeError('count must be an integer >= 2')
    this.count = count
    this.position = new Float32Array(count)
    this.velocity = new Float64Array(count)
    this.acceleration = new Float64Array(count)
    this.profile = new Float64Array(count)
    this.lastX = 0.5
  }

  excite(x, strength = 1) {
    if (!Number.isFinite(x) || !Number.isFinite(strength)) return
    x = Math.max(0, Math.min(1, x))
    strength = Math.max(-1, Math.min(1, strength))
    const n = this.count
    for (let i = 0; i < n; i++) {
      const d = (i / (n - 1) - x) / 0.065
      this.velocity[i] += 7 * strength * Math.exp(-0.5 * d * d)
    }
  }

  step(dt, x = this.lastX, force = 0) {
    if (!Number.isFinite(dt) || dt <= 0) return this.position
    const n = this.count, p = this.position, v = this.velocity
    const a = this.acceleration, profile = this.profile
    x = Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : this.lastX
    force = Number.isFinite(force) ? Math.max(-1, Math.min(1, force)) : 0
    const oldX = this.lastX
    this.lastX = x
    // Bound background-tab catch-up. Substeps satisfy the wave CFL condition.
    dt = Math.min(dt, 0.05)
    const speed = 0.72
    const coupling = (speed * (n - 1)) ** 2
    const steps = Math.ceil(dt / Math.min(1 / 240, 0.65 / (speed * (n - 1))))
    const h = dt / steps
    const damping = Math.exp(-8.5 * h)
    for (let s = 0; s < steps; s++) {
      const center = oldX + (x - oldX) * (s + 1) / steps
      for (let i = 0; i < n; i++) {
        const d = (i / (n - 1) - center) / 0.105
        profile[i] = force * Math.exp(-0.5 * d * d)
      }
      for (let i = 0; i < n; i++) {
        // Reflecting ends with a short absorbing region.
        const left = p[i > 0 ? i - 1 : i + 1]
        const right = p[i < n - 1 ? i + 1 : i - 1]
        const edge = Math.max(0, 1 - Math.min(i, n - 1 - i) / ((n - 1) * 0.075))
        a[i] = coupling * (left + right - 2 * p[i]) + 175 * (profile[i] - p[i]) - 13 * edge * edge * v[i]
      }
      for (let i = 0; i < n; i++) {
        v[i] = (v[i] + a[i] * h) * damping
        p[i] += v[i] * h
      }
    }
    return p
  }
}
