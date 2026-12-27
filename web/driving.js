// Fallback for vehicles without an active rigid body. Distances in metres, angles in radians.
const { min, max, cos, sin, abs, tan, sign, ceil, hypot } = Math
export const bikeEngines = {
  sport: {
    mass: 275,
    kw: 118,
    nm: 114,
    idle: 1300,
    powerAt: 11500,
    redline: 13500,
    gears: [2.6, 2.03, 1.67, 1.44, 1.28, 1.17],
    final: 4.3,
    area: 0.62,
  },
  stunt: {
    mass: 262,
    kw: 74,
    nm: 88,
    idle: 1300,
    powerAt: 9200,
    redline: 10800,
    gears: [2.75, 2.05, 1.65, 1.38, 1.2, 1.08],
    final: 4.6,
    area: 0.78,
  },
}
export function balanceBike(c, dt, gas = 0, trick = 0, rider = true) {
  if (!(dt > 0) || !Number.isFinite(dt)) return
  c.lean ??= 0
  const v = c.v,
    rate = c.rate || 0,
    soft = (k) => -Math.expm1(-dt * k),
    on = rider,
    want = !on && abs(v) < 1 ? -0.16 : max(-0.98, min(0.98, Math.atan((v * rate) / 9.81) * 1.05))
  c.lean += (want - c.lean) * soft(7)
  c.lie = (c.lie || 0) + ((c.fell || 0) - (c.lie || 0)) * soft(6)
  const most = c.m.id === 'stunt' ? 0.82 : 0.5,
    up =
      trick && gas > 0 && v > 2
        ? most * min(1, 0.45 + v / 14)
        : trick && gas < 0 && v > 3
          ? -most * 0.62
          : max(-0.05, min(0.07, ((v - (c.v1 ?? v)) / max(dt, 0.001) - 5) * 0.012 * (gas > 0 ? 1 : 0)))
  c.v1 = v
  c.up2 = (c.up2 || 0) + (up - (c.up2 || 0)) * soft(abs(up) > 0.1 ? 2.6 : 6)
}

export function driveFallback(
  c,
  dt,
  gas,
  turn,
  hand,
  { nearest, bump, height, sea = -Infinity, box = [-Infinity, Infinity, -Infinity, Infinity], pose = () => {} }
) {
  if (!(dt > 0) || !Number.isFinite(dt)) return
  dt = min(0.1, dt)
  c.s ??= 0
  c.spin ??= 0
  c.lean ??= 0
  c.dive ??= 0
  const m = c.m,
    off = nearest(c.x, c.z)[0] > 3,
    vmax = off ? 15 : m.vmax,
    v0 = c.v,
    brake = gas * c.v < 0
  let a = gas > 0 ? (brake ? 17 : m.pull * (1 - c.v / vmax)) : gas < 0 ? (brake ? -17 : -5 * (1 + c.v / 9)) : 0
  c.v += a * dt
  const drag = (gas ? 0.2 : 1.6) + abs(c.v) * (off ? 0.25 : 0.03) + (hand ? 15 : 0)
  c.v -= sign(c.v) * min(abs(c.v), drag * dt)
  c.s += ((turn * 0.62) / (1 + abs(c.v) / 8) - c.s) * -Math.expm1(-dt * 7)
  let w = ((c.v * tan(c.s)) / m.base) * (hand ? 1.5 : 1)
  const lim = 10 / max(1, abs(c.v))
  w = max(-lim, min(lim, w))
  c.h += w * dt
  c.rate = w
  c.gas = gas
  const n = max(1, ceil((abs(c.v) * dt) / 0.35)),
    q = { x: 0, z: 0 }
  c.hit = 0
  for (let i = 0; i < n; i++) {
    const sx = c.x,
      sz = c.z
    c.x += (cos(c.h) * c.v * dt) / n
    c.z += (sin(c.h) * c.v * dt) / n
    for (const o of [m.mid + m.L / 2 - m.w * 0.8, m.mid - m.L / 2 + m.w * 0.8, 0]) {
      const fx = cos(c.h),
        fz = sin(c.h),
        x = c.x + fx * o,
        z = c.z + fz * o
      q.x = x
      q.z = z
      if (!bump(q, m.w - 0.03, c)) continue
      const px = q.x - x,
        pz = q.z - z,
        l = hypot(px, pz) || 1,
        front = max(0, (-(px * fx + pz * fz) / l) * sign(c.v))
      c.x += px
      c.z += pz
      if (o) c.h += max(-0.05, min(0.05, (fx * pz - fz * px) * sign(o) * 0.35))
      c.hit = max(c.hit, front * abs(c.v))
      c.v *= 1 - min(1, front * 1.1)
    }
    if (height(c.x, c.z) < sea - 0.3 && height(c.x, c.z) < height(sx, sz)) {
      c.x = sx
      c.z = sz
      c.v *= -0.25
    }
  } // cars stop in shallow water
  c.x = max(box[0], min(box[1], c.x))
  c.z = max(box[2], min(box[3], c.z))
  c.spin += (c.v * dt) / m.R
  if (c.own) {
    c.own.brake.value = brake || hand ? 2.6 : gas < 0 ? 0.5 : 0.12
    c.own.head.value = 0.9
  }
  const k = min(1, dt * 6)
  if (!m.bike) c.lean += (max(-0.07, min(0.07, -w * c.v * 0.007)) - c.lean) * k
  c.dive += (max(-0.04, min(0.04, ((c.v - v0) / dt) * 0.0035)) - c.dive) * k
  pose(c, dt)
}
