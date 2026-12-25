// Crumple zones as real forces.
import { V, add, sub, mul, dot, cross, len, clamp, turn } from './vec.js'

function zone(name, axis, side, face, depth, width, base, rate, spots) {
  const sum = spots.reduce((n, s) => n + s[2], 0)
  const columns = spots.map(([across, up, share]) => ({ at: add(add(mul(axis, face), mul(side, across * width)), V(0, up, 0)), across: across * width, up, share: share / sum, peak: 0, bent: 0, force: 0 }))
  return { name, axis, side, face, depth, base, rate, columns }
}
export function newCrush(k) {
  const x = V(1), y = V(0, 1), z = V(0, 0, 1)
  const face = [-0.42, -0.21, 0, 0.21, 0.42].flatMap(a => [[a, k.low, 0.75], [a, k.high, 0.25]])
  const flank = [-0.4, -0.13, 0.13, 0.4].flatMap(a => [[a, k.low, 0.6], [a, k.high, 0.4]])
  const half = k.width / 2 - k.side.depth, front = k.nose - k.front.depth, rear = k.tail - k.rear.depth
  const zones = [
    zone('front', mul(z, -1), x, front, k.front.depth, k.width, k.front.base, k.front.rate, face),
    zone('rear', z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face),
    zone('right', x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),
    zone('left', mul(x, -1), z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank)
  ]
  const mid = mul(z, (rear - front) / 2)
  for (const q of zones.slice(2)) for (const c of q.columns) c.at = add(c.at, mid)
  return { zones, cell: V(half * 2, k.height * 0.62, front + rear), middle: add(mid, mul(y, k.cellUp)), hardest: 0, worst: 0 }
}
const BACK = 0.008
function column(z, c, deep) {
  c.peak = Math.max(c.peak, deep)
  const d = c.peak, most = z.base * Math.min(1, d / 0.02) + z.rate * d + Math.max(0, d - z.depth * 0.85) * z.rate * 10
  c.bent = clamp(d - BACK, c.bent, z.depth)
  return c.share * most * Math.max(0, 1 - (d - deep) / BACK)
}
function mine(z, o, way) {
  if (!o.depth) return way
  const kb = o.rate ?? z.rate, fb = o.base ?? z.base
  return clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way)
}
const SPREAD = 1.1
export function stepCrush(s, hits, b, dt) {
  let force = V(), torque = V()
  const way = new Map()
  for (const h of hits) {
    const o = h.body
    if (o.broken) continue
    const q = s.zones[h.zone], a = turn(b, q.axis), from = add(b.p, turn(b, q.columns[h.column].at)), facing = dot(a, h.normal)
    if (facing > -0.2) continue
    const free = dot(sub(add(h.point, o.moved ?? V()), from), h.normal) / facing, deep = q.depth + (o.depth ?? 0) - free
    if (deep > 0) { if (!way.has(h.zone)) way.set(h.zone, new Map()); const own = mine(q, o, deep); h.theirs = Math.max(h.theirs ?? 0, deep - own); way.get(h.zone).set(h.column, { deep: own, hit: h }) }
  }
  s.hardest = 0; s.flat = false
  for (const [i, list] of way) {
    const q = s.zones[i], a = turn(b, q.axis)
    for (const { deep } of list.values()) if (deep > q.depth - 0.05) s.flat = true
    for (const c of q.columns) {
      let deep = 0, hit = null
      for (const [n, other] of list) {
        const d = other.deep - SPREAD * (Math.abs(q.columns[n].across - c.across) + 0.6 * Math.abs(q.columns[n].up - c.up))
        if (d > deep) { deep = d; hit = other.hit }
      }
      c.force = 0
      if (!hit) continue
      const o = hit.body, f = column(q, c, deep)
      if (f <= 0) continue
      c.force = f; s.hardest += f; o.force = (o.force ?? 0) + f
      const arm = add(turn(b, c.at), mul(a, q.depth - deep))
      let slide = sub(add(b.v, cross(b.w, arm)), o.velocity)
      slide = sub(slide, mul(hit.normal, dot(slide, hit.normal)))
      const push = sub(mul(hit.normal, f * Math.max(0.3, -dot(a, hit.normal))), mul(slide, (0.35 * f) / (len(slide) + 0.4)))
      force = add(force, push); torque = add(torque, cross(arm, push))
      o.impulse = sub(o.impulse ?? V(), mul(push, dt))
      if (o.mass < Infinity) o.velocity = sub(o.velocity, mul(push, dt / o.mass))
    }
  }
  for (const o of new Set(hits.map(h => h.body))) {
    o.moved = add(o.moved ?? V(), mul(o.velocity, dt))
    if (o.strength && (o.force ?? 0) > o.strength) o.broken = true
    o.force = 0
  }
  for (const q of s.zones) for (const c of q.columns) s.worst = Math.max(s.worst, c.bent)
  return [force, torque]
}
/** The other half of a crash between two cars: `at` on this car, in its own axes, was pushed in along `inward`. */
export function dent(s, at, inward, deep) {
  let best = 0.3, zone = null
  for (const q of s.zones) { const facing = -dot(q.axis, inward); if (facing > best) { best = facing; zone = q } }
  if (!zone) return
  const across = dot(at, zone.side)
  for (const c of zone.columns) {
    const d = Math.min(deep - SPREAD * (Math.max(0, Math.abs(across - dot(c.at, zone.side)) - 0.15) + 0.6 * Math.max(0, Math.abs(at.y - c.up) - 0.15)), zone.depth)
    if (d > c.peak) { c.peak = d; c.bent = Math.max(c.bent, d - BACK); s.worst = Math.max(s.worst, c.bent) }
  }
}
/** Mean and deepest lasting crush of a zone, in metres. */
export function depth(s, name) {
  let sum = 0, most = 0
  for (const q of s.zones) if (q.name === name) for (const c of q.columns) { sum += c.bent * c.share; most = Math.max(most, c.bent) }
  return [sum, most]
}
/** The dents as a short text, to save or to send to other players. */
export const writeDents = s => s.zones.flatMap(q => q.columns).map(c => clamp(Math.floor(c.bent * 100 + 0.5), 0, 255).toString(16).padStart(2, '0')).join('')
export function readDents(s, text, most = Infinity) {
  const all = s.zones.flatMap(q => q.columns.map(c => [q, c]))
  if (typeof text !== 'string' || text.length !== all.length * 2 || /[^0-9a-f]/.test(text)) return false
  all.forEach(([q, c], i) => { c.bent = Math.max(c.bent, Math.min(parseInt(text.slice(i * 2, i * 2 + 2), 16) / 100, q.depth, most)); c.peak = Math.max(c.peak, c.bent); s.worst = Math.max(s.worst, c.bent) })
  return true
}
const noise = p => Math.sin(p.x * 17.3 + p.y * 9.1) * Math.cos(p.z * 14.7 + p.y * 21.9)
/** How far a point of the bodywork moves. `q` is relative to the centre of mass, in metres. */
export function bend(s, q) {
  let mx = 0, my = 0, mz = 0
  for (const k of s.zones) {
    const out = dot(q, k.axis) - k.face
    if (out <= 0) continue
    let across = dot(q, k.side), sum = 0, weight = 0
    if (k.name === 'left' || k.name === 'right') across -= s.middle.z
    for (const c of k.columns) {
      const dx = (across - c.across) * 2.4, dy = (q.y - c.up) * 1.6
      let near = 1 / (0.03 + dx * dx + dy * dy)
      near *= near; sum += c.bent * near; weight += near
    }
    const dent = sum / weight
    if (dent < 0.005) continue
    const part = Math.min(out / k.depth, 1), fold = Math.sin(part * Math.PI), crease = noise(q) * Math.min(dent * 0.14, 0.05)
    mx -= k.axis.x * dent * part; my -= k.axis.y * dent * part; mz -= k.axis.z * dent * part
    if (k.name === 'front' || k.name === 'rear') { mx += Math.sign(across) * dent * 0.1 * fold * Math.min(1, Math.abs(across)); my += Math.max(0, q.y - 0.05) * dent * 1.1 * fold }
    mx += crease; my += crease; mz += crease
  }
  return V(mx, my, mz)
}
