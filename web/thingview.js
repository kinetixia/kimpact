// Draws the things of kimpact with three.js: crates with boards, bricks, glass, barrels, and every
// piece they break into. Textures are painted here, so nothing has to be loaded.
import { V, add } from './vec.js'

const KIND = {
  Wood: 'wood', WoodPlanks: 'wood', Glass: 'glass', Ice: 'ice', Glacier: 'ice', Brick: 'brick', Metal: 'metal', DiamondPlate: 'metal', CorrodedMetal: 'rust', Aluminum: 'metal', Foil: 'metal', Cardboard: 'card', Rubber: 'rubber', Plastic: 'plastic', SmoothPlastic: 'plastic', Ceramic: 'ceramic', Fabric: 'cloth', Foam: 'cloth', Cork: 'card'
}
const TINT = { wood: '#c39a66', glass: '#cfe3df', ice: '#dcecf2', brick: '#a4553c', metal: '#8d9296', rust: '#8a5a3c', card: '#b98f5f', rubber: '#1f2022', plastic: '#c8cbc9', ceramic: '#ebe8e0', cloth: '#a39c8c', stone: '#a8a59d' }

function painter() {
  let s = 11
  const rnd = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + ((s - 1) / 2147483646) * (b - a) }
  const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c }
  const speck = (g, w, h, n, lo, hi, size, a = 0.35) => { for (let i = 0; i < n; i++) { const v = Math.floor(rnd(lo, hi)); g.fillStyle = `rgba(${v},${v},${v},${rnd(0.08, a)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(0.7, size), rnd(0.7, size)) } }
  return {
    // The grain runs along u.
    wood: () => sheet(1024, 512, (g, w, h) => {
      g.fillStyle = '#e6e0d6'; g.fillRect(0, 0, w, h)
      const knots = Array.from({ length: 5 }, () => [rnd(0, w), rnd(0, h), rnd(9, 20)])
      for (let y = 0; y < h; y += 1.6) {
        const dark = rnd(); g.strokeStyle = dark > 0.86 ? `rgba(86,58,32,${rnd(0.3, 0.6)})` : `rgba(${dark > 0.5 ? '120,88,56' : '255,250,240'},${rnd(0.05, 0.3)})`; g.lineWidth = rnd(0.5, 2)
        const p = rnd(0, 6.3); g.beginPath()
        for (let x = 0; x <= w; x += 16) { let q = y + 3.5 * Math.sin((x / w) * 6.283 + p * 0.2) + 1.4 * Math.sin((x / w) * 12.566 + p); for (const [kx, ky, r] of knots) { const d = Math.hypot((x - kx) / 2.6, y - ky); if (d < r * 3) q += ((y > ky ? 1 : -1) * (r * 3 - d)) / 3.2 } x ? g.lineTo(x, q) : g.moveTo(x, q) }
        g.stroke()
      }
      for (const [x, y, r] of knots) { const f = g.createRadialGradient(x, y, 1, x, y, r); f.addColorStop(0, 'rgba(64,38,20,.95)'); f.addColorStop(0.55, 'rgba(110,72,42,.75)'); f.addColorStop(1, 'rgba(120,84,52,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r * 1.35, r * 0.85, 0, 0, 7); g.fill() }
    }),
    brick: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#dcd6d2'; g.fillRect(0, 0, w, h); speck(g, w, h, 16000, 90, 255, 4, 0.3); speck(g, w, h, 260, 40, 90, 7, 0.6) }),
    wall: () => sheet(1000, 1040, (g, w, h) => {
      g.fillStyle = '#c9c3b8'; g.fillRect(0, 0, w, h)
      for (let r = 0; r < 13; r++) for (let i = -1; i < 4; i++) { const x = i * 250 + (r % 2) * 125 + 5, y = r * 80 + 5, v = rnd(0.72, 1.02); g.fillStyle = `rgb(${176 * v},${94 * v},${70 * v})`; for (const o of [0, w]) g.fillRect(x + o, y, 240, 70) }
      speck(g, w, h, 40000, 40, 235, 3.5, 0.28)
    }),
    stone: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#dedcd8'; g.fillRect(0, 0, w, h); speck(g, w, h, 26000, 90, 255, 3.2, 0.32); speck(g, w, h, 160, 50, 110, 5, 0.6) }),
    metal: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = Math.floor(rnd(150, 255)); g.fillStyle = `rgba(${v},${v},${v},.16)`; g.fillRect(rnd(-60, w), rnd(0, h), rnd(20, 160), 1) } speck(g, w, h, 500, 90, 160, 3, 0.4) }),
    rust: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#d8c8bc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 130; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(12, 70), f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${rnd(90, 170)},${rnd(50, 80)},30,.5)`); f.addColorStop(1, 'rgba(120,60,30,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2) } speck(g, w, h, 14000, 50, 220, 3, 0.3) }),
    card: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#e4dfd6'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 7) { g.fillStyle = 'rgba(120,90,60,.10)'; g.fillRect(0, y, w, 3) } speck(g, w, h, 9000, 90, 250, 3, 0.22) })
  }
}

const put = (T, tris) => {
  const g = new T.BufferGeometry()
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (tris[name].length) g.setAttribute(name, new T.Float32BufferAttribute(tris[name], n))
  return g
}
const fresh = () => ({ position: [], normal: [], uv: [], color: [] })
const AX = ['x', 'y', 'z']
/** Lays the texture on by the direction of the face, one metre to a tile, grain along `grain`. */
const lay = (t, pts, n, tone = 1, grain = 'x', off = 0) => {
  const top = AX.reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a)), rest = AX.filter(a => a !== top), u = rest.includes(grain) ? grain : rest[0], v = rest.find(a => a !== u)
  for (const p of pts) { t.position.push(p.x, p.y, p.z); t.normal.push(n.x, n.y, n.z); t.uv.push(p[u] + off, p[v] * 2 + off * 0.37); t.color.push(tone, tone, tone) }
}
/** A board: a box with a small bevel, which is what catches the light. */
const board = (t, c, s, tone, off, bevel = 0.004) => {
  const h = V(s.x / 2, s.y / 2, s.z / 2), b = Math.min(bevel, h.x * 0.6, h.y * 0.6, h.z * 0.6), long = AX.reduce((a, q) => (s[q] > s[a] ? q : a))
  const quad = (pts, n) => { const l = Math.hypot(n.x, n.y, n.z), m = V(n.x / l, n.y / l, n.z / l), e = (a, q) => V(a.x - q.x, a.y - q.y, a.z - q.z), p = pts.map(q => add(c, q)), u = e(p[1], p[0]), w = e(p[2], p[0]), k = (u.y * w.z - u.z * w.y) * m.x + (u.z * w.x - u.x * w.z) * m.y + (u.x * w.y - u.y * w.x) * m.z, o = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; lay(t, o.map(i => p[i]), m, tone, long, off) }
  AX.forEach((a, i) => {
    const u = AX[(i + 1) % 3], v = AX[(i + 2) % 3], at = (x, y, z) => { const p = V(); p[a] = x; p[u] = y; p[v] = z; return p }
    for (const q of [-1, 1]) {
      const n = V(); n[a] = q
      quad([at(q * h[a], -h[u] + b, -h[v] + b), at(q * h[a], h[u] - b, -h[v] + b), at(q * h[a], h[u] - b, h[v] - b), at(q * h[a], -h[u] + b, h[v] - b)], n)
      for (const r of [-1, 1]) { const m = V(); m[a] = q; m[u] = r; quad([at(q * h[a], r * (h[u] - b), -h[v] + b), at(q * h[a], r * (h[u] - b), h[v] - b), at(q * (h[a] - b), r * h[u], h[v] - b), at(q * (h[a] - b), r * h[u], -h[v] + b)], m) }
    }
  })
}
const crate = (T, s) => {
  const t = fresh(), w = Math.min(s.x, s.y, s.z), rail = w * 0.13, thick = Math.max(0.012, w * 0.035)
  let k = 0
  const tone = () => { k++; return 0.8 + 0.22 * (((k * 73) % 17) / 17) }, piece = (c, z) => board(t, c, z, tone(), (k * 0.61) % 7)
  AX.forEach((a, i) => {
    const u = AX[(i + 1) % 3], v = AX[(i + 2) % 3], run = a === 'y' ? 'x' : u === 'y' ? v : u, across = run === u ? v : u, n = Math.max(3, Math.round((s[across] - 2 * rail) / 0.11))
    for (const q of [-1, 1]) {
      const size = V(), at = V(), wide = (s[across] - rail) / n
      size[a] = thick; size[run] = s[run] - rail; size[across] = wide - 0.004; at[a] = q * (s[a] / 2 - thick * 1.5)
      for (let j = 0; j < n; j++) { at[across] = (j - (n - 1) / 2) * wide; piece(V(at.x, at.y, at.z), V(size.x, size.y, size.z)) }
      // The frame around the boards.
      for (const [x, y, full] of [[run, across, true], [across, run, false]]) for (const e of [-1, 1]) { const z = V(), p = V(); z[a] = thick; z[x] = s[x] - (full ? 0 : 2 * rail); z[y] = rail; p[a] = q * (s[a] / 2 - thick / 2); p[y] = e * (s[y] / 2 - rail / 2); piece(p, z) }
    }
  })
  return put(T, t)
}
const tidyUv = (g, s, shape) => { const uv = g.attributes.uv, round = Math.PI * s.x; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * s.y, uv.getX(i) * round); g.setAttribute('color', g.attributes.position.clone()); g.attributes.color.array.fill(1); return g }
const barrel = (T, s, wood) => {
  const r = s.x / 2, h = s.y / 2, p = []
  if (wood) for (let i = 0; i <= 60; i++) { const y = -1 + i / 30; p.push([r * (0.84 + 0.16 * (1 - y * y)), y * h]) }
  else for (const [x, y] of [[0.955, -1], [1, -1], [1, -0.97], [0.955, -0.96], [0.955, -0.38], [1, -0.355], [1, -0.32], [0.955, -0.295], [0.955, 0.295], [1, 0.32], [1, 0.355], [0.955, 0.38], [0.955, 0.96], [1, 0.97], [1, 1], [0.955, 1]]) p.push([r * x, h * y])
  const lid = 0.94, points = [[0.0001, -h * lid], [p[0][0] * 0.95, -h * lid], [p[0][0] * 0.95, -h], ...p, [p[p.length - 1][0] * 0.95, h], [p[p.length - 1][0] * 0.95, h * lid], [0.0001, h * lid]].map(q => new T.Vector2(...q))
  const g = new T.LatheGeometry(points, 40).toNonIndexed(); if (!wood) g.computeVertexNormals()
  tidyUv(g, s)
  // Iron hoops, and gaps between the staves.
  if (wood) { const a = g.attributes.position, c = g.attributes.color; for (let i = 0; i < a.count; i++) { const y = Math.abs(a.getY(i) / h), hoop = (y > 0.52 && y < 0.62) || (y > 0.84 && y < 0.94), v = hoop ? 0.2 : 1; if (Math.hypot(a.getX(i), a.getZ(i)) > r * 0.8) c.setXYZ(i, v, hoop ? v * 1.25 : v, hoop ? v * 1.8 : v) } }
  return g
}

export class ThingViews {
  /** scene: where to draw. physics: a Kimpact. Call update() once a frame. */
  constructor(look, scene, physics) { Object.assign(this, { look, T: look.T, scene, physics, shown: new Map(), shapes: new Map(), paints: new Map() }) }
  material(name, color, big) {
    const T = this.T, kind = KIND[name] ?? 'stone', key = kind + (color ?? '') + (kind === 'brick' && big ? 'wall' : '')
    if (!this.paints.has(key)) {
      this.painter ??= painter(); this.sheets ??= new Map()
      const paint = { wood: 'wood', brick: big ? 'wall' : 'brick', stone: 'stone', metal: 'metal', rust: 'rust', card: 'card' }[kind], tint = color ?? (paint === 'wall' ? '#ffffff' : TINT[kind])
      if (paint && !this.sheets.has(paint)) { const m = new T.CanvasTexture(this.painter[paint]()); m.wrapS = m.wrapT = T.RepeatWrapping; m.anisotropy = 8; m.colorSpace = T.SRGBColorSpace; if (paint === 'wall') m.repeat.set(1, 0.5 / 1.04); this.sheets.set(paint, m) }
      const map = paint ? this.sheets.get(paint) : null, S = o => new T.MeshStandardMaterial({ map, color: tint, vertexColors: true, ...o }), P = o => new T.MeshPhysicalMaterial({ color: tint, vertexColors: true, ...o })
      this.paints.set(key, kind === 'glass' ? P({ roughness: 0.03, transparent: true, opacity: 0.26, side: T.DoubleSide, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false }) : kind === 'ice' ? P({ roughness: 0.16, transparent: true, opacity: 0.72, envMapIntensity: 1.3 })
        : kind === 'metal' ? S({ metalness: 0.85, roughness: 0.38 }) : kind === 'rust' ? S({ metalness: 0.35, roughness: 0.7, bumpMap: map, bumpScale: 0.6 }) : kind === 'plastic' ? P({ roughness: 0.35, clearcoat: 0.3 }) : kind === 'ceramic' ? P({ roughness: 0.12, clearcoat: 1 }) : kind === 'rubber' ? S({ roughness: 0.85 }) : S({ roughness: kind === 'wood' ? 0.78 : 0.94, bumpMap: map, bumpScale: kind === 'wood' ? 0.7 : 1.2 }))
    }
    return this.paints.get(key)
  }
  geometry(t) {
    const T = this.T, s = t.size
    if (t.piece) {
      const g = fresh(), long = t.piece.long ?? 'x', c = t.piece.centre
      for (const f of t.piece.faces) {
        const u = [f[1].x - f[0].x, f[1].y - f[0].y, f[1].z - f[0].z]; let n = V()
        for (let i = 1; i + 1 < f.length; i++) { const a = V(f[i].x - f[0].x, f[i].y - f[0].y, f[i].z - f[0].z), b = V(f[i + 1].x - f[0].x, f[i + 1].y - f[0].y, f[i + 1].z - f[0].z); n = add(n, V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)) }
        const l = Math.hypot(n.x, n.y, n.z), out = n.x * f[0].x + n.y * f[0].y + n.z * f[0].z > 0 ? 1 : -1
        if (!(l > 1e-9) || !u) continue
        n = V((out * n.x) / l, (out * n.y) / l, (out * n.z) / l)
        const at = t.size0 ? AX.some(a => Math.abs(Math.abs(f[0][a] + c[a]) - t.size0[a] / 2) < 1e-4 && Math.abs(n[a]) > 0.99) : true
        for (let i = 1; i + 1 < f.length; i++) { const tri = out > 0 ? [f[0], f[i], f[i + 1]] : [f[0], f[i + 1], f[i]], from = g.position.length; lay(g, tri.map(p => add(p, c)), n, at ? 1 : 0.86, long); for (let k = from; k < g.position.length; k += 3) { g.position[k] -= c.x; g.position[k + 1] -= c.y; g.position[k + 2] -= c.z } }
      }
      return put(T, g)
    }
    const kind = KIND[t.material] ?? 'stone', key = [t.shape, s.x, s.y, s.z, kind, t.fill < 0.6].join()
    if (!this.shapes.has(key)) {
      let g
      if (t.shape === 'ball') g = tidyUv(new T.SphereGeometry(s.x / 2, 32, 20), V(s.x, Math.PI * s.x / 2, s.x))
      else if (t.shape === 'cylinder') g = t.fill < 0.6 && ['wood', 'metal', 'rust', 'plastic'].includes(kind) ? barrel(T, s, kind === 'wood') : tidyUv(new T.CylinderGeometry(s.x / 2, s.x / 2, s.y, 32), s)
      else if (kind === 'wood' && t.fill < 0.6) g = crate(T, s)
      else { const b = fresh(); board(b, V(), s, 1, (this.shapes.size * 0.37) % 5, kind === 'glass' ? 0.0005 : Math.min(0.006, Math.min(s.x, s.y, s.z) * 0.08)); g = put(T, b) }
      this.shapes.set(key, g)
    }
    return this.shapes.get(key)
  }
  update() {
    const { shown, scene, physics } = this
    for (const t of physics.things.list.values()) {
      let o = shown.get(t)
      if (!o) {
        if (t.hidden) continue
        const whole = t.size0 ?? t.size
        o = new this.T.Mesh(this.geometry(t), this.material(t.material, t.color, Math.max(whole.x, whole.y, whole.z) > 0.6)); o.castShadow = KIND[t.material] !== 'glass'; o.receiveShadow = true
        scene.add(o); shown.set(t, o)
      } else if (t.fixed || (t.body.isSleeping() && o.userData.still)) continue
      o.userData.still = t.body.isSleeping()
      const p = t.shown?.position ?? t.body.translation(), q = t.shown?.rotation ?? t.body.rotation()
      o.position.set(p.x, p.y, p.z); o.quaternion.set(q.x, q.y, q.z, q.w)
    }
    for (const [t, o] of shown) if (!physics.things.list.has(t.collider.handle) || physics.things.list.get(t.collider.handle) !== t) { scene.remove(o); if (t.piece) o.geometry.dispose(); shown.delete(t) }
  }
}
