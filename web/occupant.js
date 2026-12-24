// The JavaScript twin of kit/Occupant.luau: a person in a seat while the car stops around them.
import { V, add, sub, mul, len, clamp } from './vec.js'

const CHEST = 38, HEAD = 4.6, G = 9.81, STEP = 1 / 1920, WINDOW = 28
export function newOccupant({ belted = true, airbag = true, door = -1 } = {}) {
  return { belted, airbag, door, chest: V(), chestSpeed: V(), head: V(), headSpeed: V(), awake: 0, fired: -1, hic: 0, chestG: 0, headG: 0, trace: [], ejected: null, glass: false }
}
function pad(way, speed, stiff, limit) {
  if (way <= 0) return 0
  const f = Math.min(stiff * way, limit)
  return speed > 0 ? f : f * 0.15
}
function track(s, g) {
  const list = s.trace
  list.push(g)
  if (list.length > WINDOW + 1) list.shift()
  if (g < 20 && s.headG < 20) return
  let sum = 0
  for (let i = list.length - 2; i >= 0; i--) {
    sum += ((list[i] + list[i + 1]) / 2) * STEP
    const t = (list.length - 1 - i) * STEP
    s.hic = Math.max(s.hic, t * (sum / t) ** 2.5)
  }
}
/** a: what an accelerometer in the car reads, in the car's axes, without gravity. */
export function stepOccupant(s, a, dt, dent = 0) {
  if (len(a) > 3 * G) s.awake = 0.25
  if (s.awake <= 0 || s.ejected) return
  s.awake -= dt
  if (s.airbag && s.fired < 0 && a.z > 12 * G) s.fired = 0
  const steps = Math.max(1, Math.round(dt / STEP)), h = dt / steps
  for (let n = 0; n < steps; n++) {
    if (s.fired >= 0) s.fired += h
    const bag = s.fired > 0.02, way = -s.chest.z, speed = -s.chestSpeed.z, side = s.chest.x * s.door, sideSpeed = s.chestSpeed.x * s.door
    let fz = 0, fx = 0
    if (s.belted) {
      fz += pad(way - 0.01, speed, 110e3, 10.5e3)
      fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3))
      if (bag) fz += pad(way - 0.12, speed, 60e3, 6e3)
    } else fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, bag ? 95e3 : 160e3, bag ? 19e3 : 17e3)
    fz -= pad(-way, -speed, 80e3, 25e3)
    const gap = Math.max(0.02, 0.13 - dent)
    fx -= s.door * pad(side - gap, sideSpeed, 150e3, 20e3)
    fx += s.door * pad(-side - 0.6, -sideSpeed, 100e3, 15e3)
    const fy = -s.chest.y * 40e3 - s.chestSpeed.y * 900
    const rel = sub(s.head, s.chest), neck = sub(mul(rel, -(900 + Math.max(0, len(rel) - 0.12) * 14e3)), mul(sub(s.headSpeed, s.chestSpeed), 28))
    let hz = 0, hx = 0
    const headWay = -s.head.z, headSpeed = -s.headSpeed.z
    if (bag) hz += pad(headWay - 0.12, headSpeed, 12e3, s.belted ? 2.3e3 : 1.6e3)
    if (headWay > 0.52) {
      if (!s.belted && headSpeed > 11 && !s.glass) s.glass = true
      hz += pad(headWay - 0.52, headSpeed, 260e3, 9e3)
      if (s.glass && headWay > 0.6 && speed > 5) s.ejected = s.chestSpeed
    }
    hz -= pad(-headWay - 0.05, -headSpeed, 40e3, 12e3)
    hx -= s.door * pad(s.head.x * s.door - (gap + 0.06), s.headSpeed.x * s.door, 220e3, 14e3)
    const push = sub(V(fx, fy, fz), neck), pull = add(V(hx, 0, hz), neck)
    s.chestSpeed = add(s.chestSpeed, mul(sub(mul(push, 1 / CHEST), a), h))
    s.headSpeed = add(s.headSpeed, mul(sub(mul(pull, 1 / HEAD), a), h))
    s.chest = add(s.chest, mul(s.chestSpeed, h)); s.head = add(s.head, mul(s.headSpeed, h))
    s.chestG = Math.max(s.chestG, len(push) / CHEST / G)
    const g = len(pull) / HEAD / G
    s.headG = Math.max(s.headG, g)
    track(s, g)
  }
  if (s.awake <= 0) { s.chest = V(); s.chestSpeed = V(); s.head = V(); s.headSpeed = V(); s.trace.length = 0; s.fired = -1; s.airbag = false }
}
/** A whole crash at once: the change of speed in the car's axes and how long it took. */
export function crashOccupant(s, change, time, dent = 0) {
  const dt = 1 / 480, t = clamp(time, 0.01, 0.3), n = Math.ceil(t / dt)
  for (let i = 1; i <= n; i++) stepOccupant(s, mul(change, (Math.PI / 2 / t) * Math.sin((Math.PI * (i - 0.5)) / n)), dt, dent)
  for (let i = 0; i < 120; i++) stepOccupant(s, V(), dt, dent)
}
