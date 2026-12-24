// What a blow does to a person, how heavy each part of the body is and how far joints bend.
// The curves come from crash research and give the risk for an average adult. They make a game
// believable. They are no tool for judging real accidents.
import { V, add, sub, mul, dot, len, clamp } from './vec.js'

const G = 9.81
const logistic = (a, b, x) => 1 / (1 + Math.exp(a - b * x))
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - tail : tail
}
const from0 = (a, b, x) => Math.max(0, logistic(a, b, x) - logistic(a, b, 0))
export const Injury = {
  // Serious injury (AIS 3+): HIC15 by the NCAP curve in 73 FR 40016, and peak chest acceleration in g.
  head: hic => (hic <= 1 ? 0 : normal((Math.log(hic) - 7.45231) / 0.73998)),
  chest: g => from0(3.1493, 0.063, g),
  // Death and severe injury (AIS 4+) of a pedestrian at an impact speed, fitted to Tefft 2011.
  pedestrian: kmh => from0(5.06, 0.0759, kmh) / (1 - logistic(5.06, 0.0759, 0)),
  pedestrianSevere: kmh => from0(4.55, 0.0915, kmh) / (1 - logistic(4.55, 0.0915, 0)),
  // Half of adults die from about 15 m (17 m/s).
  fall: speed => from0(7.5, 0.444, speed),
  any: (a, b) => 1 - (1 - a) * (1 - b),
  damage: (death, serious) => Math.min(100, death * 200 + serious * 25)
}
/**
 * Share of body weight per part, men, de Leva 1996. Joints in degrees: bend is a hinge from straight
 * to fully bent, + is forward. Otherwise a cone around tilt (forward, outward) with a half angle and a
 * twist. strong: what trained muscles hold, in Nm.
 */
export const Mass = { Head: 0.0694, UpperTorso: 0.3229, LowerTorso: 0.1117, UpperArm: 0.0271, LowerArm: 0.0162, Hand: 0.0061, UpperLeg: 0.1416, LowerLeg: 0.0433, Foot: 0.0137 }
export const Joints = {
  Neck: { tilt: [0, 0], cone: 50, twist: 60, strong: 25, slack: 1.5 }, Waist: { tilt: [12, 0], cone: 32, twist: 30, strong: 160, slack: 8 }, Shoulder: { tilt: [55, 40], cone: 92, twist: 70, strong: 60, slack: 1.5 },
  Elbow: { bend: [0, 145], strong: 55, slack: 0.8 }, Wrist: { tilt: [0, 0], cone: 60, twist: 5, strong: 10, slack: 0.3 }, Hip: { tilt: [48, 8], cone: 64, twist: 35, strong: 180, slack: 3 },
  Knee: { bend: [-140, 0], strong: 170, slack: 1.5 }, Ankle: { tilt: [-12, 0], cone: 32, twist: 12, strong: 90, slack: 1 }
}
export const tone = (since, stunned) => (since < 0.12 ? 0.05 : since < stunned ? 0.03 : Math.min(0.35, 0.03 + (since - stunned) * 0.25))
/** ['stand' | 'stagger' | 'fall', steps] after a push that changed the speed by `push` m/s. */
export function balance(push, height = 1.75, weak = 0) {
  const tip = push / Math.sqrt(G / (height * 0.55)), reach = 0.36 * height * (1 - 0.6 * clamp(weak, 0, 1))
  if (tip < 0.1) return ['stand', 0]
  return tip < reach * 1.6 ? ['stagger', Math.ceil((tip - 0.1) / (reach * 0.55))] : ['fall', 0]
}
export function landing(speed) {
  const over = Math.max(0, speed - 5), death = over > 0 ? Injury.fall(speed) : 0, legs = clamp(over / 7, 0, 1)
  return { damage: Injury.damage(death, legs * 0.8), legs, stunned: legs * 2.5, down: speed > 6.5, death }
}
export function struck(speed) {
  const kmh = speed * 3.6, death = Injury.pedestrian(kmh), severe = Injury.pedestrianSevere(kmh)
  return { damage: Injury.damage(death, severe), legs: clamp((kmh - 12) / 40, 0, 1), stunned: clamp(severe * 6, 0, 6), down: kmh > 7, death }
}
export function seated(o) {
  const serious = Injury.any(Injury.head(o.hic), Injury.chest(o.chestG))
  let death = Injury.any(Injury.head(o.hic * 0.45), Math.max(0, Injury.chest(o.chestG * 0.7) - 0.12))
  if (o.ejected) death = Injury.any(death, 0.35)
  return { damage: o.headG < 25 && o.chestG < 22 ? 0 : Injury.damage(death, serious), legs: 0, stunned: Math.min(6, o.hic / 250), down: false, death }
}
export const newGait = () => ({ velocity: V(), lean: V() })
/** Walking with weight: the speed the legs can deliver and the lean in radians. */
export function walk(g, want, dt, grip = 1, hurt = 0) {
  const limp = 1 - 0.65 * clamp(hurt, 0, 1)
  want = mul(want, limp)
  const gap = sub(want, g.velocity), need = len(gap), slowing = dot(want, g.velocity) < dot(g.velocity, g.velocity) * 0.98
  const most = Math.min(slowing ? 8 : 6, 0.85 * G * grip) * limp, change = need > 1e-4 ? mul(gap, Math.min(need, most * dt) / need) : V()
  g.velocity = add(g.velocity, change)
  let lean = mul(change, 0.55 / Math.max(dt, 1e-4) / G)
  if (len(lean) > 0.35) lean = mul(lean, 0.35 / len(lean))
  g.lean = add(g.lean, mul(sub(lean, g.lean), Math.min(1, dt * 9)))
  return [g.velocity, g.lean]
}
