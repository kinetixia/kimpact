// A test track without a game: flat ground, a wall, a stopwatch.
import { V, add, sub, mul, dot, len, unit, clamp, turn } from '../web/vec.js'
import { deriveSpec } from '../web/spec.js'
import { newCar, setSpeed, feelGround, stepCar } from '../web/car.js'
import { surface } from '../web/tire.js'
import { newOccupant } from '../web/occupant.js'
import { depth, writeDents } from '../web/crush.js'
import { seated } from '../web/body.js'

const G = 9.81
export const ahead = b => -dot(b.v, b.z)
/** road: { surface, water, hz, wall }. each(car, body, time) returns the input, or null to stop. */
export function run(car, body, road, seconds, each) {
  const dt = 1 / (road.hz ?? 60), s = surface(road.surface ?? 'Asphalt'), up = V(0, 1)
  const cast = (from, down) => { const t = down.y < 0 ? (from.y / -down.y) * len(down) : -1; return t >= 0 && t <= len(down) ? { t, normal: up, surface: s } : null }
  car.water = road.water ?? 0
  let t = 0
  for (; t < seconds; t += dt) {
    const input = each(car, body, t)
    if (!input) break
    body = stepCar(car, body, input, feelGround(car, body, cast), road.wall ? touch(car, body, road.wall, dt) : null, dt).body
    const belly = body.p.y + (car.crush.middle.y - car.crush.cell.y / 2) * body.y.y
    if (belly < 0 && body.v.y < 0) { body.v = V(body.v.x * 0.98, 0, body.v.z * 0.98); body.p = V(body.p.x, body.p.y - belly, body.p.z) }
  }
  return [t, body]
}
function touch(car, b, wall, dt) {
  const hits = []
  car.crush.zones.forEach((q, zone) => {
    const a = turn(b, q.axis), facing = dot(a, wall.normal)
    if (facing > -0.2 || wall.body.broken) return
    q.columns.forEach((c, column) => {
      const from = add(b.p, turn(b, c.at)), t = dot(sub(wall.point, from), wall.normal) / facing, at = add(from, mul(a, t))
      if (t < q.depth + (len(b.v) * dt * 1.5) + 0.05 && (!wall.half || Math.abs(at.x - wall.point.x) < wall.half)) hits.push({ zone, column, point: at, normal: wall.normal, body: wall.body })
    })
  })
  return hits.length ? hits : null
}
const pedals = (throttle, brake, steer = 0) => ({ throttle, brake, steer, handbrake: 0 })
export function ready(card, road = {}, speed = 0) {
  const spec = deriveSpec(card), car = newCar(spec)
  const [, b] = run(car, { p: V(0, spec.comHeight, 0), v: V(), w: V(), x: V(1), y: V(0, 1), z: V(0, 0, 1) }, { surface: road.surface }, 1.5, () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 }))
  if (speed > 0) { b.v = mul(b.z, -speed); setSpeed(car, speed) }
  return [car, b]
}
export function sprint(card, road = {}) {
  const [car, b] = ready(card, road), out = {}, goals = { to50: 50, to100: 100, to130: 130 }
  let last = 0, held = 0
  run(car, b, road, 150, (_, now, t) => {
    const v = ahead(now) * 3.6
    for (const [n, goal] of Object.entries(goals)) if (!out[n] && v >= goal) out[n] = t
    out.top = v
    if (t - last >= 6) { if (v - held < 0.35) return null; last = t; held = v }
    return pedals(1, 0)
  })
  return out
}
export function stop(card, kmh, road = {}) {
  const [car, b] = ready(card, road, kmh / 3.6), [, e] = run(car, b, road, 60, (_, now) => (ahead(now) < 0.05 ? null : pedals(0, 1)))
  return len(sub(e.p, b.p))
}
/** The hardest cornering on a circle, in g. */
export function circle(card, radius = 40, road = {}) {
  const [car, b] = ready(card, road, 8), mid = add(b.p, mul(b.x, -radius))
  let best = 0, sum = 0, n = 0
  run(car, b, road, 60, (c, now, t) => {
    const out = sub(now.p, mid); out.y = 0
    const r = len(out), v = len(now.v), dir = mul(out, 1 / r), goal = add(mid, mul(unit(add(mul(dir, radius), mul(V(dir.z, 0, -dir.x), Math.max(3, v * 0.35)))), radius)), to = sub(goal, now.p), angle = Math.atan2(dot(to, now.x), -dot(to, now.z))
    const k = c.spec, full = Math.max(0.035, Math.min(k.steer.lock, (k.wheelbase * k.tire.grip * G) / (v * v) + k.tire.slipY * 1.15))
    sum += (v * v) / r / G
    if (++n === 30) { if (Math.abs(r - radius) < 2.5) best = Math.max(best, sum / n); sum = n = 0 }
    return Math.abs(r - radius) > 8 ? null : pedals(clamp((8 + t * 0.5 - v) * 0.6, 0, 1), 0, clamp((angle * 2.2) / full, -1, 1))
  })
  return best
}
/** Into a wall. overlap 0..1 is the share of the front that hits, post a width in metres. */
export function crash(card, kmh, { overlap, post, strength, belted = true, hz } = {}) {
  const [car, b] = ready(card, {}, kmh / 3.6), k = car.spec, wall = { point: add(b.p, mul(b.z, -(k.crush.nose + 0.5))), normal: V(0, 0, 1), body: { velocity: V(), mass: Infinity, strength } }
  if (overlap) { wall.half = k.size.x / 2; wall.point = add(wall.point, V(-k.size.x * (1 - overlap))) } else if (post) wall.half = Math.max(post / 2, 0.19)
  const o = (car.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false }))
  let peak = 0, deep = 0, first, last = 0
  const [, e] = run(car, b, { wall, hz }, 2, (c, _, t) => {
    if (c.crush.hardest > 0) { first ??= t; last = t }
    if (first !== undefined) peak = Math.max(peak, len(V(c.accel.x, 0, c.accel.z)) / G)
    for (const q of c.crush.zones) for (const x of q.columns) deep = Math.max(deep, x.peak)
    return first !== undefined && t > last + 0.35 ? null : pedals(0, 0)
  })
  const harm = seated(o)
  return { crush: deep, lasting: depth(car.crush, 'front')[0], peak, hic: o.hic, chest: o.chestG, damage: harm.damage, death: harm.death, left: len(e.v) * 3.6, broke: !!wall.body.broken, runs: car.alive, dents: writeDents(car.crush) }
}
/** Everything a magazine would measure. */
export const measure = (card, road = {}) => ({ ...sprint(card, road), stop100: stop(card, 100, road), corner: circle(card, 40, road) })
/** Tunes grip, engine and drag until the car does what `real` says. Returns the new card. */
export function fit(card, rounds = 6) {
  const real = card.real ?? {}, k = { ...card, grip: card.grip ?? 1.02, scale: card.scale ?? 1, cd: card.cd ?? 0.31, gripSide: card.gripSide ?? 0.86 }
  for (let i = 0; i < rounds; i++) {
    if (real.stop100) k.grip = clamp(k.grip * (stop(k, 100) / real.stop100) ** 0.9, 0.4, 2)
    const m = real.to100 || real.top ? sprint(k) : {}
    if (real.to100 && m.to100) k.scale = clamp(k.scale * (m.to100 / real.to100) ** 0.8, 0.6, 1.6)
    if (real.top && m.top) k.cd = clamp(k.cd * (m.top / real.top) ** 1.5, 0.15, 0.9)
    if (real.corner) k.gripSide = clamp(k.gripSide * (real.corner / circle(k)) ** 0.8, 0.5, 1.2)
  }
  for (const n of ['grip', 'scale', 'cd', 'gripSide']) k[n] = Math.round(k[n] * 1000) / 1000
  return k
}
