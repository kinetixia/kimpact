// What a crash, a skid or a blast leaves in the air and on the road: smoke, dust, sparks, splinters of
// glass, steam, fire, spray and tyre marks. Follows the physics by itself.
//   const effects = new Effects(THREE, scene, physics)
//   once a frame: effects.update(dt, camera)
import { V, add, sub, mul, len, turn, clamp } from './vec.js'

const axes = ({ x, y, z, w }) => ({ x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) })
const rnd = (a = 1, b) => (b === undefined ? (Math.random() * 2 - 1) * a : a + Math.random() * (b - a)), any = k => V(rnd(k), rnd(k), rnd(k))
const DUST = { Brick: [0.62, 0.36, 0.27], Wood: [0.62, 0.52, 0.4], Glass: null, Ice: null, Metal: null, Grass: [0.36, 0.34, 0.24], Ground: [0.42, 0.34, 0.25], Mud: null, Sand: [0.72, 0.62, 0.45], Pebble: [0.55, 0.52, 0.47], Snow: [0.92, 0.94, 0.97] }

export class Effects {
  constructor(THREE, scene, physics, { puffs = 420, sparks = 260, shards = 220, marks = 900 } = {}) {
    const T = THREE
    Object.assign(this, { T, scene, physics, group: new T.Group(), light: 1, wheels: new WeakMap(), glow: 0 })
    this.puffs = this.#puffs(puffs); this.sparks = this.#sparks(sparks); this.shards = this.#shards(shards); this.marks = this.#marks(marks)
    this.fire = new T.PointLight('#ff9a4a', 0, 60, 1.7); this.group.add(this.fire); scene.add(this.group)
    this.hear = (name, e) => this[`on_${name}`]?.(e); physics.ears.add(this.hear)
  }
  // One draw call for all smoke and fire. heat 1 shines, heat 0 covers.
  #puffs(most) {
    const T = this.T, g = new T.InstancedBufferGeometry(), at = new Float32Array(most * 4), tint = new Float32Array(most * 4), more = new Float32Array(most * 2), attr = (a, n) => { const b = new T.InstancedBufferAttribute(a, n); b.setUsage(T.DynamicDrawUsage); return b }
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('at', attr(at, 4)); g.setAttribute('tint', attr(tint, 4)); g.setAttribute('more', attr(more, 2)); g.instanceCount = 0
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      vertexShader: 'attribute vec4 at, tint; attribute vec2 more; varying vec4 c; varying vec2 p; varying float heat; void main() { c = tint; heat = more.y; p = position.xy * 2.0; float s = sin(more.x), k = cos(more.x); vec4 v = viewMatrix * vec4(at.xyz, 1.0); v.xy += mat2(k, s, -s, k) * position.xy * at.w; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec4 c; varying vec2 p; varying float heat; float h(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main() { float r = length(p); if (r > 1.0) discard; float w = n(p * 2.6 + c.a * 3.0 + 9.0) * 0.65 + n(p * 6.0 + 4.0) * 0.35, a = c.a * smoothstep(1.0, 0.15, r + (w - 0.5) * 0.7); gl_FragColor = vec4(c.rgb * (0.8 + 0.4 * w) * a, a * (1.0 - heat)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }'
    })
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; this.group.add(mesh)
    return { list: [], most, g, at, tint, more, mesh }
  }
  puff(p, v, { size = 0.5, grow = 1.2, life = 1.5, color = [0.75, 0.75, 0.76], alpha = 0.35, heat = 0, rise = 0.4, drag = 1.6 } = {}) {
    const l = this.puffs.list
    if (l.length >= this.puffs.most) l.shift()
    l.push({ p: { ...p }, v: { ...v }, size, grow, life, age: 0, color, alpha, heat, rise, drag, spin: rnd(3.1), turn: rnd(0.5) })
  }
  #sparks(most) {
    const T = this.T, g = new T.BufferGeometry(), at = new Float32Array(most * 6), tint = new Float32Array(most * 6)
    g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(tint, 3).setUsage(T.DynamicDrawUsage)); g.setDrawRange(0, 0)
    const mesh = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); mesh.frustumCulled = false; this.group.add(mesh)
    return { list: [], most, g, at, tint }
  }
  spark(p, v, life = rnd(0.25, 0.7)) { const l = this.sparks.list; if (l.length >= this.sparks.most) l.shift(); l.push({ p: { ...p }, v: { ...v }, life, age: 0, floor: p.y - 1 }) }
  #shards(most) {
    const T = this.T, g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-0.6, 0, -0.4, 0.7, 0, -0.2, 0, 0, 0.7], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
    const mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: '#cfe0de', roughness: 0.08, metalness: 0.2, side: T.DoubleSide, transparent: true, opacity: 0.8 }), most); mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh)
    return { list: [], most, mesh, M: new T.Matrix4(), Q: new T.Quaternion(), P: new T.Vector3(), S: new T.Vector3(), E: new T.Euler() }
  }
  shard(p, v, floor) { const l = this.shards.list; if (l.length >= this.shards.most) l.shift(); l.push({ p: { ...p }, v: { ...v }, size: rnd(0.008, 0.024), a: any(3), w: any(14), floor, age: 0, still: false }); this.shards.stale = true }
  #marks(most) {
    const T = this.T, g = new T.BufferGeometry(), at = new Float32Array(most * 12), tint = new Float32Array(most * 16), index = []
    for (let i = 0; i < most; i++) index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3)
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 4)); g.setIndex(index)
    const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide })); mesh.frustumCulled = false; mesh.renderOrder = 1; this.group.add(mesh)
    return { next: 0, most, g, at, tint }
  }
  #mark(a, b, dark) {
    const m = this.marks, i = m.next++ % m.most
    m.at.set([...a.l, ...a.r, ...b.l, ...b.r], i * 12); for (let k = 0; k < 4; k++) m.tint.set([0.012, 0.012, 0.013, k < 2 ? a.dark : dark], i * 16 + k * 4)
    m.g.attributes.position.addUpdateRange(i * 12, 12); m.g.attributes.color.addUpdateRange(i * 16, 16); m.g.attributes.position.needsUpdate = m.g.attributes.color.needsUpdate = true
  }

  on_crash({ car, at, g }) {
    const v = car.now.v, k = clamp(g / 18, 0.15, 1), floor = car.now.p.y - car.spec.comHeight, ago = (car.sprayed ??= {})
    if (this.physics.time - (ago.t ?? -1) < 0.09) return
    ago.t = this.physics.time
    for (let i = 0; i < 16 * k; i++) this.spark(at, add(mul(v, rnd(0.1, 0.7)), V(rnd(4), rnd(0.5, 5), rnd(4))))
    for (let i = 0; i < 7 * k; i++) this.puff(add(at, any(0.3)), add(mul(v, 0.12), any(1)), { size: 0.5, grow: 1.6, life: rnd(1, 2.2), color: [0.6, 0.58, 0.55], alpha: 0.26 * k })
    if (car.state.crush.worst > 0.12) for (let i = 0; i < 34 * k; i++) this.shard(add(at, V(rnd(0.5), rnd(0.1, 0.5), rnd(0.5))), add(mul(v, rnd(0.1, 0.6)), V(rnd(2.4), rnd(0.5, 3), rnd(2.4))), floor)
  }
  on_break({ thing, at, joules }) {
    const c = thing.material in DUST ? DUST[thing.material] : [0.66, 0.64, 0.6], n = clamp(2 + joules / 400, 2, 12), size = clamp(Math.max(thing.size.x, thing.size.y, thing.size.z) * 0.5, 0.15, 1.4)
    if (c) for (let i = 0; i < n; i++) this.puff(add(at, any(size * 0.5)), any(0.9), { size, grow: 1.1, life: rnd(1, 2.6), color: c, alpha: 0.3, rise: 0.1 })
    if (thing.material === 'Glass') for (let i = 0; i < 26; i++) this.shard(add(at, any(0.25)), any(1.8), null)
  }
  on_topple({ body }) { const p = body.translation(); for (let i = 0; i < 14; i++) this.spark(V(p.x, p.y - 2, p.z), V(rnd(3), rnd(0.5, 3), rnd(3))) }
  on_blast({ at, kg }) {
    const k = Math.cbrt(Math.max(kg, 0.02)), many = Math.min(1, 0.4 + k * 0.3)
    this.glow = 1; this.fire.position.set(at.x, at.y + 1, at.z); this.power = 900 * k * k; this.fire.distance = 30 + 25 * k
    for (let i = 0; i < 46 * many; i++) { const d = any(1), l = len(d) || 1, u = mul(d, 1 / l); this.puff(add(at, mul(u, 0.4 * k)), add(mul(u, rnd(2, 9) * k), V(0, rnd(1, 4) * k)), { size: 0.9 * k, grow: 2.6 * k, life: rnd(0.35, 0.95), color: [2.6, rnd(0.55, 1.0), 0.09], alpha: 0.5, heat: 1, drag: 4, rise: 2 }) }
    for (let i = 0; i < 44 * many; i++) { const u = V(rnd(1), rnd(0, 1), rnd(1)); this.puff(add(at, mul(u, 0.7 * k)), add(mul(u, rnd(2, 6) * k), V(0, k)), { size: 1.3 * k, grow: 2.1 * k, life: rnd(2.2, 6), color: Array(3).fill(rnd(0.05, 0.16)), alpha: 0.55, drag: 2.2, rise: 1.5 }) }
    for (let i = 0; i < 90 * many; i++) this.spark(at, V(rnd(16) * k, rnd(2, 18) * k, rnd(16) * k), rnd(0.5, 1.4))
  }

  /** dt: seconds since the last frame. */
  update(dt, camera) {
    dt = Math.min(dt, 0.05)
    const eye = camera?.position, near = p => !eye || Math.hypot(p.x - eye.x, p.z - eye.z) < 110
    for (const car of this.physics.cars) if (!car.away && !(car.quiet > 1.5) && near(car.now.p)) this.#car(car, dt)
    for (const p of this.physics.things.waters.length ? [...this.physics.cars, ...this.physics.things.list.values()] : []) this.#splash(p)
    const wind = this.physics.wind, P = this.puffs, B = this.sparks, S = this.shards
    P.list = P.list.filter(q => (q.age += dt) < q.life)
    if (eye && P.list.length < 700) P.list.sort((a, b) => (b.p.x - eye.x) ** 2 + (b.p.y - eye.y) ** 2 + (b.p.z - eye.z) ** 2 - (a.p.x - eye.x) ** 2 - (a.p.y - eye.y) ** 2 - (a.p.z - eye.z) ** 2)
    P.list.forEach((q, i) => {
      const k = Math.exp(-q.drag * dt), t = q.age / q.life
      q.v.x = wind.x + (q.v.x - wind.x) * k; q.v.y = q.rise + (q.v.y - q.rise) * k; q.v.z = wind.z + (q.v.z - wind.z) * k
      q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt; q.size += q.grow * dt * (1 - 0.6 * t); q.spin += q.turn * dt
      const shine = q.heat ? 1 : this.light
      P.at.set([q.p.x, q.p.y, q.p.z, q.size], i * 4); P.tint.set([q.color[0] * shine, q.color[1] * shine, q.color[2] * shine, q.alpha * Math.min(1, t * 9) * (1 - t) ** (q.heat ? 0.8 : 1.4)], i * 4); P.more.set([q.spin, q.heat], i * 2)
    })
    P.g.instanceCount = P.list.length; P.mesh.visible = P.list.length > 0; for (const k of ['at', 'tint', 'more']) P.g.attributes[k].needsUpdate = true
    B.list = B.list.filter(q => (q.age += dt) < q.life)
    B.list.forEach((q, i) => {
      q.v.y -= 9.81 * dt; if (q.p.y < q.floor && q.v.y < 0) q.v.y *= -0.4
      q.p.x += q.v.x * dt; q.p.y += q.v.y * dt; q.p.z += q.v.z * dt
      const b = (1 - q.age / q.life) * 3, s = 0.022
      B.at.set([q.p.x, q.p.y, q.p.z, q.p.x - q.v.x * s, q.p.y - q.v.y * s, q.p.z - q.v.z * s], i * 6); B.tint.set([b, b * 0.55, b * 0.16, b * 0.5, b * 0.16, 0.02], i * 6)
    })
    B.g.setDrawRange(0, B.list.length * 2); B.g.attributes.position.needsUpdate = B.g.attributes.color.needsUpdate = true
    const alive = S.list.length; S.list = S.list.filter(q => (q.age += dt) < 40)
    if (S.stale || alive !== S.list.length) {
      S.stale = false
      S.list.forEach((q, i) => {
        if (!q.still) {
          S.stale = true; q.v.y -= 9.81 * dt; for (const k of ['x', 'y', 'z']) { q.p[k] += q.v[k] * dt; q.a[k] += q.w[k] * dt }
          if (q.p.y < (q.floor ??= q.p.y - 1.2) + 0.006 && q.v.y < 0) { q.p.y = q.floor + 0.006; if (q.v.y > -0.8) { q.still = true; q.a.x = q.a.z = 0 } q.v = V(q.v.x * 0.45, -q.v.y * 0.25, q.v.z * 0.45) }
        }
        S.mesh.setMatrixAt(i, S.M.compose(S.P.set(q.p.x, q.p.y, q.p.z), S.Q.setFromEuler(S.E.set(q.a.x, q.a.y, q.a.z)), S.S.setScalar(q.size)))
      })
      S.mesh.count = S.list.length; S.mesh.instanceMatrix.needsUpdate = true
    }
    this.glow = Math.max(0, this.glow - dt * 2.4); this.fire.intensity = this.glow ** 2 * (this.power ?? 0)
  }
  #car(car, dt) {
    const w = this.physics.where(car), b = axes(w.rotation), s = car.state, v = car.now.v, speed = len(v), last = this.wheels.get(car) ?? [null, null, null, null]
    this.wheels.set(car, last)
    s.wheels.forEach((q, i) => {
      const slip = q.grounded ? clamp((q.tire.slip - 1.5) / 2, 0, 1) * (Math.abs(q.spin * car.spec.tire.radius) + speed > 2.5 ? 1 : 0) : 0, foot = add(w.position, turn(b, V(q.mount.x, q.mount.y - q.reach - car.spec.tire.radius + 0.012, q.mount.z)))
      const wet = this.physics.water > 0.15 || car.wet > 0
      if (slip > 0.15 && !wet) {
        const h = car.spec.tire.width ? car.spec.tire.width / 2 : 0.1, now = { l: Object.values(add(foot, mul(b.x, -h))), r: Object.values(add(foot, mul(b.x, h))), dark: slip * 0.62, p: foot }
        if (!last[i]) last[i] = now
        else if (len(sub(foot, last[i].p)) > 0.22) { if (len(sub(foot, last[i].p)) < 3) this.#mark(last[i], now, now.dark); last[i] = now }
        if (Math.random() < slip * dt * 34) this.puff(add(foot, V(0, 0.12)), add(mul(v, 0.18), any(0.5)), { size: 0.35, grow: 1.5, life: rnd(1, 2.4), color: [0.82, 0.82, 0.84], alpha: 0.24 * slip })
      } else last[i] = null
      // Spray behind the wheels on a wet road.
      if (wet && q.grounded && speed > 6 && Math.random() < dt * clamp(speed / 3, 0, 14)) this.puff(add(foot, mul(b.z, 0.3)), add(mul(v, 0.45), V(rnd(0.7), rnd(0.6, 1.8), rnd(0.7))), { size: 0.3, grow: 1.7, life: rnd(0.4, 0.9), color: [0.72, 0.75, 0.79], alpha: 0.13, rise: -0.6 })
    })
    if (s.coolant < 0.97 && speed < 14 && Math.random() < dt * 22) this.puff(add(w.position, turn(b, V(rnd(0.4), 0.35, -car.spec.crush.nose * 0.75))), V(rnd(0.3), rnd(0.8, 1.6), rnd(0.3)), { size: 0.25, grow: 0.9, life: rnd(1.2, 2.6), color: [0.9, 0.91, 0.93], alpha: 0.2, rise: 0.9 })
  }
  #splash(x) {
    if (!x.body || x.fixed) return
    const wet = x.wet > 0.02
    if (wet && !x.dipped) { const v = x.body.linvel(), p = x.body.translation(), k = clamp(len(v) / 6, 0, 1.6) * clamp(Math.cbrt((x.mass ?? 1300) / 60), 0.2, 2), pool = this.physics.things.at(p, 2); if (pool && v.y < -0.8) for (let i = 0; i < 26 * k; i++) { const a = rnd(3.14); this.puff(V(p.x + Math.cos(a) * 0.5 * k, pool.max.y, p.z + Math.sin(a) * 0.5 * k), V(Math.cos(a) * rnd(0.5, 2.4) * k, rnd(2, 6) * k, Math.sin(a) * rnd(0.5, 2.4) * k), { size: 0.35 * k, grow: 0.8, life: rnd(0.5, 1.1), color: [0.85, 0.9, 0.93], alpha: 0.5, rise: -5, drag: 0.9 }) } }
    x.dipped = wet
  }
  dispose() { this.physics.ears.delete(this.hear); this.scene.remove(this.group); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }) }
}
