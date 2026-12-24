// Builds a clothed person as smooth skinned meshes and moves them: walking and running with feet
// that stay where they were put, getting up, or following a loose body. No textures and no files.
// Metres, y up, facing -z, arms down, the same resting pose as the loose body in rapier.js.
import { V, add, sub, mul, dot, len, unit, clamp } from './vec.js'
import { line, mix, smooth, norm } from './shape.js'

// Joints as shares of the height: [bone, parent, x, y].
export const BONES = [['LowerTorso', null, 0, 0.545], ['UpperTorso', 'LowerTorso', 0, 0.61], ['Head', 'UpperTorso', 0, 0.86], ...[['Left', -1], ['Right', 1]].flatMap(([s, k]) => [
  [s + 'UpperArm', 'UpperTorso', k * 0.115, 0.81], [s + 'LowerArm', s + 'UpperArm', k * 0.115, 0.63], [s + 'Hand', s + 'LowerArm', k * 0.115, 0.487],
  [s + 'UpperLeg', 'LowerTorso', k * 0.052, 0.52], [s + 'LowerLeg', s + 'UpperLeg', k * 0.052, 0.285], [s + 'Foot', s + 'LowerLeg', k * 0.052, 0.05]])]
export const boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]))

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smax = (a, b, k) => -smin(-a, -b, k)
const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]); return k < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g }
const cone = (p, a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) - mix(ra, rb, t) }
const oval = (x, z, w, d, n = 2.4) => { const q = (Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n); return (q - 1) * Math.min(w, d) }
const gauss = (x, s) => Math.exp(-(x * x) / (s * s))
const wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.6 + z * 0.4)) * Math.cos(y + 1.3 * Math.sin(z * 0.7 + x * 0.5))

/** Turns a distance function into a smooth mesh. */
function skin(f, lo, hi, cell) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i, j, k) => (i * n[1] + j) * n[2] + k, F = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(F.length).fill(-1), position = [], normal = [], index = []
  // Blocks far from the surface are filled from a single sample.
  const M = 5, far = M * cell * 0.87 * 1.9
  for (let i = 0; i < n[0]; i += M) for (let j = 0; j < n[1]; j += M) for (let k = 0; k < n[2]; k += M) {
    const c = f([lo[0] + (i + 2) * cell, lo[1] + (j + 2) * cell, lo[2] + (k + 2) * cell]), skip = Math.abs(c) > far
    for (let a = i; a < Math.min(i + M, n[0]); a++) for (let b = j; b < Math.min(j + M, n[1]); b++) for (let d = k; d < Math.min(k + M, n[2]); d++) F[at(a, b, d)] = skip ? c : f([lo[0] + a * cell, lo[1] + b * cell, lo[2] + d * cell])
  }
  const e = cell * 0.3
  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {
    let s = [0, 0, 0], c = 0
    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {
      const u = [0, 0, 0], v = (a + 1) % 3, w = (a + 2) % 3
      u[v] = q & 1; u[w] = q >> 1
      const f0 = F[at(i + u[0], j + u[1], k + u[2])], t = [...u]
      t[a] = 1
      const f1 = F[at(i + t[0], j + t[1], k + t[2])]
      if (f0 < 0 !== f1 < 0) { u[a] = f0 / (f0 - f1); s = s.map((x, m) => x + u[m]); c++ }
    }
    if (!c) continue
    let p = [lo[0] + (i + s[0] / c) * cell, lo[1] + (j + s[1] / c) * cell, lo[2] + (k + s[2] / c) * cell], g
    for (let r = 0; r < 2; r++) { const d = f(p); g = norm([0, 1, 2].map(m => { const h = [...p], l = [...p]; h[m] += e; l[m] -= e; return f(h) - f(l) })); if (r === 0) p = p.map((x, m) => x - g[m] * clamp(d, -cell / 2, cell / 2)) }
    id[at(i, j, k)] = position.length / 3
    position.push(...p); normal.push(...g)
  }
  for (let i = 1; i < n[0] - 1; i++) for (let j = 1; j < n[1] - 1; j++) for (let k = 1; k < n[2] - 1; k++) for (let a = 0; a < 3; a++) {
    const o = [i, j, k], t = [i, j, k], v = (a + 1) % 3, w = (a + 2) % 3
    t[a]++
    const f0 = F[at(...o)], f1 = F[at(...t)]
    if (f0 < 0 === f1 < 0) continue
    const c = (dv, dw) => { const q = [...o]; q[v] -= dv; q[w] -= dw; return id[at(...q)] }, [A, B, C, D] = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)]
    if (Math.min(A, B, C, D) < 0) continue
    index.push(...(f0 < 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]))
  }
  return { position, normal, index }
}

/**
 * look: { height, build (0.9 slim .. 1.2 heavy), skin, hair, top, bottom, shoes, sole, long (hair), seed, detail }
 * Returns { meshes: [{ name, material, color, position, normal, index, shade, bones, weights }], height }.
 */
export function personModel({ height = 1.76, build = 1, skin: tan = '#c99a7c', hair = '#2b1d14', top = '#39444d', bottom = '#27303f', shoes = '#1d1d1f', sole = '#d9d7d0', long = false, seed = 1, detail = 1 } = {}) {
  const out = [], H = 1.76, k = height / H, B = build, fine = 1 / clamp(detail, 0.3, 1.5)
  const part = (name, material, color, f, lo, hi, cell, weigh, shade = () => 1) => {
    const m = skin(f, lo, hi, cell * fine), n = m.position.length / 3, s = new Float32Array(n * 3), bones = new Uint16Array(n * 4), weights = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], c = shade(p, [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]])
      s.set(Array.isArray(c) ? c : [c, c, c], i * 3)
      let list = weigh(p).filter(q => q[1] > 0.001).slice(0, 4), sum = list.reduce((a, q) => a + q[1], 0)
      list.forEach(([b, w], j) => { bones[i * 4 + j] = boneIndex[b]; weights[i * 4 + j] = w / sum })
    }
    out.push({ name, material, color, position: m.position.map(x => x * k), normal: m.normal, index: m.index, shade: s, bones, weights })
  }
  const fold = (p, q) => 0.0022 * wave(p[0] * 34 + seed, p[1] * 46, p[2] * 34) * q
  // Top: a jacket with a collar and a hem.
  const w = line([[0.9, 0.166], [0.96, 0.17], [1.07, 0.158], [1.18, 0.164], [1.3, 0.178], [1.38, 0.176], [1.44, 0.14], [1.5, 0.075]]), d = line([[0.9, 0.118], [1.0, 0.118], [1.08, 0.11], [1.2, 0.118], [1.32, 0.122], [1.42, 0.098], [1.5, 0.07]]), z = line([[0.9, 0.004], [1.05, -0.006], [1.25, -0.004], [1.4, 0.012], [1.5, 0.016]])
  const zip = p => (p[2] < 0 ? gauss(p[0], 0.007) : 0)
  const torso = p => {
    let f = oval(p[0], p[2] - z(p[1]), w(p[1]) * B, d(p[1]) * (0.35 + 0.65 * B), 2.5)
    for (const q of [-1, 1]) f = smin(f, cone(p, [q * 0.05, 1.47, 0.018], [q * 0.178 * B, 1.425, 0.012], 0.052, 0.062), 0.05)
    f = smax(smax(f, 0.925 - p[1], 0.014), p[1] - 1.468 - p[2] * 0.3, 0.008)
    f += fold(p, 1 + 2.2 * gauss(p[1] - 1.04, 0.09)) + 0.0025 * Math.sin(p[1] * 95 + 3 * Math.sin(p[0] * 9 + seed)) * gauss(p[1] - 1.0, 0.07)
    return f - 0.0016 * zip(p) + 0.003 * gauss(p[1] - 0.965, 0.004)
  }
  const chest = p => { const t = smooth(1.0, 1.16, p[1]); return [['LowerTorso', 1 - t], ['UpperTorso', t]] }
  part('top', 'cloth', top, torso, [-0.3 * B, 0.89, -0.21], [0.3 * B, 1.55, 0.21], 0.0125, chest, p => (1 - 0.35 * zip(p)) * (p[1] < 0.965 ? 0.86 : 1) * (0.96 + 0.05 * wave(p[0] * 21, p[1] * 19, p[2] * 23)))
  // The stand-up collar needs a finer grid.
  const collar = p => smax(Math.abs(oval(p[0], p[2] - 0.008 + (p[1] - 1.49) * 0.2, 0.071 - (p[1] - 1.49) * 0.12, 0.074, 2.1)) - 0.0046, Math.abs(p[1] - 1.48 - p[2] * 0.3) - 0.036, 0.006) - 0.001 * zip(p) + 0.0014 * gauss(p[1] - 1.456 - p[2] * 0.3, 0.003)
  part('top', 'cloth', top, collar, [-0.1, 1.41, -0.1], [0.1, 1.57, 0.11], 0.006, () => [['UpperTorso', 1]], p => 1 - 0.35 * zip(p))
  const X = 0.2024
  for (const [s, q] of [['Left', -1], ['Right', 1]]) {
    const el = 1.109, sleeve = p => {
      const crease = 0.0038 * gauss(p[1] - el, 0.075) * Math.sin(p[1] * 130 + 2 * Math.sin(p[2] * 24)) + 0.0032 * gauss(p[1] - 0.9, 0.05) * Math.sin(p[1] * 150 + p[2] * 30)
      let f = smin(cone(p, [q * 0.186 * mix(1, B, 0.7), 1.418, 0.012], [q * X, el, 0.01], 0.063 * mix(1, B, 0.6), 0.049), cone(p, [q * X, el, 0.01], [q * X, 0.875, -0.004], 0.049, 0.037), 0.03)
      f = smax(f, 0.868 - p[1], 0.008)
      return f + fold(p, 0.9) + crease + 0.0025 * gauss(p[1] - 0.905, 0.004)
    }
    part('top', 'cloth', top, sleeve, [Math.min(q * 0.1, q * 0.3), 0.84, -0.09], [Math.max(q * 0.1, q * 0.3), 1.52, 0.11], 0.0115, p => { const a = smooth(1.05, 1.17, p[1]), b = smooth(1.38, 1.49, p[1]) * 0.75; return [[s + 'LowerArm', 1 - a], [s + 'UpperArm', a * (1 - b)], ['UpperTorso', a * b]] }, p => 0.97 + 0.04 * wave(p[0] * 21, p[1] * 19, p[2] * 23))
    // Hand: palm, four fingers and a thumb, hanging loosely.
    const c = q * X, fingers = [[-0.028, 0.076, 0.0084], [-0.0095, 0.085, 0.0088], [0.0095, 0.078, 0.0084], [0.027, 0.062, 0.0074]]
    const hand = p => {
      const y = p[1], u = (p[0] - c) * q
      let f = smin(cone(p, [c, 0.895, 0], [c, 0.845, -0.002], 0.026, 0.024) + 0.35 * Math.max(0, Math.abs(u) - 0.012), egg(p, [c, 0.805, -0.002], [0.0175, 0.052, 0.041]), 0.022)
      fingers.forEach(([fz, l, r], i) => { const a = [c - q * 0.001, 0.775 + (i === 3 ? 0.004 : 0), fz - 0.003], b = [c - q * 0.008, a[1] - l * 0.5, fz * 1.05 - 0.004], e = [c - q * 0.027, a[1] - l * 0.92, fz * 0.98 - 0.004]; f = smin(f, Math.min(cone(p, a, b, r * 1.08, r), cone(p, b, e, r, r * 0.8)), 0.006) })
      f = smin(f, Math.min(cone(p, [c - q * 0.006, 0.83, -0.032], [c - q * 0.018, 0.788, -0.054], 0.0135, 0.0105), cone(p, [c - q * 0.018, 0.788, -0.054], [c - q * 0.024, 0.758, -0.052], 0.0105, 0.0082)), 0.012)
      return Math.max(f, y - 0.9)
    }
    part('skin', 'skin', tan, hand, [c - 0.055, 0.685, -0.075], [c + 0.055, 0.91, 0.05], 0.0052, p => { const a = smooth(0.835, 0.88, p[1]); return [[s + 'Hand', 1 - a], [s + 'LowerArm', a]] }, p => { const r = smooth(0.79, 0.7, p[1]); return [1, 1 - 0.09 * r, 1 - 0.1 * r] })
  }
  // Trousers.
  const lw = line([[0.8, 0.17], [0.92, 0.172], [1.0, 0.158], [1.06, 0.15]]), ld = line([[0.8, 0.11], [0.92, 0.116], [1.0, 0.108], [1.06, 0.1]])
  const legs = p => {
    const x = Math.abs(p[0]), a = [x, p[1], p[2]]
    let f = Math.max(oval(p[0], p[2] - 0.008, lw(p[1]) * B, ld(p[1]) * (0.35 + 0.65 * B), 2.3), 0.86 - p[1])
    f = smin(f, egg(a, [0.075, 0.905, 0.052], [0.082, 0.085, 0.072]), 0.03)
    let l = smin(cone(a, [0.084 * B, 0.88, 0.004], [0.092, 0.505, -0.006], 0.086 * mix(1, B, 0.8), 0.063), cone(a, [0.092, 0.505, -0.006], [0.092, 0.075, 0.012], 0.063, 0.058), 0.04)
    l = smin(l, egg(a, [0.092, 0.37, 0.024], [0.05, 0.13, 0.05]), 0.03)
    f = smin(f, l, 0.032)
    // The gap between the legs stays open.
    f = smax(f, 0.0035 - x - Math.max(0, p[1] - 0.835) * 3, 0.012)
    f += fold(p, 0.8) + 0.004 * gauss(p[1] - 0.5, 0.07) * Math.sin(p[1] * 95 + 9 * p[2] + p[0] * 14) + 0.0055 * gauss(p[1] - 0.12, 0.055) * Math.sin(p[1] * 140 + 2 * Math.sin(p[2] * 22 + p[0] * 9)) + 0.0045 * gauss(p[1] - 0.84, 0.06) * (p[2] < 0 ? 1 : 0.6) * Math.sin(p[1] * 80 + x * 60)
    return smax(f, 0.052 + (p[2] > 0 ? -0.22 : 0.1) * p[2] - p[1], 0.006)
  }
  part('bottom', 'cloth', bottom, legs, [-0.26 * B, 0.02, -0.19], [0.26 * B, 1.05, 0.19], 0.0125, p => {
    const s = p[0] < 0 ? 'Left' : 'Right', kn = smooth(0.43, 0.57, p[1]), hip = smooth(0.8, 0.97, p[1] + Math.max(0, 0.05 - Math.abs(p[0])) * 1.2)
    return [[s + 'LowerLeg', 1 - kn], [s + 'UpperLeg', kn * (1 - hip)], ['LowerTorso', kn * hip]]
  }, p => { const worn = 0.16 * gauss(p[1] - 0.66, 0.16) * smooth(0, -0.06, p[2]); return (1 + worn) * (0.95 + 0.06 * wave(p[0] * 25, p[1] * 17, p[2] * 25)) * (1 - 0.3 * gauss(Math.abs(p[0]) - 0.158 * B, 0.004)) })
  for (const [s, q] of [['Left', -1], ['Right', 1]]) {
    const c = q * 0.0915, wide = line([[-0.205, 0.03], [-0.17, 0.045], [-0.11, 0.052], [-0.03, 0.043], [0.05, 0.039], [0.09, 0.03]])
    const shoe = p => {
      const x = p[0] - c - q * 0.008 * smooth(0.02, -0.15, p[2]), zz = p[2], len2 = Math.max(-0.203 - zz, zz - 0.083)
      const plan = Math.max(Math.abs(x) - wide(zz), len2), round = smax(plan, len2, 0.03), h = mix(0.052, 0.112, smooth(-0.13, 0.0, zz)) - 0.35 * Math.max(0, -0.16 - zz)
      const upper = smax(smax(round + 0.004 + 0.45 * Math.max(0, p[1] - 0.035), p[1] - h, 0.05), 0.012 - p[1], 0.004), solid = smax(round, Math.max(p[1] - 0.029, 0.001 + 0.05 * Math.max(0, -0.13 - zz) - p[1]), 0.006)
      const lace = zz < -0.02 && zz > -0.115 ? 0.0025 * Math.max(0, Math.cos(zz * 380)) * gauss(x, 0.02) : 0
      return Math.min(upper - lace, solid)
    }
    part('shoes', 'shoe', shoes, shoe, [c - 0.075, -0.012, -0.225], [c + 0.075, 0.13, 0.105], 0.0068, () => [[s + 'Foot', 1]], p => (p[1] < 0.03 ? 'sole' : 1))
    const m = out[out.length - 1], hex = v => [1, 3, 5].map(i => (parseInt(v.slice(i, i + 2), 16) / 255) ** 2.2), a = hex(sole), b = hex(shoes)
    for (let i = 0; i < m.position.length / 3; i++) if (m.position[i * 3 + 1] / k < 0.03) for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = a[j] / Math.max(b[j], 0.004); else for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = 1
  }
  // Head.
  const eyes = [0.0315, 1.654, -0.0785], headF = p => {
    const x = Math.abs(p[0]), a = [x, p[1], p[2]]
    let f = egg(p, [0, 1.672, 0.012], [0.0755, 0.09, 0.0975])
    f = smin(f, egg(p, [0, 1.622, -0.034], [0.057, 0.074, 0.058]), 0.035)
    f = smin(f, egg(p, [0, 1.572, -0.062], [0.026, 0.02, 0.022]), 0.03)
    f = smin(f, cone(a, [0.054, 1.602, 0.0], [0.018, 1.569, -0.055], 0.012, 0.011), 0.03)
    f = smin(f, egg(a, [0.042, 1.63, -0.054], [0.02, 0.018, 0.022]), 0.03)
    f = smin(f, cone(a, [0.008, 1.677, -0.0865], [0.05, 1.676, -0.066], 0.0085, 0.007), 0.014)
    f = smax(f, -egg(a, [0.031, 1.654, -0.1], [0.018, 0.0115, 0.0165]), 0.014)
    // Eyelids around the eyeball.
    const lid = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) - 0.0133, open = Math.max(Math.abs(x - eyes[0]) / 0.0135, 0) ** 2 + ((p[1] - eyes[1] + 0.0006 - 0.05 * (x - eyes[0])) / 0.0041) ** 2 - 1
    f = smin(f, smax(lid, -open * 0.0045, 0.0014), 0.006)
    f = smin(f, Math.min(cone(p, [0, 1.668, -0.0885], [0, 1.632, -0.1105], 0.0068, 0.0092)), 0.012)
    f = smin(f, egg(a, [0.0095, 1.627, -0.0985], [0.0078, 0.0062, 0.0095]), 0.007)
    f = smax(f, -egg(a, [0.0062, 1.6205, -0.1005], [0.0032, 0.003, 0.0048]), 0.003)
    f = smin(f, cone(a, [0, 1.6035, -0.0935], [0.0245, 1.5985, -0.0745], 0.0046, 0.0022), 0.008)
    f = smin(f, cone(a, [0, 1.5935, -0.0905], [0.0225, 1.5965, -0.0745], 0.0055, 0.0024), 0.008)
    f += 0.0011 * gauss(p[1] - 1.5982, 0.002) * gauss(x, 0.02) * (p[2] < -0.07 ? 1 : 0)
    let ear = egg([x, p[1], p[2] + (p[1] - 1.645) * 0.2], [0.0785, 1.645, 0.014], [0.0095, 0.031, 0.0185])
    ear = smax(ear, -egg([x, p[1], p[2]], [0.0885, 1.648, 0.011], [0.0065, 0.019, 0.0105]), 0.004)
    f = smin(f, ear, 0.006)
    f = smin(f, cone(p, [0, 1.44, 0.024], [0, 1.6, 0.018], 0.06, 0.051), 0.022)
    return smin(f, cone(a, [0.012, 1.475, -0.026], [0.05, 1.585, 0.028], 0.009, 0.009), 0.018)
  }
  const neck = p => { const t = smooth(1.49, 1.575, p[1]); return [['UpperTorso', 1 - t], ['Head', t]] }
  part('skin', 'skin', tan, headF, [-0.105, 1.43, -0.14], [0.105, 1.79, 0.13], 0.0034, neck, p => {
    const x = Math.abs(p[0]), lip = p[2] < -0.07 ? gauss(p[1] - 1.5985, 0.0078) * smooth(0.029, 0.021, x) : 0, cheek = gauss(x - 0.045, 0.02) * gauss(p[1] - 1.625, 0.018) * (p[2] < 0 ? 1 : 0), brow = p[2] < -0.05 ? smooth(0.0052, 0.0026, Math.abs(p[1] - 1.6795 + (x - 0.03) ** 2 * 6)) * smooth(0.009, 0.014, x) * smooth(0.054, 0.046, x) : 0
    const line2 = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) < 0.0152 && Math.abs(p[1] - eyes[1]) < 0.0085 && p[1] > eyes[1] ? 0.45 : 0, c = [1 - 0.12 * lip, 1 - 0.36 * lip - 0.1 * cheek, 1 - 0.34 * lip - 0.1 * cheek]
    return c.map(v => v * (1 - 0.82 * brow) * (1 - line2) * (0.98 + 0.025 * wave(p[0] * 90, p[1] * 80, p[2] * 90)))
  })
  // Eyes.
  for (const q of [-1, 1]) {
    const c = [q * eyes[0], eyes[1], eyes[2]], look = p => Math.acos(clamp(-(p[2] - c[2]) / Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), -1, 1))
    part('eyes', 'eye', '#e9e4de', p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - 0.0119, c.map(v => v - 0.016), c.map(v => v + 0.016), 0.0018, () => [['Head', 1]], p => { const a = look(p); return a < 0.19 ? 0.01 : a < 0.45 ? [0.16, 0.1, 0.06] : a < 0.5 ? 0.06 : 0.86 })
  }
  // Hair: a shell with locks.
  const lock = p => { const a = Math.atan2(p[0], p[2] + 0.02); return 0.0016 * Math.sin(a * 23 + 4 * Math.sin(p[1] * 21 + a * 2) + seed) + 0.0007 * Math.sin(a * 71 + 5 * Math.sin(p[1] * 26 + seed)) }
  const hairF = p => {
    const x = Math.abs(p[0]), front = p[2] < -0.02
    let f = egg(p, [0, 1.683, 0.018], [0.0855, 0.097, 0.107])
    if (long) f = smin(f, Math.max(oval(p[0], p[2] - 0.05, 0.084, 0.062, 2.2), Math.max(p[1] - 1.68, 1.47 - p[1])), 0.03)
    // The hairline: forehead, temples, around the ears, neck.
    const forehead = 1.717 - x * 0.35 + 0.004 * Math.sin(p[0] * 210), side = 1.662 - 0.35 * (p[2] + 0.02), back = long ? 1.46 : 1.6
    const edge = front ? mix(forehead, 1.67, smooth(0.052, 0.078, x)) : mix(Math.min(side, 1.68), back, smooth(-0.005, 0.045, p[2] - 0.012))
    f = smax(f, (edge - p[1]) * 0.8, 0.009)
    f = smax(f, -(headF(p) + 0.004), 0.002)
    return f + lock(p) * smooth(edge - 0.01, edge + 0.03, p[1])
  }
  part('hair', 'hair', hair, hairF, [-0.115, long ? 1.45 : 1.57, -0.125], [0.115, 1.8, 0.15], 0.0048, neck, p => 0.95 + 160 * lock(p) + 0.12 * Math.sin(Math.atan2(p[0], p[2] + 0.02) * 190 + 9 * Math.sin(p[1] * 40)))
  return { meshes: out, height, build }
}

const X1 = V(1), Y1 = V(0, 1)
const quat = (n, a) => { const s = Math.sin(a / 2); return { x: n.x * s, y: n.y * s, z: n.z * s, w: Math.cos(a / 2) } }
const qm = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })
const qr = (q, v) => { const u = V(q.x, q.y, q.z), c = V(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x), t = add(c, mul(v, q.w)), d = V(u.y * t.z - u.z * t.y, u.z * t.x - u.x * t.z, u.x * t.y - u.y * t.x); return add(v, mul(d, 2)) }
const NONE = { x: 0, y: 0, z: 0, w: 1 }
const slerp = (a, b, t) => { let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; const s = d < 0 ? -1 : 1, q = { x: mix(a.x, b.x * s, t), y: mix(a.y, b.y * s, t), z: mix(a.z, b.z * s, t), w: mix(a.w, b.w * s, t) }, l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l } }

/**
 * The pose of somebody who stands, walks or runs. state: { speed, phase (metres walked), lean
 * { x, z } in radians in the person's own axes, limp 0..1, time }. Returns { hips, turns } with one
 * rotation per bone relative to its parent. A planted foot moves back exactly as fast as the
 * person moves forward, so it does not slide.
 */
export function stride({ speed = 0, phase = 0, lean = V(), limp = 0, time = 0, height = 1.76 }) {
  const h = height, go = smooth(0.05, 0.5, speed), run = smooth(2.0, 3.2, speed), thigh = 0.235 * h, shin = 0.235 * h, turns = {}
  const step = Math.max(0.5, (0.72 * Math.sqrt(Math.max(speed, 0.2) / 1.35) + 0.35 * run) * h), duty = mix(0.62, 0.36, run), hipsY = 0.52 * h, f = (phase / step) % 1, foot = {}
  const ride = 0.0025 * h + go * (0.014 * h + 0.03 * h * run), bob = go * mix(0.013, -0.028, run) * h * Math.cos(4 * Math.PI * (f - duty / 2 + 0.25 * 0)), sway = go * 0.016 * h * (1 - run) * Math.sin(2 * Math.PI * (f - 0.06))
  const hips = V(sway, 0.545 * h - ride + bob * 0.8, 0)
  for (const [side, k, off] of [['Left', -1, 0], ['Right', 1, 0.5]]) {
    const t = (f + off) % 1, far = (duty * step) / 2, hurt = k > 0 ? 1 - 0.5 * limp : 1
    let z, y = 0, tip = 0
    if (t < duty) { const q = t / duty; z = mix(-far, far, q); tip = go * (0.32 * smooth(0.18, 0, q) * (1 - run) - mix(0.55, 0.85, run) * smooth(0.62, 1, q)) }
    else { const q = (t - duty) / (1 - duty), e = q * q * (3 - 2 * q); z = mix(far, -far, e); y = (Math.sin(Math.PI * q) * mix(0.055, 0.2, run) * h + 0.1 * h * run * Math.sin(Math.PI * Math.min(1, q * 1.4))) * go * hurt; tip = go * mix(-mix(0.55, 0.85, run) * (1 - q), 0.3 * q, q) }
    z *= go * hurt
    // The heel lifts the ankle when the foot rolls over the toes.
    const ankle = V(0, 0.05 * h + y + (tip < 0 ? Math.sin(-tip) * 0.1 * h : 0), z + (tip < 0 ? -Math.sin(-tip) * 0.03 * h : 0)), root = V(0, hips.y - 0.025 * h, 0), to = sub(ankle, root), l = Math.min(len(to), (thigh + shin) * 0.9985)
    const a = Math.atan2(-to.z, -to.y), inner = Math.acos(clamp((thigh ** 2 + l * l - shin ** 2) / (2 * thigh * l), -1, 1)), kneeA = Math.PI - Math.acos(clamp((thigh ** 2 + shin ** 2 - l * l) / (2 * thigh * shin), -1, 1))
    // Forward is -z, so swinging a leg forward is a turn of +a around x.
    turns[side + 'UpperLeg'] = qm(quat(V(0, 0, 1), -Math.asin(clamp(sway / hipsY, -0.2, 0.2)) + k * 0.02 * (1 - go)), quat(X1, a + inner)); turns[side + 'LowerLeg'] = quat(X1, -kneeA); turns[side + 'Foot'] = quat(X1, tip - (a + inner - kneeA))
    const swing = -Math.cos(2 * Math.PI * (t - 0.02)), breath = 0.015 * Math.sin(time * 1.5 + k)
    turns[side + 'UpperArm'] = qm(quat(V(0, 0, 1), k * (0.075 + 0.05 * run)), quat(X1, -go * swing * mix(0.36, 0.75, run) * -1 - 0.1 * run + breath)); turns[side + 'LowerArm'] = quat(X1, mix(0.17, mix(0.3, 1.5, run), go) + go * 0.16 * swing); turns[side + 'Hand'] = quat(X1, 0.08)
  }
  const twist = go * mix(0.09, 0.16, run) * Math.cos(2 * Math.PI * f), bend = clamp(lean.x, -0.3, 0.3)
  turns.LowerTorso = qm(quat(Y1, -twist * 0.6), quat(X1, bend * 0.45 - 0.03 * go - 0.06 * run))
  turns.UpperTorso = qm(quat(Y1, twist * 1.5), qm(quat(X1, bend * 0.6 - 0.02 * go - 0.09 * run + 0.008 * Math.sin(time * 1.5)), quat(V(0, 0, 1), clamp(lean.z, -0.3, 0.3))))
  turns.Head = qm(quat(Y1, -twist * 0.8), quat(X1, -bend * 0.6 + 0.05 * go + 0.13 * run))
  // The pelvis tilts, the legs must not.
  const undo = { ...turns.LowerTorso, x: -turns.LowerTorso.x, y: -turns.LowerTorso.y, z: -turns.LowerTorso.z }
  for (const s of ['Left', 'Right']) turns[s + 'UpperLeg'] = qm(undo, turns[s + 'UpperLeg'])
  return { hips, turns }
}
/** Bone positions and rotations from a pose, standing at `at` (feet) and facing `angle`. */
export function place({ hips, turns }, at, angle, height) {
  const out = {}, q0 = quat(Y1, angle), rest = Object.fromEntries(BONES.map(([n, , x, y]) => [n, V(x * height, y * height)]))
  for (const [name, up] of BONES) {
    const own = turns[name] ?? NONE
    out[name] = up ? { p: add(out[up].p, qr(out[up].q, sub(rest[name], rest[up]))), q: qm(out[up].q, own) } : { p: add(at, qr(q0, hips)), q: qm(q0, own) }
  }
  return out
}
/** Bone positions and rotations of a loose body made by rapier.js. */
export function loose(down, height) {
  const out = {}
  for (const [name, up, x, y] of BONES) {
    const part = down.parts[name], j = V(x * height, y * height)
    if (part) { const p = part.shown?.position ?? part.body.translation(), q = part.shown?.rotation ?? part.body.rotation(); out[name] = { p: add(V(p.x, p.y, p.z), qr(q, sub(j, part.rest))), q: { x: q.x, y: q.y, z: q.z, w: q.w } } }
    else { const b = BONES[boneIndex[up]], o = out[up]; out[name] = { p: add(o.p, qr(o.q, sub(j, V(b[2] * height, b[3] * height)))), q: name.endsWith('Foot') ? qm(o.q, quat(X1, -0.45)) : o.q } }
  }
  return out
}
/** Between two sets of bones, for standing up again. */
export const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map(n => [n, { p: add(a[n].p, mul(sub(b[n].p, a[n].p), t)), q: slerp(a[n].q, b[n].q, t) }]))
