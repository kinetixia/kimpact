// What things are made of, when they break, into which
// pieces, and what a blast does.
import { V, add, sub, mul, dot, cross, len, clamp } from './vec.js'
import { Injury } from './body.js'

// kg/m3, friction, bounce, stiffness in GPa, strength in MPa when bent and when crushed.
// Handbook values, rounded. style says how it comes apart, null means that it does not.
const stuff = (density, friction, bounce, stiff, bend = 0, crush = 0, style = null) => ({ density, friction, bounce, stiff, bend: (bend * bend * 1000) / 18 / stiff, crush: (crush * crush * 1000) / 2 / stiff, style })
const wood = stuff(600, 0.45, 0.3, 10, 70, 40, 'wood'), steel = stuff(7850, 0.45, 0.3, 200), concrete = stuff(2400, 0.65, 0.12, 30, 5, 40, 'stone'), rock = stuff(2700, 0.62, 0.15, 50, 12, 90, 'stone'), soil = stuff(1600, 0.7, 0.05, 0.05)
/** @type {Record<string, {density:number,friction:number,bounce:number,stiff:number,bend:number,crush:number,style:string|null}>} */
export const Materials = {
  Wood: wood, WoodPlanks: wood, Metal: steel, DiamondPlate: steel, CorrodedMetal: stuff(7850, 0.6, 0.25, 200), Aluminum: stuff(2700, 0.45, 0.3, 70), Foil: stuff(2700, 0.4, 0.2, 70),
  Concrete: concrete, Asphalt: stuff(2350, 0.7, 0.12, 5), Brick: stuff(1900, 0.65, 0.12, 15, 5, 40, 'stone'), Cobblestone: rock, Granite: rock, Slate: rock, Marble: rock, Rock: rock, Basalt: rock, Limestone: concrete, Sandstone: concrete, Pavement: concrete, Pebble: rock,
  Glass: stuff(2500, 0.4, 0.25, 70, 45, 200, 'glass'), Ceramic: stuff(2300, 0.45, 0.2, 70, 60, 200, 'glass'), Ice: stuff(917, 0.05, 0.1, 9, 1.5, 8, 'glass'), Glacier: stuff(917, 0.05, 0.1, 9, 1.5, 8, 'glass'), Plaster: stuff(1000, 0.55, 0.08, 4, 3, 6, 'stone'),
  Plastic: stuff(950, 0.35, 0.4, 1.5), SmoothPlastic: stuff(950, 0.32, 0.4, 1.5), Rubber: stuff(1150, 0.9, 0.75, 0.02), Fabric: stuff(250, 0.6, 0.05, 0.01), Cardboard: stuff(130, 0.42, 0.08, 0.05), Cork: stuff(200, 0.55, 0.4, 0.03), Foam: stuff(30, 0.55, 0.3, 0.01),
  Ground: soil, Mud: soil, Grass: soil, LeafyGrass: soil, Sand: soil, Salt: soil, Snow: stuff(300, 0.15, 0.02, 0.01)
}
/** By material name. Unknown names count as concrete. */
export const material = name => (Object.hasOwn(Materials, name ?? '') ? Materials[name] : concrete)

/** Outer volume of a box, ball or cylinder in cubic metres. size: width, height, depth. */
export const volumeOf = (shape, s) => (s.x * s.y * s.z * Math.PI) / (shape === 'ball' ? 6 : shape === 'cylinder' ? 4 : Math.PI)
/**
 * Joules that a thing takes before it comes apart. Thin things bend and snap, thick ones have to
 * be crushed. A crate or a bottle, with fill below 0.6, gives way at its walls and joints.
 */
export function toughness(m, shape, s, fill = 1) {
  if (!m.style) return Infinity
  const v = volumeOf(shape, s) * fill
  return fill < 0.6 ? v * (m.bend / 4 + m.crush / 50) : v * (m.bend + (m.crush * Math.min(s.x, s.y, s.z)) / Math.max(s.x, s.y, s.z))
}
/** How much of a blow goes into `m` when it meets `other`. The softer one takes more. */
export const share = (m, other) => { const a = m.stiff ** 0.25, b = other.stiff ** 0.25; return b / (a + b) }
/** Joules of a blow between two masses at a closing speed. Infinity for something that stands fast. */
export const energy = (a, b, speed) => 0.5 * (b === Infinity ? a : a === Infinity ? b : (a * b) / (a + b)) * speed * speed

const flesh = { stiff: 0.5 }
/** A thing hits a person. */
export function blow(m, mass, speed) {
  const e = energy(mass, 75, speed) * share(flesh, m), risk = (mid, wide) => Math.max(0, 1 / (1 + Math.exp((mid - e) / wide)) - 1 / (1 + Math.exp(mid / wide))), severe = risk(150, 40), death = risk(400, 90)
  return { damage: Injury.damage(death, severe), legs: 0, stunned: severe * 5, down: severe > 0.3, death }
}

// Breaking: the body is cut into the cells around random points, as cracks do.
const rng = seed => { let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 } }
const block = (lo, hi) => {
  const p = (x, y, z) => V(x ? hi.x : lo.x, y ? hi.y : lo.y, z ? hi.z : lo.z)
  return [[p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)], [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]]
}
const round = (s, rings) => {
  // rings: [height, radius] from bottom to top, both as a share of half the size.
  const N = 12, at = (r, i) => V((s.x / 2) * r[1] * Math.cos((i * 2 * Math.PI) / N), (s.y / 2) * r[0], (s.z / 2) * r[1] * Math.sin((i * 2 * Math.PI) / N)), faces = []
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) faces.push([at(rings[k], i), at(rings[k + 1], i), at(rings[k + 1], i + 1), at(rings[k], i + 1)])
  const low = [], top = []
  for (let i = 0; i < N; i++) { low.push(at(rings[0], i)); top.push(at(rings[rings.length - 1], N - i)) }
  faces.push(low, top)
  return faces
}
/** Keeps the part of a convex body where dot(n, p) < d. */
function cut(faces, n, d) {
  const out = [], rim = []
  let touched = false
  for (const f of faces) {
    const g = []
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], da = dot(n, a) - d, db = dot(n, b) - d
      if (da <= 0) g.push(a); else touched = true
      if ((da <= 0) !== (db <= 0)) { const p = add(a, mul(sub(b, a), da / (da - db))); g.push(p); rim.push(p) }
    }
    if (g.length > 2) out.push(g)
  }
  if (!touched) return faces
  if (rim.length > 2 && out.length) {
    let c = V(); for (const p of rim) c = add(c, p); c = mul(c, 1 / rim.length)
    const u0 = Math.abs(n.x) < 0.8 * len(n) ? V(1) : V(0, 1), u = cross(n, u0), w = cross(n, u), a = p => { const q = sub(p, c); return Math.atan2(dot(q, w) / len(w), dot(q, u) / len(u)) }
    const cap = rim.map(p => [a(p), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter((p, i, l) => len(sub(p, l[(i + l.length - 1) % l.length])) > 1e-6)
    if (cap.length > 2) out.push(cap)
  }
  return out
}
function measure(faces) {
  const o = faces[0][0]
  let v = 0, c = V()
  for (const f of faces) for (let i = 1; i + 1 < f.length; i++) { const a = sub(f[0], o), b = sub(f[i], o), d = sub(f[i + 1], o), t = Math.abs(dot(a, cross(b, d))) / 6; v += t; c = add(c, mul(add(add(a, b), d), t / 4)) }
  return [v, v > 0 ? add(o, mul(c, 1 / v)) : o]
}
const HOW = { glass: { least: 8, most: 22, grain: 1, near: 1 }, stone: { least: 3, most: 9, grain: 1, near: 0.5 }, wood: { least: 2, most: 6, grain: 0.18, near: 0.5 } }
/**
 * Pieces of a broken thing, in its own axes: [{ centre, faces, volume, size, turn }]. at: where it
 * was hit. force: joules of the blow as a share of its toughness. turn: only the walls of a round
 * hollow thing are turned, by this angle around y.
 */
export function shatter(m, shape, s, { fill = 1, at = V(), force = 1, seed = 1 } = {}) {
  const how = HOW[m.style] ?? HOW.stone, random = rng(seed), h = mul(s, 0.5), starts = [], hollow = fill < 0.6 && shape !== 'ball'
  if (!hollow) starts.push([shape === 'ball' ? round(s, [[-0.95, 0.31], [-0.7, 0.71], [-0.26, 0.966], [0.26, 0.966], [0.7, 0.71], [0.95, 0.31]]) : shape === 'cylinder' ? round(s, [[-1, 1], [1, 1]]) : block(mul(h, -1), h), h, 0, V()])
  else {
    const wall = (Math.min(s.x, s.y, s.z) / 2) * (1 - (1 - fill) ** (1 / 3))
    const slab = (lo, hi, a = 0) => { const c = mul(add(lo, hi), 0.5), half = mul(sub(hi, lo), 0.5), k = Math.cos(a), q = Math.sin(a); starts.push([block(lo, hi).map(f => f.map(p => V(p.x * k + p.z * q, p.y, p.z * k - p.x * q))), half, a, V(c.x * k + c.z * q, c.y, c.z * k - c.x * q)]) }
    slab(V(-h.x, -h.y, -h.z), V(h.x, -h.y + wall, h.z)); slab(V(-h.x, h.y - wall, -h.z), V(h.x, h.y, h.z))
    if (shape === 'cylinder') { starts.length = 0; const lid = 0.7; for (const q of [-1, 1]) slab(V(-h.x * lid, q > 0 ? h.y - wall : -h.y, -h.z * lid), V(h.x * lid, q > 0 ? h.y : -h.y + wall, h.z * lid)); const N = 10, half = h.x * Math.tan(Math.PI / N); for (let i = 0; i < N; i++) slab(V(-half, -h.y, h.z - wall), V(half, h.y, h.z), (i * 2 * Math.PI) / N) }
    else { const y = h.y - wall; slab(V(-h.x, -y, -h.z), V(h.x, y, -h.z + wall)); slab(V(-h.x, -y, h.z - wall), V(h.x, y, h.z)); slab(V(-h.x, -y, -h.z + wall), V(-h.x + wall, y, h.z - wall)); slab(V(h.x - wall, -y, -h.z + wall), V(h.x, y, h.z - wall)) }
  }
  const out = []
  for (const [faces, half, a, mid] of starts) {
    const long = Math.max(half.x, half.y, half.z), more = clamp((long * 2) / 0.5, 1, 8) ** 0.6, k = Math.cos(a), q = Math.sin(a), rel = sub(at, mid)
    const n = hollow ? (long < 0.2 ? 2 : m.style === 'wood' ? 3 : 4) : Math.floor(clamp((how.least + 2 * Math.sqrt(Math.max(0, force))) * more, how.least, how.most * more)), hit = V(clamp(rel.x * k - rel.z * q, -half.x, half.x), clamp(rel.y, -half.y, half.y), clamp(rel.x * q + rel.z * k, -half.z, half.z)), seeds = []
    // Wood splits along its longest side.
    const g = V(half.x === long ? how.grain : 1, half.y === long && half.x !== long ? how.grain : 1, half.z === long && half.x !== long && half.y !== long ? how.grain : 1)
    for (let i = 0; i < n; i++) {
      let p = V((random() * 2 - 1) * half.x, (random() * 2 - 1) * half.y, (random() * 2 - 1) * half.z)
      const pull = random()
      if (random() < how.near) p = add(hit, mul(sub(p, hit), Math.sqrt(pull)))
      // Thin things break right through.
      if (half.x < long * 0.12) p.x = 0
      if (half.y < long * 0.12) p.y = 0
      if (half.z < long * 0.12) p.z = 0
      seeds.push(p)
    }
    seeds.forEach((p, i) => {
      let body = faces
      for (let j = 0; j < n && body.length > 3; j++) {
        if (j === i) continue
        const o = seeds[j], l = V((o.x - p.x) * g.x, (o.y - p.y) * g.y, (o.z - p.z) * g.z), d = (o.x * o.x * g.x + o.y * o.y * g.y + o.z * o.z * g.z - p.x * p.x * g.x - p.y * p.y * g.y - p.z * p.z * g.z) / 2
        const w = V(l.x * k + l.z * q, l.y, l.z * k - l.x * q)
        if (len(w) > 1e-9) body = cut(body, w, d + dot(w, mid))
      }
      if (body.length < 4) return
      const [volume, centre] = measure(body)
      if (volume < 1e-9) return
      let lo = V(Infinity, Infinity, Infinity), hi = V(-Infinity, -Infinity, -Infinity)
      const local = body.map(f => f.map(r => { const e = sub(r, centre), x = e.x * k - e.z * q, z = e.x * q + e.z * k; lo = V(Math.min(lo.x, x), Math.min(lo.y, e.y), Math.min(lo.z, z)); hi = V(Math.max(hi.x, x), Math.max(hi.y, e.y), Math.max(hi.z, z)); return e }))
      out.push({ centre, faces: local, volume, size: sub(hi, lo), turn: a })
    })
  }
  return out
}

/**
 * The pressure wave of an explosion. mass: kilograms of TNT. Kinney and Graham, Explosive Shocks in
 * Air. pressure in pascals, impulse in pascal seconds on a surface that faces it.
 */
export function blast(mass, distance) {
  const w = Math.cbrt(mass), z = Math.max(distance / w, 0.15), P0 = 101325
  const pressure = (P0 * 808 * (1 + (z / 4.5) ** 2)) / Math.sqrt((1 + (z / 0.048) ** 2) * (1 + (z / 0.32) ** 2) * (1 + (z / 1.35) ** 2))
  const time = (0.98 * w * (1 + (z / 0.54) ** 10)) / ((1 + (z / 0.02) ** 3) * (1 + (z / 0.74) ** 6) * Math.sqrt(1 + (z / 6.9) ** 2))
  return { pressure, time, impulse: 0.37 * pressure * time * Math.min(2.5, (8 * pressure + 14 * P0) / (pressure + 7 * P0)) }
}
/** What the pressure alone does to a person. */
export function blastHarm(pressure) {
  const risk = (mid, wide) => Math.max(0, 1 / (1 + Math.exp((mid - pressure / 1000) / wide)) - 1 / (1 + Math.exp(mid / wide))), death = risk(600, 100), severe = risk(250, 50)
  return { damage: Injury.damage(death, severe), legs: 0, stunned: clamp(pressure / 60e3, 0, 6), down: pressure > 40e3, death }
}

const AREA = { box: s => [s.y * s.z, s.x * s.z, s.x * s.y], ball: s => { const a = (Math.PI * s.x * s.x) / 4; return [a, a, a] }, cylinder: s => [s.x * s.y, (Math.PI * s.x * s.x) / 4, s.x * s.y] }
/** Square metres that a thing turns towards a direction. b: its axes. */
export const facing = (shape, s, b, dir) => { const a = (AREA[shape] ?? AREA.box)(s), x = Math.abs(dot(b.x, dir)), y = Math.abs(dot(b.y, dir)), z = Math.abs(dot(b.z, dir)); return shape === 'ball' ? a[0] : a[0] * x + a[1] * y + a[2] * z }
export const roughness = { box: 1.05, ball: 0.47, cylinder: 0.9 }
