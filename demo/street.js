// A street to crash in: houses, kerbs, lamps. Everything is drawn here, nothing is loaded.
export function buildStreet(T, R, world, cs, scene, sky) {
  let seed = 7
  const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a) }, pick = l => l[Math.floor(rnd(0, l.length))]
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c }
  const texture = (c, sx, sy, color = true) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(sx, sy); t.anisotropy = 8; if (color) t.colorSpace = T.SRGBColorSpace; return t }
  const grain = (g, w, h, n, lo, hi, size) => { for (let i = 0; i < n; i++) { const v = Math.floor(rnd(lo, hi)); g.fillStyle = `rgba(${v},${v},${v},${rnd(0.15, 0.5)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(0.6, size), rnd(0.6, size)) } }
  /** Height drawn in grey becomes bumps. */
  const bumps = (c, strong) => {
    const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, out = canvas(w, h, g => { const d = g.createImageData(w, h), at = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * strong, dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strong, l = Math.hypot(dx, dy, 1); d.data[i] = 128 + (127 * dx) / l; d.data[i + 1] = 128 + (127 * dy) / l; d.data[i + 2] = 128 + 127 / l; d.data[i + 3] = 255 } g.putImageData(d, 0, 0) })
    return out
  }
  const asphalt = canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5d5b58'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 60; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(60, 220), f = g.createRadialGradient(x, y, 0, x, y, r), v = pick([40, 110]); f.addColorStop(0, `rgba(${v},${v},${v + 2},.10)`); f.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = f; g.fillRect(0, 0, w, h) }
    grain(g, w, h, 60000, 50, 150, 2.6)
    g.strokeStyle = 'rgba(28,28,30,.75)'
    for (let i = 0; i < 7; i++) { let x = rnd(0, w), y = rnd(0, h), a = rnd(0, 6.3); g.lineWidth = rnd(1, 2.6); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 40; k++) { a += rnd(-0.5, 0.5); x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y) } g.stroke() }
  })
  const slabs = canvas(512, 512, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const v = 142 + rnd(-13, 13); g.fillStyle = `rgb(${v},${v - 1},${v - 5})`; g.fillRect(x * 128 + (y % 2) * 64, y * 64, 128, 64); g.fillRect(x * 128 + (y % 2) * 64 - 512, y * 64, 128, 64) } grain(g, w, h, 22000, 90, 190, 1.8); g.strokeStyle = '#4e4d4a'; g.lineWidth = 3; for (let y = 0; y < 8; y++) { g.beginPath(); g.moveTo(0, y * 64); g.lineTo(w, y * 64); for (let x = 0; x < 5; x++) { g.moveTo(x * 128 + (y % 2) * 64, y * 64); g.lineTo(x * 128 + (y % 2) * 64, y * 64 + 64) } g.stroke() } })
  const plaster = canvas(512, 512, (g, w, h) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = rnd(0, w); const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(90,85,78,.0)'); f.addColorStop(rnd(0.3, 0.8), `rgba(90,85,78,${rnd(0.02, 0.08)})`); f.addColorStop(1, 'rgba(90,85,78,0)'); g.fillStyle = f; g.fillRect(x, 0, rnd(3, 26), h) } grain(g, w, h, 26000, 170, 255, 2) })
  const S = o => new T.MeshStandardMaterial(o), an = bumps(asphalt, 1.6), sn = bumps(slabs, 2.2), pn = bumps(plaster, 1.2)
  const solid = (x, y, z, w, h, d, surface, extra = {}) => cs.describe(world.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)), { surface, ...extra })
  const mesh = (g, m, x, y, z, cast = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o }
  const plane = (w, d, m, x, y, z) => { const o = mesh(new T.PlaneGeometry(w, d), m, x, y, z, false); o.rotation.x = -Math.PI / 2; return o }
  const flat = (c, n, sx, sy, rough = 0.93, color = '#ffffff') => S({ map: texture(c, sx, sy), normalMap: texture(n, sx, sy, false), roughness: rough, color })

  // Ground. The street runs along z, a yard lies at its far end.
  // With a dock in the yard, four metres deep.
  const dock = { x0: 24, x1: 50, z0: -272, z1: -238 }
  solid(-213, -2.5, 0, 474, 5, 900, 'Asphalt'); solid(250, -2.5, 0, 400, 5, 900, 'Asphalt')
  solid(37, -2.5, (dock.z1 + 450) / 2, 26, 5, 450 - dock.z1, 'Asphalt'); solid(37, -2.5, (dock.z0 - 450) / 2, 26, 5, 450 + dock.z0, 'Asphalt'); solid(37, -5, -255, 26, 2, 34, 'Mud')
  const holed = (w, d, cz, m, y, tile) => {
    const s = new T.Shape(), h = new T.Path(), hole = [[dock.x0, dock.z0], [dock.x1, dock.z0], [dock.x1, dock.z1], [dock.x0, dock.z1]]
    s.moveTo(-w / 2, -d / 2).lineTo(w / 2, -d / 2).lineTo(w / 2, d / 2).lineTo(-w / 2, d / 2)
    hole.forEach(([x, z], i) => h[i ? 'lineTo' : 'moveTo'](x, cz - z)); s.holes.push(h)
    const g = new T.ShapeGeometry(s), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile + 0.5, uv.getY(i) / tile + 0.5)
    const o = mesh(g, m, 0, y, cz, false); o.rotation.x = -Math.PI / 2; return o
  }
  plane(12, 260, flat(asphalt, an, 2, 43), 0, 0, -60); holed(120, 90, -234.9, flat(asphalt, an, 1, 1, 0.93, '#e6e6e8'), -0.002, 6); holed(900, 900, 0, S({ color: '#6f6d66', roughness: 1 }), -0.05, 900)
  const white = S({ color: '#d2d2cd', roughness: 0.75 })
  for (let z = 60; z > -185; z -= 9) plane(0.13, 4, white, 0, 0.006, z)
  for (const z of [-38, -128]) for (let x = -5; x <= 5; x += 1.25) plane(0.6, 3.6, white, x, 0.007, z)
  for (let i = -6; i <= 6; i++) plane(0.1, 5, white, i * 2.6, 0.004, -262)
  const walk = flat(slabs, sn, 2.4, 128), kerb = S({ color: '#8d8b86', roughness: 0.9 })
  for (const q of [-1, 1]) { mesh(new T.BoxGeometry(4, 0.13, 260), walk, q * 8.15, 0.065, -60, false); mesh(new T.BoxGeometry(0.18, 0.135, 260), kerb, q * 6.09, 0.0675, -60, false); solid(q * 8.08, 0.065, -60, 4.16, 0.13, 260, 'Concrete') }

  // Houses: plaster, window frames, glass, ledges and shops.
  const glass = new T.MeshPhysicalMaterial({ color: '#232c31', roughness: 0.06, metalness: 0.35, envMapIntensity: 1.5 }), lists = {}, put = (k, x, y, z, sx, sy, sz) => (lists[k] ??= []).push([x, y, z, sx, sy, sz])
  const walls = ['#c9b48d', '#b98d6d', '#d3cdbf', '#9fa89a', '#c7a07f', '#b7b0a4', '#d9c9a2', '#a4867a', '#8f9aa1']
  for (const q of [-1, 1]) for (let z = 66; z > -188;) {
    const n = Math.round(rnd(4, 7)), bay = rnd(2.35, 2.75), w = n * bay + 0.8, floors = Math.round(rnd(3, 5)), high = 3.9 + floors * 3.15, mid = z - w / 2, face = q * 10.15, m = S({ map: texture(plaster, w / 5, high / 5), normalMap: texture(pn, w / 5, high / 5, false), roughness: 0.95, color: pick(walls) })
    mesh(new T.BoxGeometry(11, high, w), m, face + q * 5.5, high / 2, mid); solid(face + q * 5.5, high / 2, mid, 11, high, w, 'Brick')
    put('ledge', face - q * 0.13, high - 0.12, mid, 0.62, 0.24, w + 0.1); put('ledge', face - q * 0.05, high - 0.42, mid, 0.34, 0.2, w); put('ledge', face - q * 0.05, 3.62, mid, 0.26, 0.2, w); put('plinth', face - q * 0.02, 0.35, mid, 0.14, 0.7, w); put('roof', face + q * 5.5, high + 0.35, mid, 9.6, 0.7, w - 0.3)
    put('pipe', face - q * 0.09, high / 2, z - 0.18, 0.11, high, 0.11)
    const door = Math.floor(rnd(1, n - 1)), tall = rnd() > 0.5
    for (let i = 0; i < n; i++) {
      const at = z - 0.4 - bay * (i + 0.5)
      if (i === door) { put('door', face - q * 0.015, 1.45, at, 0.12, 2.75, 1.25); put('ledge', face - q * 0.08, 2.92, at, 0.3, 0.16, 1.6); put('glass', face - q * 0.05, 2.52, at, 0.1, 0.5, 1.1) }
      else { put('frame', face - q * 0.005, 1.85, at, 0.12, 2.45, bay - 0.42); put('glass', face - q * 0.02, 1.85, at, 0.12, 2.25, bay - 0.62); put('ledge', face - q * 0.05, 0.6, at, 0.24, 0.07, bay - 0.36) }
      for (let f = 0; f < floors; f++) {
        const y = 3.9 + f * 3.15 + 1.5, h = tall ? 1.95 : 1.65, wide = 1.12
        put('surround', face - q * 0.02, y + 0.02, at, 0.1, h + 0.3, wide + 0.3); put('frame', face - q * 0.045, y, at, 0.09, h, wide); for (const s of [-1, 1]) put('glass', face - q * 0.055, y - 0.22, at + s * 0.265, 0.09, h - 0.62, 0.44)
        put('glass', face - q * 0.055, y + h / 2 - 0.24, at, 0.09, 0.32, 0.98); put('ledge', face - q * 0.09, y - h / 2 - 0.12, at, 0.3, 0.07, wide + 0.34)
      }
    }
    z -= w
  }
  const unit = new T.BoxGeometry(1, 1, 1), looks = { glass, frame: S({ color: '#e4e0d6', roughness: 0.6 }), surround: S({ color: '#dcd6c8', roughness: 0.9 }), ledge: S({ color: '#cfc8b8', roughness: 0.92 }), plinth: S({ color: '#6d6962', roughness: 0.95 }), roof: S({ color: '#3b3533', roughness: 0.9 }), door: S({ color: '#4a2d1e', roughness: 0.55 }), pipe: S({ color: '#5b5f61', metalness: 0.5, roughness: 0.55 }) }, M = new T.Matrix4()
  for (const [k, l] of Object.entries(lists)) { const o = new T.InstancedMesh(unit, looks[k], l.length); l.forEach(([x, y, z, a, b, c], i) => o.setMatrixAt(i, M.makeScale(a, b, c).setPosition(x, y, z))); o.castShadow = k !== 'glass'; o.receiveShadow = true; o.frustumCulled = false; scene.add(o) }
  // The wall of the yard, for whoever wants to know.
  const concrete = flat(plaster, pn, 16, 1.2, 0.95, '#a8a7a2')
  for (const [x, z, w, d] of [[0, -280, 120, 1.2], [-60, -235, 1.2, 90], [60, -235, 1.2, 90], [-35, -190.5, 50, 1], [35, -190.5, 50, 1], [0, 70, 24, 1]]) { mesh(new T.BoxGeometry(w, 3.2, d), concrete, x, 1.6, z); solid(x, 1.6, z, w, 3.2, d, 'Concrete') }

  // Street furniture that gives way.
  const loose = [], steel = S({ color: '#3f4547', metalness: 0.6, roughness: 0.5 }), prop = (parts, h, r, x, z, y0, info) => {
    const g = new T.Group()
    for (const [geo, m, px, py, pz, rx = 0, rz = 0] of parts) { const o = new T.Mesh(geo, m); o.position.set(px, py - h / 2, pz); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o) }
    g.position.set(x, y0 + h / 2, z); if (x > 0) g.rotation.y = Math.PI
    scene.add(g)
    const c = cs.describe(world.createCollider(R.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y0 + h / 2, z).setRotation(g.quaternion)), { surface: 'Metal', ...info })
    loose.push({ group: g, handle: c.handle, body: null })
  }
  const pole = new T.CylinderGeometry(0.055, 0.09, 7, 14), foot = new T.CylinderGeometry(0.12, 0.13, 0.9, 14), arm = new T.CylinderGeometry(0.035, 0.05, 1.7, 10), head = new T.BoxGeometry(0.7, 0.09, 0.28), lamp = S({ color: '#f3f1e6', emissive: '#fff3d0', emissiveIntensity: 0.25, roughness: 0.3 }), lens = new T.BoxGeometry(0.5, 0.03, 0.2)
  for (let z = 50, i = 0; z > -185; z -= 24, i++) { const x = (i % 2 ? 1 : -1) * 6.65; prop([[pole, steel, 0, 3.5, 0], [foot, steel, 0, 0.45, 0], [arm, steel, 0.8, 7.05, 0, 0, Math.PI / 2 - 0.1], [head, steel, 1.75, 7.14, 0], [lens, lamp, 1.75, 7.09, 0]], 7, 0.1, x, z, 0.13, { strength: 60e3, mass: 95 }) }
  const post = new T.CylinderGeometry(0.05, 0.055, 0.95, 14), ball = new T.SphereGeometry(0.068, 14, 10), band = new T.CylinderGeometry(0.053, 0.053, 0.1, 14), pale = S({ color: '#d8d6cf', roughness: 0.6 })
  for (const z0 of [-33.5, -42.5, -123.5, -132.5]) for (const q of [-1, 1]) for (let i = 0; i < 4; i++) prop([[post, steel, 0, 0.475, 0], [ball, steel, 0, 0.98, 0], [band, pale, 0, 0.75, 0]], 1, 0.06, q * 6.45, z0 + (z0 > -40 && z0 < -30 || z0 > -125 && z0 < -120 ? 1 : -1) * i * 1.4, 0.13, { strength: 22e3, mass: 14 })
  const can = new T.CylinderGeometry(0.24, 0.21, 0.85, 18), rim = new T.TorusGeometry(0.24, 0.022, 8, 20), green = S({ color: '#2f4137', roughness: 0.55, metalness: 0.3 })
  for (let z = 38; z > -180; z -= 31) prop([[can, green, 0, 0.43, 0], [rim, steel, 0, 0.86, 0, Math.PI / 2]], 0.88, 0.24, (z % 2 ? 1 : -1) * 6.75, z, 0.13, { strength: 5e3, mass: 28 })
  // The dock: walls, a rim to trip over, and water.
  const wet = flat(plaster, pn, 9, 1.4, 0.8, '#6d7069'), rimM = S({ color: '#b9a23a', roughness: 0.8 }), W = dock.x1 - dock.x0, D = dock.z1 - dock.z0, mx = (dock.x0 + dock.x1) / 2, mz = (dock.z0 + dock.z1) / 2
  for (const [x, z, w, d] of [[dock.x0 - 0.15, mz, 0.3, D + 0.6], [dock.x1 + 0.15, mz, 0.3, D + 0.6], [mx, dock.z0 - 0.15, W, 0.3], [mx, dock.z1 + 0.15, W, 0.3]]) { mesh(new T.BoxGeometry(w, 4.1, d), wet, x, -2.04, z, false); mesh(new T.BoxGeometry(w, 0.02, d), rimM, x, 0.012, z, false) }
  plane(W, D, S({ color: '#3a3d33', roughness: 1 }), mx, -4, mz)
  const waves = texture(bumps(canvas(512, 512, (g, w, h) => { const d = g.createImageData(w, h), k = 6.28318 / w; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (const [a, b, s, p] of [[3, 2, 1, 0], [-2, 5, 0.8, 1.3], [7, -3, 0.5, 2.1], [5, 9, 0.35, 0.4], [-11, 6, 0.25, 3.3], [14, 11, 0.14, 5]]) v += s * Math.sin((x * a + y * b) * k + p); const i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + v * 38; d.data[i + 3] = 255 } g.putImageData(d, 0, 0) }), 1.4), W / 7, D / 7, false)
  const water = plane(W, D, new T.MeshPhysicalMaterial({ color: '#21352f', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.86, normalMap: waves, normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 1.2 }), mx, -0.55, mz); water.castShadow = false
  cs.addWater({ min: { x: dock.x0, y: -4, z: dock.z0 }, max: { x: dock.x1, y: -0.55, z: dock.z1 } })
  return { loose, asphalt, waves, dock }
}
