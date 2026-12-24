// Small tools for building smooth meshes: a grid over a surface, cut cleanly along drawn outlines.
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** A curve through points [x, y] without overshoot. */
export function line(points) {
  const n = points.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]))
  return x => {
    if (x <= points[0][0]) return points[0][1]
    if (x >= points[n - 1][0]) return points[n - 1][1]
    let i = 0
    while (x > points[i + 1][0]) i++
    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}
/** Distance to a rounded box, negative inside. */
export const box = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r }
/** Distance to a polygon with rounded corners, negative inside. */
export function poly(x, y, p, r = 0) {
  let d = Infinity, s = 1
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s
  }
  return s * Math.sqrt(d) - r
}

export class Mesh {
  constructor(name, material) { this.name = name; this.material = material; this.position = []; this.normal = []; this.index = [] }
  vertex(p, n) { this.position.push(p[0], p[1], p[2]); this.normal.push(n[0], n[1], n[2]); return this.position.length / 3 - 1 }
  get triangles() { return this.index.length / 3 }
}
export class Kit {
  constructor() { this.meshes = new Map() }
  get(name, material) { const k = name + '/' + material; if (!this.meshes.has(k)) this.meshes.set(k, new Mesh(name, material)); return this.meshes.get(k) }
  list() { return [...this.meshes.values()].filter(m => m.index.length) }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export { cross as cross3, sub as sub3 }

/**
 * A grid over S(u, v), which returns [x, y, z]. us and vs are the grid lines. cuts are functions
 * (point, u, v) => distance in metres. Triangles are split along them, so edges are clean on any
 * grid. pick(point, u, v) names the material of a face or returns null to leave a hole.
 */
export function sheet(kit, name, S, us, vs, { cuts = [], pick, flip = false, round = false, lift = 0 }) {
  const nu = us.length, nv = vs.length, P = [], UV = [], step = (l, i) => l[Math.min(i + 1, l.length - 1)] - l[Math.max(i - 1, 0)], E = []
  const point = (u, v, eu, ev) => { UV.push([u, v]); E.push([eu, ev]); return P.push(S(u, v)) - 1 }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) point(us[i], vs[j], step(us, i) * 0.12, step(vs, j) * 0.12)
  let tris = []
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + nv; tris.push([a, b, b + 1], [a, b + 1, a + 1]) }
  for (const cut of cuts) {
    const D = [], at = k => (D[k] ??= (d => (Math.abs(d) < 2e-5 ? 0 : d))(cut(P[k], ...UV[k]))), made = new Map(), next = []
    const middle = (a, b) => {
      if (a > b) [a, b] = [b, a]
      const key = a * 1e6 + b
      if (made.has(key)) return made.get(key)
      let lo = 0, hi = 1, dl = at(a), dh = at(b), t = 0.5
      const [A, B] = [UV[a], UV[b]], go = t => [mix(A[0], B[0], t), mix(A[1], B[1], t)]
      for (let k = 0; k < 5; k++) { t = clampHalf(dl / (dl - dh)) * (hi - lo) + lo; const [u, v] = go(t), d = cut(S(u, v), u, v); if (Math.abs(d) < 1e-4) break; if (d < 0 === dl < 0) { lo = t; dl = d } else { hi = t; dh = d } }
      const k = point(...go(t), E[a][0], E[a][1])
      D[k] = 0; made.set(key, k)
      return k
    }
    for (const t of tris) {
      const d = t.map(at), low = d.filter(x => x < 0).length, high = d.filter(x => x > 0).length
      if (!low || !high) { next.push(t); continue }
      // Turn the triangle until the corner that stands alone comes first.
      const lone = low === 1 && high === 2 ? d.findIndex(x => x < 0) : high === 1 && low === 2 ? d.findIndex(x => x > 0) : d.findIndex(x => x === 0), [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]]
      if (low + high === 2) { const m = middle(b, c); next.push([a, b, m], [a, m, c]) } else { const m = middle(a, b), n = middle(a, c); next.push([a, m, n], [m, b, c], [m, c, n]) }
    }
    tris = next
  }
  const last = [us[nu - 1], vs[nv - 1]], normalAt = k => {
    const [u, v] = UV[k], [eu, ev] = E[k], lo = round ? -Infinity : us[0], hi = round ? Infinity : last[0]
    const n = norm(cross(sub(S(Math.min(u + eu, hi), v), S(Math.max(u - eu, lo), v)), sub(S(u, Math.min(v + ev, last[1])), S(u, Math.max(v - ev, vs[0])))))
    return flip ? n.map(x => -x) : n
  }
  const N = [], maps = new Map(), put = (mesh, k) => {
    let m = maps.get(mesh)
    if (!m) maps.set(mesh, (m = new Map()))
    if (!m.has(k)) { const n = (N[k] ??= normalAt(k)); m.set(k, mesh.vertex(lift ? P[k].map((x, q) => x + n[q] * lift) : P[k], n)) }
    return m.get(k)
  }
  for (const [a, b, c] of tris) {
    const u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3, v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3, m = pick(S(u, v), u, v)
    if (!m || Math.hypot(...cross(sub(P[b], P[a]), sub(P[c], P[a]))) < 1e-9) continue
    const mesh = kit.get(name, m), t = [put(mesh, a), put(mesh, b), put(mesh, c)]
    mesh.index.push(...(flip ? [t[0], t[2], t[1]] : t))
  }
}
const clampHalf = t => (t > 0.05 && t < 0.95 ? t : 0.5)
/** A strip along a path on a surface, for gaps between panels and for trim. */
export function ribbon(kit, name, material, path, normals, width, lift = 0.0015) {
  const mesh = kit.get(name, material), ids = []
  path.forEach((p, i) => {
    const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), n = norm(normals[i]), s = norm(cross(t, n)), h = width / 2
    ids.push([mesh.vertex(p.map((x, q) => x + s[q] * h + n[q] * lift), n), mesh.vertex(p.map((x, q) => x - s[q] * h + n[q] * lift), n)])
  })
  for (let i = 0; i < ids.length - 1; i++) mesh.index.push(ids[i][0], ids[i + 1][0], ids[i][1], ids[i + 1][0], ids[i + 1][1], ids[i][1])
}
/** Turns a profile [[radius, along], ...] around the x axis. */
export function lathe(kit, name, material, profile, steps, at = [0, 0, 0], side = 1) {
  const mesh = kit.get(name, material), n = profile.length, rows = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), row = []
    for (let j = 0; j < n; j++) {
      const p = profile[Math.max(j - 1, 0)], q = profile[Math.min(j + 1, n - 1)], tr = q[0] - p[0], tx = q[1] - p[1], l = Math.hypot(tr, tx) || 1
      row.push(mesh.vertex([at[0] + side * profile[j][1], at[1] + profile[j][0] * c, at[2] + profile[j][0] * s], [side * (-tr / l), (tx / l) * c, (tx / l) * s]))
    }
    rows.push(row)
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < n - 1; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) }
}
/** A box with bevelled edges. axes are three [x, y, z] directions, default the usual ones. */
export function block(kit, name, material, at, size, bevel = 0.01, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name, material), h = size.map(s => s / 2), e = Math.min(bevel, ...h.map(x => x * 0.9))
  const at3 = (l, n) => mesh.vertex([0, 1, 2].map(q => at[q] + axes[0][q] * l[0] + axes[1][q] * l[1] + axes[2][q] * l[2]), norm([0, 1, 2].map(q => axes[0][q] * n[0] + axes[1][q] * n[1] + axes[2][q] * n[2])))
  const corner = {}
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) for (const q of [0, 1, 2]) {
    const s = [a, b, c], l = s.map((x, i) => x * (i === q ? h[i] : h[i] - e)), n = s.map((x, i) => (i === q ? x : x * 0.25))
    corner[[a, b, c, q]] = at3(l, n)
  }
  const tri = (p, q, r) => mesh.index.push(p, q, r), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d) }
  for (const q of [0, 1, 2]) for (const s of [-1, 1]) {
    const i = (q + 1) % 3, j = (q + 2) % 3, k = (x, y) => { const v = []; v[q] = s; v[i] = x; v[j] = y; return corner[[...v, q]] }
    s > 0 ? quad(k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)) : quad(k(-1, -1), k(-1, 1), k(1, 1), k(1, -1))
    // Edges between this face and the next one.
    for (const t of [-1, 1]) { const m = (z, w) => { const v = []; v[q] = s; v[i] = t; v[j] = z; return corner[[...v, w]] }; s * t > 0 ? quad(m(-1, q), m(-1, i), m(1, i), m(1, q)) : quad(m(-1, q), m(1, q), m(1, i), m(-1, i)) }
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) { const [x, y, z] = [0, 1, 2].map(q => corner[[a, b, c, q]]); a * b * c > 0 ? tri(x, y, z) : tri(x, z, y) }
}
/** A box with fully rounded sides. power 2 is an egg, 6 almost a box. */
export function blob(kit, name, material, at, size, power = 4, steps = 14, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name, material), rows = [], h = size.map(s => s / 2)
  for (let i = 0; i <= steps; i++) {
    const row = [], f = (i / steps) * Math.PI
    for (let j = 0; j <= steps * 2; j++) {
      const g = (j / (steps * 2)) * 2 * Math.PI, d = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)], q = d.reduce((s, x) => s + Math.abs(x) ** power, 0) ** (-1 / power)
      const l = d.map((x, k) => x * q * h[k]), n = d.map((x, k) => (Math.sign(x) * Math.abs(x * q) ** (power - 1)) / h[k])
      row.push(mesh.vertex([0, 1, 2].map(k => at[k] + axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]), norm([0, 1, 2].map(k => axes[0][k] * n[0] + axes[1][k] * n[1] + axes[2][k] * n[2]))))
    }
    rows.push(row)
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < steps * 2; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(a, c, b, a, d, c) }
}
