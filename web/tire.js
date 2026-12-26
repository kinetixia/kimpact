// Tyre forces: Pacejka's magic formula with combined slip, load sensitivity and a relaxation
// length. The slip is a state in metres, so a parked car holds on a slope instead of creeping.
import { clamp } from './vec.js'

const surf = (grip, slide, rolling, soft, rough, wet) => ({ grip, slide, rolling, soft, rough, wet })
const asphalt = surf(1, 0.82, 0.013, 1, 0, 0.72), slab = surf(0.97, 0.82, 0.013, 1, 0.001, 0.75), cobble = surf(0.8, 0.85, 0.017, 1.1, 0.008, 0.6)
const gravel = surf(0.7, 0.92, 0.03, 2, 0.01, 0.9), earth = surf(0.75, 0.93, 0.05, 1.8, 0.012, 0.65), grass = surf(0.55, 0.9, 0.07, 2, 0.012, 0.55)
const sand = surf(0.5, 0.97, 0.2, 3, 0.012, 1.1), snow = surf(0.24, 0.8, 0.025, 1.8, 0.004, 0.8), ice = surf(0.12, 0.7, 0.014, 1, 0, 0.6), smooth = surf(0.75, 0.8, 0.013, 1, 0, 0.5)
/** @type {Record<string, {grip:number,slide:number,rolling:number,soft:number,rough:number,wet:number}>} */
export const Surfaces = {
  Asphalt: asphalt, Concrete: slab, Pavement: slab, Limestone: slab, Slate: slab, Granite: slab, Sandstone: slab, Basalt: slab, Rock: cobble, Cobblestone: cobble, Brick: cobble,
  Pebble: gravel, Ground: earth, Mud: surf(0.4, 0.95, 0.15, 2.5, 0.015, 0.8), Grass: grass, LeafyGrass: grass, Sand: sand, Salt: sand, Snow: snow, Ice: ice, Glacier: ice,
  Metal: smooth, DiamondPlate: smooth, CorrodedMetal: smooth, Wood: smooth, WoodPlanks: smooth, Glass: surf(0.6, 0.8, 0.013, 1, 0, 0.3)
}
/** Grip by material name. Unknown names behave like dry asphalt. */
export const surface = name => (Object.hasOwn(Surfaces, name ?? '') ? Surfaces[name] : asphalt)

const curves = new Map()
function curveOf(slide) {
  let k = curves.get(slide)
  if (!k) {
    const c = 2 - (2 / Math.PI) * Math.asin(clamp(slide, 0.05, 0.999)), b = 2.3 / c, y = Math.tan(Math.PI / (2 * c))
    curves.set(slide, (k = { b, c, e: (b - y) / (b - Math.atan(b)) }))
  }
  return k
}
export function shape(slide, s) {
  const k = curveOf(slide), x = k.b * s
  return Math.sin(k.c * Math.atan(x - k.e * (x - Math.atan(x))))
}
export const newTire = () => ({ ux: 0, uy: 0, slip: 0, fx: 0, fy: 0, peakX: 0 })

export function wetness(s, water, speed, pressure) {
  if (water <= 0) return 1
  const wet = 1 + (s.wet - 1) * Math.min(water / 0.5, 1), float = (6.36 * Math.sqrt(pressure)) / 3.6, depth = clamp((water - 2) / 3, 0, 1)
  return wet * (1 - depth * 0.85 * clamp((speed - float * 0.75) / (float * 0.4), 0, 1))
}

const RELAX_X = 0.15, RELAX_Y = 0.35
export function stepTire(t, k, s, mu, vx, vy, tread, fz, camber, dt) {
  if (fz <= 0) { t.ux = t.uy = t.slip = t.fx = t.fy = 0; return }
  const roll = Math.abs(vx), load = fz / k.load, px = k.slipX * s.soft, py = k.slipY * s.soft * (0.8 + 0.2 * Math.min(load, 2.5)), vsx = vx - tread
  t.ux = (t.ux - vsx * dt) / (1 + (roll * dt) / RELAX_X)
  t.uy = (t.uy - vy * dt) / (1 + (roll * dt) / RELAX_Y)
  let x = t.ux / RELAX_X / px, y = t.uy / RELAX_Y / py, slip = Math.sqrt(x * x + y * y)
  if (slip > 5) { const q = 5 / slip; t.ux *= q; t.uy *= q; x *= q; y *= q; slip = 5 }
  const slow = Math.max(0, 1 - roll / 3)
  if (slow > 0) { x -= (0.012 * slow * vsx) / px; y -= (0.012 * slow * vy) / py; slip = Math.sqrt(x * x + y * y) }
  const most = mu * clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz
  t.slip = slip; t.peakX = px
  if (slip < 1e-6) t.fx = t.fy = 0
  else { const f = (most * shape(s.slide, slip)) / slip; t.fx = f * x; t.fy = f * y * k.side }
  t.fy += camber * fz * Math.min(mu, 1)
}
