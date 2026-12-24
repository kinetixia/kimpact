// Builds the bodywork of a car from its data sheet: one smooth skin, cut into paint, glass, lamps
// and trim. Everything is geometry, so every part can be dented. Positions are in metres relative
// to the centre of mass, the same as in the physics.
import { Kit, sheet, ribbon, lathe, block, blob, line, mix, smooth, box, poly, norm, cross3, sub3 } from './shape.js'

// Side views, in shares of length and height. x runs from nose to tail.
const STYLES = {
  hatch: { hood: [[0, 0.5], [0.03, 0.535], [0.1, 0.6], [0.2, 0.655], [0.275, 0.685]], belt: [[0, 0.5], [0.05, 0.545], [0.15, 0.605], [0.26, 0.64], [0.6, 0.66], [0.95, 0.695], [1, 0.69]], base: [0.262, 0.985], roof: [0.465, 0.905], crown: [[0.465, 0.965], [0.56, 0.995], [0.66, 1], [0.8, 0.985], [0.905, 0.945]], pillar: 0.585, rear: 0.83, tail: 0.69 },
  sedan: { hood: [[0, 0.48], [0.03, 0.52], [0.1, 0.59], [0.2, 0.65], [0.285, 0.685]], belt: [[0, 0.48], [0.05, 0.53], [0.15, 0.6], [0.27, 0.64], [0.6, 0.665], [0.9, 0.7], [1, 0.695]], base: [0.272, 0.875], roof: [0.46, 0.7], crown: [[0.46, 0.965], [0.53, 0.995], [0.6, 1], [0.7, 0.965]], pillar: 0.565, rear: 0.735, tail: 0.725 },
  van: { hood: [[0, 0.42], [0.02, 0.45], [0.06, 0.5], [0.12, 0.545], [0.17, 0.57]], belt: [[0, 0.42], [0.04, 0.46], [0.1, 0.52], [0.17, 0.555], [0.6, 0.56], [1, 0.56]], base: [0.155, 0.992], roof: [0.345, 0.965], crown: [[0.345, 0.965], [0.45, 0.99], [0.6, 1], [0.965, 0.985]], pillar: 0.4, rear: 0.4, tail: 0.56 }
}
const N3 = (S, u, v, eu, ev) => norm(cross3(sub3(S(u + eu, v), S(u - eu, v)), sub3(S(u, v + ev), S(u, v - ev))))

/**
 * spec: from deriveSpec. detail 1 is for close-ups, 0.5 for Roblox and traffic.
 * Returns { meshes, wheels }: body meshes, and one wheel to be placed four times.
 */
export function carModel(spec, { detail = 1 } = {}) {
  const k = spec.card, L = k.length, H = k.height, W = k.width, style = STYLES[k.body ?? 'hatch'] ?? STYLES.hatch, van = k.body === 'van'
  const nose = spec.crush.nose, zOf = s => s * L - nose, yOf = h => h - spec.comHeight
  const hood = line(style.hood.map(([x, y]) => [x, y * H])), belt = line(style.belt.map(([x, y]) => [x, y * H]))
  const r = spec.tire.radius, wheelS = [(spec.axles.front.z + nose) / L, (spec.axles.rear.z + nose) / L], floor = 0.17, a = W / 2
  const kit = new Kit()

  // Outline seen from above: a circle of angles, walked evenly. 0 is the middle of the nose, half a turn the tail.
  const outline = (t, hx, s0, s1, nf, nr) => {
    const c = Math.cos(t), s = Math.sin(t), n = c > 0 ? nf : nr, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n)
    // The nose is bowed a little more than the tail.
    return [s * q * hx, mix(s0, s1, 0.5 - 0.5 * c * q + (c > 0 ? 0.034 : -0.014) * (s * q) ** 2 * c * c)]
  }
  const evenly = (hx, s0, s1, nf, nr, n) => {
    const m = 4000, at = [0]
    let last = outline(0, hx, s0, s1, nf, nr)
    for (let i = 1; i <= m; i++) { const p = outline((i / m) * 2 * Math.PI, hx, s0, s1, nf, nr); at.push(at[i - 1] + Math.hypot(p[0] - last[0], (p[1] - last[1]) * L)); last = p }
    const out = []
    for (let i = 0, j = 0; i <= n; i++) { const d = (at[m] * i) / n; while (j < m && at[j] < d) j++; out.push((j / m) * 2 * Math.PI) }
    out[n] = 2 * Math.PI
    return out
  }
  // How far the skin lies inside the outline, from sill (0) to top (1).
  const flank = line([[0, 0.075], [0.06, 0.03], [0.16, 0.016], [0.3, 0.012], [0.5, 0.004], [0.63, 0], [0.7, 0.002], [0.74, 0.012], [0.86, 0.022], [0.95, 0.048], [1, 0.092]])
  const face = line([[0, 0.12], [0.1, 0.055], [0.25, 0.018], [0.42, 0.004], [0.55, 0], [0.66, 0.012], [0.8, 0.034], [0.92, 0.07], [1, 0.135]])
  const stern = line([[0, 0.1], [0.1, 0.04], [0.3, 0.004], [0.42, 0], [0.47, 0.018], [0.7, 0.024], [0.9, 0.04], [1, 0.075]])
  const nf = 5.2, nr = van ? 7 : 5
  const top = s => (s > 0.95 ? mix(belt(s), belt(0.95), 0.5) : belt(s))
  const shell = (t, v) => {
    const [x, s] = outline(t, a, 0, 1, nf, nr), e = 1e-3, [x1, s1] = outline(t + e, a, 0, 1, nf, nr), [x0, s0] = outline(t - e, a, 0, 1, nf, nr)
    let nx = (s1 - s0) * L, nz = -(x1 - x0)
    const l = Math.hypot(nx, nz) || 1
    nx /= l; nz /= l
    const front = smooth(0.35, 0.9, -nz), back = smooth(0.35, 0.9, nz)
    // Wings swell around the wheels.
    const swell = 0.042 * wheelS.reduce((q, w) => q + Math.exp(-(((s - w) * L) ** 2) / 0.12), 0) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * Math.abs(nx)
    const inset = flank(v) * (1 - front - back) + face(v) * front + stern(v) * back + 0.016 - swell
    return [x - nx * inset, yOf(mix(floor, top(s), v)), zOf(s) - nz * inset]
  }
  const D = Math.max(0.3, detail), nT = Math.round(330 * D), nV = Math.round(40 * D) + 8, ts = evenly(a, 0, 1, nf, nr, nT), vs = Array.from({ length: nV + 1 }, (_, i) => i / nV)
  const share = p => (p[2] + nose) / L, arch = r + 0.055
  const archCut = p => (Math.abs(p[0]) < a * 0.7 ? 9 : Math.min(...wheelS.map(w => Math.hypot(p[2] - zOf(w), (p[1] - yOf(r + 0.005)) * 0.98) - arch)))
  const h = p => p[1] + spec.comHeight, isFront = p => p[2] < zOf(0.2), isRear = p => p[2] > zOf(0.86)
  // Lamps and grille are drawn in the front view: x, height.
  const lampY = belt(0.03) - 0.085, lampF = p => (isFront(p) ? poly(Math.abs(p[0]) + Math.max(0, share(p) - 0.03) * 1.6, h(p), [[0.4, lampY - 0.03], [0.44, lampY + 0.035], [0.98, lampY + 0.075], [1.02, lampY + 0.0], [0.72, lampY - 0.05]], 0.012) : 9)
  const tailY = van ? 0.95 : belt(0.97) - 0.13
  const lampR = p => (isRear(p) ? (van ? box(Math.abs(p[0]) + (1 - share(p)) * 1.2, h(p), a - 0.02, tailY, 0.1, 0.19, 0.03) : poly(Math.abs(p[0]) + Math.max(0, 0.985 - share(p)) * 1.8, h(p), [[0.36, tailY - 0.02], [0.4, tailY + 0.055], [0.98, tailY + 0.075], [0.98, tailY - 0.05], [0.62, tailY - 0.06]], 0.012)) : 9)
  const grille = p => (isFront(p) && Math.abs(p[0]) < 0.8 ? box(p[0], h(p), 0, lampY + 0.0, 0.37, 0.026, 0.02) : 9)
  const intake = p => (isFront(p) && Math.abs(p[0]) < 0.9 ? poly(Math.abs(p[0]), h(p), [[-0.1, 0.27], [-0.1, 0.43], [0.45, 0.43], [0.66, 0.4], [0.7, 0.3], [0.62, 0.27]], 0.012) : 9)
  const skirt = p => h(p) - (isRear(p) ? 0.36 : 0.215) - 0.02 * smooth(0.3, 0.6, Math.abs(p[0]))
  sheet(kit, 'body', shell, ts, vs, {
    cuts: [archCut, lampF, lampR, grille, intake, skirt], round: true, flip: true,
    pick: p => (archCut(p) < 0 ? null : lampF(p) < 0 || lampR(p) < 0 || grille(p) < 0 || intake(p) < 0 ? null : skirt(p) < 0 ? 'trim' : 'paint')
  })
  // Lamps sit in their holes: a dark bowl behind, light strips, a clear cover flush with the skin.
  const inner = (name, material, cut, depth, only = () => true) => sheet(kit, name, shell, ts, vs, { cuts: [cut], round: true, flip: true, lift: depth, pick: p => (cut(p) < 0.0005 && only(p) ? material : null) })
  inner('lampFront', 'bowl', lampF, -0.03); inner('lampFront', 'cover', lampF, 0.001)
  inner('lampRear', 'red', lampR, 0.001)
  inner('grille', 'black', grille, -0.012); inner('grille', 'mesh', intake, -0.028)
  const along = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
  const strip = (name, material, S, pts, width, lift) => { const e = 1e-3, path = pts.map(([u, v]) => S(u, v)); ribbon(kit, name, material, path, pts.map(([u, v]) => N3(S, u, v, e, e).map(x => -x)), width, lift) }
  // Finds the place on the skin for a point of the front, rear or side view.
  const T = Math.PI, seek = (goal, t0, t1) => { let lo = t0, hi = t1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; goal(m) ? (lo = m) : (hi = m) } return (lo + hi) / 2 }
  const vAt = (t, y) => { const s = outline(t, a, 0, 1, nf, nr)[1]; return Math.min(1, Math.max(0, (y - floor) / (top(s) - floor))) }
  const atX = (x, y, rear) => { const q = seek(t => Math.abs(shell(t, vAt(t, y))[0]) < Math.abs(x), 0, T * 0.35), t = rear ? T - q : q; return [x < 0 ? 2 * T - t : t, vAt(t, y)] }
  const atS = (s, y, side) => { const t = seek(q => share(shell(q, vAt(q, y))) < s, 0.02, T - 0.02); return [side < 0 ? 2 * T - t : t, vAt(t, y)] }
  for (const q of [-1, 1]) {
    // Daytime light: a thin hook. Main beams: two bright tiles.
    strip('lampFront', 'light', shell, along(i => atX(q * mix(0.45, 0.79, i), lampY + mix(0.012, 0.042, i), false), 24), 0.014, -0.012)
    for (const x of [0.56, 0.66]) strip('lampFront', 'beam', shell, along(i => atX(q * mix(x - 0.032, x + 0.032, i), lampY - 0.006, false), 4), 0.034, -0.018)
    if (!van) strip('lampRear', 'glow', shell, along(i => atX(q * mix(0.42, 0.78, i), tailY + mix(0.026, 0.036, i), true), 24), 0.013, 0.004)
    else strip('lampRear', 'glow', shell, along(i => atX(q * (a - 0.09), tailY - 0.13 + i * 0.26, true), 12), 0.03, 0.004)
    // Doors, sills, handles.
    const d0 = wheelS[0] + (arch + 0.1) / L, d1 = style.pillar, d2 = van ? 0 : Math.min(wheelS[1] + 0.012, style.rear), y0 = 0.3
    const gap = (s, lo, hi, bow = 0) => strip('body', 'gap', shell, along(i => atS(s + bow * Math.sin(i * T), mix(lo, hi, i), q), 26), 0.006, 0.0012)
    gap(d0, y0, belt(d0) - 0.005, -0.004); gap(d1, y0, belt(d1) - 0.005)
    if (d2) { strip('body', 'gap', shell, along(i => { const y = mix(belt(d2) - 0.005, y0, i), bend = Math.max(0, y < r * 2 + 0.05 ? Math.sqrt(Math.max(0, (arch + 0.03) ** 2 - (y - r) ** 2)) / L : 0); return atS(Math.min(d2, wheelS[1] - bend), y, q) }, 60), 0.006, 0.0012); strip('body', 'gap', shell, along(i => atS(mix(d1, wheelS[1] - (arch + 0.03) / L, i), y0, q), 24), 0.006, 0.0012) }
    strip('body', 'gap', shell, along(i => atS(mix(d0, d1, i), y0, q), 24), 0.006, 0.0012)
    for (const s of d2 ? [d1 - 0.055, d2 - 0.058] : [d1 - 0.055]) { const [t, v] = atS(s, belt(s) - 0.125, q), p = shell(t, v), n = N3(shell, t, v, 1e-3, 1e-3).map(x => -x); block(kit, 'body', 'paint', p.map((x, i) => x + n[i] * 0.022), [0.018, 0.026, 0.2], 0.008); block(kit, 'body', 'black', p.map((x, i) => x + n[i] * 0.004), [0.012, 0.05, 0.13], 0.005) }
    strip('body', 'trim', shell, along(i => atS(mix(wheelS[0] + (arch + 0.03) / L, wheelS[1] - (arch + 0.03) / L, i), 0.225, q), 30), 0.05, 0.004)
    // The edge of the arch and the dark tub behind it.
    for (const w of wheelS) {
      const ring = kit.get('body', 'trim'), tub = kit.get('under', 'under'), path = along(i => { const g = mix(-0.32, T + 0.32, i); return [Math.cos(g), Math.sin(g)] }, 48), ids = []
      for (const [c, s] of path) {
        const y = yOf(r + 0.005) + s * arch * 1.0, z = zOf(w) + c * arch, y1 = Math.max(y, yOf(floor + 0.03)), x = (() => { const [t, v] = atS((z + nose) / L, y1 + spec.comHeight, q); return Math.abs(shell(t, v)[0]) })()
        ids.push([ring.vertex([q * x, y1, z], [0, -s, -c]), ring.vertex([q * (x - 0.035), y1, z], [0, -s, -c]), tub.vertex([q * (x - 0.02), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), yOf(r), zOf(w)], [q, 0, 0])])
      }
      for (let i = 0; i < ids.length - 1; i++) { const A = ids[i], B = ids[i + 1], put = (m, x, y, z) => m.index.push(...(q > 0 ? [x, z, y] : [x, y, z])); put(ring, A[0], A[1], B[1]); put(ring, A[0], B[1], B[0]); put(tub, A[2], A[3], B[3]); put(tub, A[2], B[3], B[2]); put(tub, A[3], A[4], B[3]) }
    }
  }
  // Bonnet, scuttle and the ledge at the tail: lines from one side to the other.
  const deck = (u, v) => {
    const [x, s] = outline(u, a, 0, 1, nf, nr), p = shell(u, 1), q = 1 - v, mid = s < 0.5 ? hood(s) : belt(0.97) + 0.012
    const y = mix(yOf(mid) + 0.004, p[1], q ** 2.4)
    // Two soft folds run along the bonnet.
    const fold = s < 0.35 ? 0.007 * Math.exp(-(((Math.abs(p[0] * q) - 0.52 * a * (0.8 + s)) / 0.035) ** 2)) * smooth(0, 0.35, v) * smooth(0.02, 0.1, s) : 0
    return [p[0] * q, y + fold, p[2] + (s < 0.1 ? -0.012 * (1 - q * q) : 0)]
  }
  const half = (from, to) => ts.filter(t => t >= from - 1e-9 && t <= to + 1e-9), rows = Array.from({ length: Math.round(16 * D) + 5 }, (_, i, l = Math.round(16 * D) + 4) => (i / l) ** 1.25)
  const s0 = style.base[0], s1 = style.base[1], cut0 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s0 + 0.05, 0, T), cut1 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s1 - 0.05, 0, T)
  const shut = p => (Math.abs(p[2] - zOf(s0 - 0.012)) < 0.2 ? p[2] - zOf(s0 - 0.012 - 0.018 * (p[0] / a) ** 2) : 9)
  for (const [from, to, flip] of [[0.0005, cut0, true], [2 * T - cut0, 2 * T - 0.0005, true], [cut1, T, true], [T, 2 * T - cut1, true]]) sheet(kit, 'body', deck, [from, ...half(from, to), to].filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { cuts: [shut], flip, pick: p => (p[2] < 0 && shut(p) > 0 && shut(p) < 5 ? 'black' : 'paint') })
  for (const q of [-1, 1]) {
    const w = t => (q > 0 ? t : 2 * T - t), g = along(i => { const s = mix(0.035, s0 - 0.014, i), t = seek(x => outline(x, a, 0, 1, nf, nr)[1] < s, 0, T); return [w(t), 0.1] }, 40)
    strip('body', 'gap', deck, g, 0.006, 0.0012)
  }
  // Glasshouse: base ring on the body, a smaller ring under the roof.
  const roofY = line(style.crown.map(([x, y]) => [x, y * H])), hb = a - 0.112, hr = van ? a - 0.13 : a - 0.235, [c0, c1] = style.roof, gf = 4.4, gr = van ? 7 : 5.2
  const cabin = (t, v) => {
    const [bx, bs] = outline(t, hb, s0, s1, gf, gr), [rx, rs] = outline(t, hr, c0, c1, gf, gr)
    const side = Math.abs(Math.sin(t)) ** 0.7, bow = Math.sin(v * T) * (0.02 + 0.012 * side), lean = v + 0.0 * v
    const edge = 1 - Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), k2 = Math.min(1, lean + edge * 0.0)
    const yb = bs < 0.5 ? mix(hood(Math.min(bs, 0.3)), belt(bs), Math.min(1, Math.abs(bx) / hb) ** 3) - 0.012 : belt(Math.min(bs, 0.97)) - 0.01, yr = roofY(rs) - 0.045
    const x = mix(bx, rx, k2), s = mix(bs, rs, k2), out = Math.abs(bx) / hb
    return [x + Math.sign(bx) * bow * out ** 3 - Math.sign(bx) * edge * 0.045 * out ** 3, yOf(mix(yb, yr, v) + 0.0 * edge), zOf(s) + (bs < 0.4 ? -bow : bs > 0.7 ? bow : 0) * (1 - out ** 6) * 1.4 + (bs < 0.4 ? 1 : bs > 0.7 ? -1 : 0) * edge * 0.05 * (1 - out ** 6)]
  }
  const nG = Math.round(260 * D), tg = evenly(hb, s0, s1, gf, gr, nG), vg = Array.from({ length: Math.round(22 * D) + 7 }, (_, i, l = Math.round(22 * D) + 6) => i / l)
  // Glass is drawn flat: windscreen across x, side windows along the car.
  const heightAt = p => p, up = (u, v) => v * (H * (1 - 0.66)), side = p => share(p)
  const lead = u => outline(u, hb, s0, s1, gf, gr), G = up(0, 1)
  const wide = (u, v) => cabin(u, v)[0] / mix(hb, hr, v)
  const front = (p, u, v) => (Math.cos(u) > 0 ? box(wide(u, v) * hb, up(u, v), 0, G * 0.48, hb * 0.925, G * 0.45, 0.05) : 9)
  const rearGlass = (p, u, v) => (Math.cos(u) < 0 && !van ? box(wide(u, v) * hb, up(u, v), 0, G * 0.5, hb * 0.77, G * 0.38, 0.06) : 9)
  const lo = 0.06 * G, hi = 0.87 * G, mm = L
  const sideGlass = (() => {
    const A = x => (s0 + (c0 - s0) * x) * mm, bp = style.pillar * mm, rp = style.rear * mm, slope = van ? 0 : (style.roof[1] - style.base[1]) * mm
    const f = [[A(0.06) + 0.33, lo], [A(0.86) + 0.2, hi], [bp - 0.035, hi], [bp - 0.045, lo]], b = van ? null : [[bp + 0.045, lo], [bp + 0.035, hi], [rp - 0.12, hi], [rp + 0.02, lo + 0.03], [rp + 0.015, lo]]
    const q = van || k.body === 'sedan' ? null : [[rp + 0.07, lo + 0.06], [rp - 0.055, hi], [rp + 0.06, hi - 0.01], [rp + 0.24, lo + 0.08]]
    return (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v); return Math.min(poly(x, y, f, 0.015), b ? poly(x, y, b, 0.015) : 9, q ? poly(x, y, q, 0.012) : 9) }
  })()
  const band = (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v), A = (s0 + (c0 - s0) * (y / G)) * mm; return Math.max(A + 0.12 - x, x - (style.rear * mm + (van ? 0.02 : k.body === 'sedan' ? 0.05 : 0.2) - (y / G) * 0.1), y - hi - 0.02, lo - 0.02 - y) }
  const glass = (p, u, v) => Math.min(front(p, u, v), rearGlass(p, u, v), sideGlass(p, u, v))
  const seal = (p, u, v) => Math.min(front(p, u, v) - 0.018, rearGlass(p, u, v) - 0.018, band(p, u, v))
  sheet(kit, 'cabin', cabin, tg, vg, { cuts: [front, rearGlass, sideGlass, seal], round: true, flip: true, pick: (p, u, v) => (glass(p, u, v) < 0 ? 'glass' : seal(p, u, v) < 0 ? 'black' : 'paint') })
  const lid = (u, v) => {
    const p = cabin(u, 1), q = 1 - v, [, s] = outline(u, hr, c0, c1, gf, gr)
    return [p[0] * q, p[1] + 0.045 * (1 - Math.abs(q) ** 3) * smooth(c0, c0 + 0.09, s) * smooth(c1, c1 - 0.09, s), p[2]]
  }
  for (const [from, to] of [[0.0005, T], [T, 2 * T - 0.0005]]) sheet(kit, 'roof', lid, tg.filter(t => t >= from && t <= to).concat(to).filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { flip: true, pick: () => 'paint' })
  // Everything that is bolted on.
  for (const q of [-1, 1]) {
    const m = [q * (a + 0.075), yOf(belt(s0 + 0.06) + 0.07), zOf(s0 + 0.075)], cs = Math.cos(0.12), sn = Math.sin(0.12) * q, ax = [[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]]
    blob(kit, 'mirror', 'paint', m, [0.215, 0.135, 0.105], 3.4, D > 0.6 ? 14 : 8, ax); block(kit, 'mirror', 'chrome', [m[0], m[1], m[2] + 0.05], [0.165, 0.092, 0.008], 0.004, ax); block(kit, 'mirror', 'black', [q * (a - 0.055), m[1] - 0.05, m[2] - 0.005], [0.17, 0.03, 0.05], 0.012)
    block(kit, 'under', 'chrome', [q * 0.52, yOf(0.235), zOf(1) - 0.135], [0.095, 0.045, 0.1], 0.018)
  }
  const plate = (z, y, dir) => { block(kit, 'plate', 'plate', [0, yOf(y), z], [0.52, 0.112, 0.008], 0.003); block(kit, 'plate', 'eu', [dir * 0.243, yOf(y), z + dir * 0.0006], [0.032, 0.106, 0.0085], 0.002) }
  plate(shell(0.0005, vAt(0.0005, 0.475))[2] - 0.006, 0.475, -1); plate(shell(T, vAt(T, van ? 0.62 : 0.56))[2] + 0.008, van ? 0.62 : 0.56, 1)
  block(kit, 'under', 'under', [0, yOf(floor + 0.07), zOf(0.5)], [W - 0.42, 0.12, L - 0.5], 0.04)
  for (const w of wheelS) block(kit, 'under', 'under', [0, yOf(r), zOf(w)], [k.track - 0.2, 0.09, 0.09], 0.03)
  // Inside: seats, dashboard, wheel. Seen through the glass, not up close.
  const seat = (x, s, w = 0.48) => { const y = yOf(0.42), z = zOf(s), t = [[1, 0, 0], [0, 0.965, 0.26], [0, -0.26, 0.965]]; const n = D > 0.6 ? 10 : 6
    blob(kit, 'inside', 'cloth', [x, y + 0.06, z], [w, 0.19, 0.54], 5, n); blob(kit, 'inside', 'cloth', [x, y + 0.4, z + 0.31], [w, 0.66, 0.17], 4, n, t); blob(kit, 'inside', 'cloth', [x, y + 0.79, z + 0.41], [0.26, 0.18, 0.11], 3.5, n, t) }
  const row = style.pillar - 0.035
  seat(-0.37, row); seat(0.37, row); if (!van) for (const x of [-0.37, 0.37]) seat(x, Math.min(row + 0.2, style.rear - (k.body === 'sedan' ? 0.115 : 0.03)), 0.6)
  block(kit, 'inside', 'black', [0, yOf(0.86), zOf(s0 + 0.09)], [W - 0.34, 0.2, 0.42], 0.06); block(kit, 'inside', 'black', [0, yOf(0.5), zOf((s0 + row) / 2)], [0.22, 0.26, 0.9], 0.05); block(kit, 'inside', 'under', [0, yOf(0.3), zOf((s0 + style.rear) / 2)], [W - 0.3, 0.05, (style.rear - s0) * L], 0.02)
  const rim = kit.get('steering', 'black'), wheelAt = [-0.37, yOf(0.94), zOf(s0) + 0.62], tilt = 0.42
  for (let i = 0; i <= 28; i++) for (let j = 0; j <= 8; j++) { const g = (i / 28) * 2 * T, f = (j / 8) * 2 * T, R = 0.18 + 0.016 * Math.cos(f), x = R * Math.cos(g), y = R * Math.sin(g), z = 0.016 * Math.sin(f), n = [Math.cos(f) * Math.cos(g), Math.cos(f) * Math.sin(g), Math.sin(f)], rot = ([p, q, w]) => [p, q * Math.cos(tilt) + w * Math.sin(tilt), -q * Math.sin(tilt) + w * Math.cos(tilt)]; rim.vertex(rot([x, y, z]).map((c, m) => c + wheelAt[m]), rot(n)); if (i && j) { const b = i * 9 + j; rim.index.push(b - 10, b - 1, b, b - 10, b, b - 9) } }

  return { meshes: kit.list(), wheel: wheelModel(spec, detail), size: [W, H, L] }
}

/** One wheel, its axle along x and its outer face to +x. */
export function wheelModel(spec, detail = 1) {
  const kit = new Kit(), R = spec.tire.radius, w = spec.tire.width, rim = R - (spec.card.tyre.match(/\/(\d+)/)[1] / 100) * w, h = w / 2, steps = Math.round(64 * Math.max(0.4, detail))
  lathe(kit, 'tyre', 'rubber', [[rim - 0.004, -h * 0.82], [rim + 0.012, -h * 0.93], [mix(rim, R, 0.45), -h * 1.02], [R - 0.022, -h * 0.94], [R - 0.005, -h * 0.8], [R, -h * 0.62], [R, h * 0.62], [R - 0.005, h * 0.8], [R - 0.022, h * 0.94], [mix(rim, R, 0.45), h * 1.02], [rim + 0.012, h * 0.93], [rim - 0.004, h * 0.82]], steps)
  // Three grooves around the tread.
  for (const x of [-0.42, 0, 0.42]) lathe(kit, 'tyre', 'groove', [[R + 0.0006, x * h - 0.006], [R + 0.0006, x * h + 0.006]], steps)
  lathe(kit, 'rim', 'alloy', [[rim - 0.004, -h * 0.82], [rim - 0.03, -h * 0.6], [rim - 0.034, h * 0.5], [rim - 0.018, h * 0.74], [rim - 0.002, h * 0.84], [rim + 0.006, h * 0.86]], steps)
  // The barrel is seen from the inside too.
  lathe(kit, 'rim', 'alloy', [[rim + 0.006, h * 0.86], [rim - 0.008, h * 0.8], [rim - 0.026, h * 0.66], [rim - 0.04, h * 0.4], [rim - 0.038, -h * 0.8]], steps)
  const spokes = 5
  for (let i = 0; i < spokes; i++) for (const twin of [-1, 1]) {
    const g = (i / spokes) * 2 * Math.PI, mesh = kit.get('rim', 'alloy'), n = 8, rows = []
    for (let j = 0; j <= n; j++) {
      const t = j / n, q = mix(0.045, rim - 0.022, t), off = twin * mix(0.012, 0.052, t), half = mix(0.015, 0.0115, t), face = h * (0.52 + 0.2 * t - 0.1 * Math.sin(t * Math.PI)), back = face - 0.035
      const at = (r2, o, x) => { const c = Math.cos(g), s = Math.sin(g); return [x, r2 * c - o * s, r2 * s + o * c] }
      const c = Math.cos(g), s = Math.sin(g)
      rows.push([[at(q, off - half, back), [0, s, -c]], [at(q, off - half, face - 0.005), [0.3, s, -c]], [at(q, off - half + 0.005, face), [1, 0, 0]], [at(q, off + half - 0.005, face), [1, 0, 0]], [at(q, off + half, face - 0.005), [0.3, -s, c]], [at(q, off + half, back), [0, -s, c]]].map(([p, m]) => mesh.vertex(p, norm(m))))
    }
    for (let j = 0; j < n; j++) for (let q = 0; q < 5; q++) { const [A, B, C, E] = [rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], rows[j][q + 1]]; mesh.index.push(A, B, C, A, C, E) }
  }
  lathe(kit, 'rim', 'alloy', [[0.062, h * 0.3], [0.062, h * 0.5], [0.05, h * 0.57], [0.03, h * 0.58]], 24); lathe(kit, 'rim', 'black', [[0.03, h * 0.585], [0.0, h * 0.6]], 20)
  lathe(kit, 'brake', 'disc', [[0.06, h * 0.05], [0.06, h * 0.16], [rim * 0.74, h * 0.16], [rim * 0.74, h * 0.05]], Math.round(steps * 0.6))
  return kit.list()
}
