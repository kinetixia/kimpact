// Draws kimpact cars with three.js: materials, daylight, wheels, lamps and dents.
// three is handed in, so your game keeps its own copy: const look = new Look(THREE)
import { carModel } from './carmodel.js'
import { bend } from './crush.js'
import { ThingViews } from './thingview.js'
import { personModel, BONES, stride, place, loose, blend } from './person.js'

const join = l => { const o = { position: [], normal: [], index: [], detachable:[] }; for (const q of l) { const n = o.position.length / 3;
    if (q.name==='mirror'||q.name==='plate') o.detachable.push({name:q.name,start:n,end:n+q.position.length/3})
     for (const v of q.position) o.position.push(v); for (const v of q.normal) o.normal.push(v); for (const i of q.index) o.index.push(i + n) } return o }
const SHADOW = new Set(['paint', 'small', 'rubber', 'alloy', 'black', 'trim', 'under'])

export class Look {
  constructor(THREE, { detail = 1 } = {}) {
    this.T = THREE; this.detail = detail; this.models = new Map(); this.paints = new Map(); this.people = new Map(); this.clothes = new Map()
    const S = o => new THREE.MeshStandardMaterial(o), P = o => new THREE.MeshPhysicalMaterial(o), B = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    this.material = {
      glass: P({ color: '#0b1013', roughness: 0.04, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), broken: P({ color: '#c9d6d8', roughness: 0.55, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      small: S({ color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0.15 }),
      black: S({ color: '#08080a', roughness: 0.32 }), trim: S({ color: '#141517', roughness: 0.8 }), gap: B('#040404'), under: B('#060607'), mesh: S({ color: '#050506', roughness: 0.7 }),
      bowl: S({ color: '#1d2023', metalness: 0.7, roughness: 0.3 }), cover: P({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.14 }), light: S({ color: '#ffffff', emissive: '#eaf3ff', emissiveIntensity: 1.7 }),
      beam: S({ color: '#dfe8ee', metalness: 0.7, roughness: 0.12, emissive: '#aab4c0', emissiveIntensity: 0.4 }), red: P({ color: '#4c0407', roughness: 0.14, clearcoat: 1 }), glow: S({ color: '#ff2a22', emissive: '#ff1610', emissiveIntensity: 0.9 }),
      chrome: S({ color: '#d5d8dd', metalness: 1, roughness: 0.1 }), plate: S({ color: '#ececea', roughness: 0.5 }), eu: S({ color: '#123a9c', roughness: 0.5 }), cloth: S({ color: '#222326', roughness: 0.96 }),
      rubber: S({ color: '#111112', roughness: 0.9 }), groove: B('#030303'), alloy: S({ color: '#aeb2b7', metalness: 0.92, roughness: 0.27 }), disc: S({ color: '#74777a', metalness: 0.9, roughness: 0.42 })
    }
  }
  paint(color, flake = 0.45) {
    const key = color + flake
    if (!this.paints.has(key)) this.paints.set(key, new this.T.MeshPhysicalMaterial({ color, metalness: flake, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03, side: this.T.DoubleSide }))
    return this.paints.get(key)
  }
  geometry(m) {
    const g = new this.T.BufferGeometry()
    g.setAttribute('position', new this.T.Float32BufferAttribute(m.position, 3)); g.setAttribute('normal', new this.T.Float32BufferAttribute(m.normal, 3)); g.setIndex(m.index)
    if (m.detachable?.length) g.userData.detachable=m.detachable
    return g
  }
  /** Geometry is made once for each data sheet and shared by every car that uses it, until one is dented. */
  model(spec, detail = this.detail) {
    const card = spec.card, key = card.name + '/' + detail
    if (!this.models.has(key)) {
      // Parts of one material are drawn together. From a distance the small ones share one mesh with painted corners.
      const m = carModel(spec, { detail }), pack = l => [...new Set(l.map(q => q.material))].map(k => ({ name: k, material: k, geometry: this.geometry(join(l.filter(q => q.material === k))) })), plain = q => !['paint', 'glass', 'cover', 'glow', 'beam', 'gap', 'groove'].includes(q.material)
      const lite = (l, out = []) => { const small = l.filter(q => plain(q) && !out.includes(q.name)), g = this.geometry(join(small)), c = small.flatMap(q => { const k = this.material[q.material].color; return Array.from({ length: q.position.length / 3 }, () => [k.r, k.g, k.b]).flat() }); g.setAttribute('color', new this.T.Float32BufferAttribute(c, 3)); return { name: 'small', material: 'small', geometry: g } }
      const body = pack(m.meshes)
      this.models.set(key, { body, wheel: pack(m.wheel), far: [lite(m.meshes, ['inside', 'steering', 'under', 'brake', 'grille']), ...body.filter(q => ['paint', 'glass', 'glow', 'beam'].includes(q.material))], farWheel: [lite(m.wheel)] })
    }
    return this.models.get(key)
  }
  /**
   * @param {any} spec
   * @param {{color?:string,flake?:number,detail?:number}} [options]
   */
  car(spec, { color = '#8e1b1d', flake, detail } = {}) { return new CarView(this, spec, this.paint(color, flake), detail) }
  /** Draws every thing that physics.addThing() made, and its pieces. Call update() on it once a frame. */
  things(scene, physics) { return new ThingViews(this, scene, physics) }
  /** A clear or grey sky to light the scene with. Returns { texture, sun } where sun is a direction. */
  sky(renderer, { elevation = 32, heading = 140, cloud = 0.25 } = {}) {
    const T = this.T, w = 512, h = 256, data = new Float32Array(w * h * 4), e = (elevation * Math.PI) / 180, a = (heading * Math.PI) / 180, sun = new T.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))
    const noise = (x, y) => { let s = 0, k = 0.5; for (let o = 0; o < 5; o++) { const q = 2 ** o * 3; s += k * (0.5 + 0.5 * Math.sin(x * q + Math.sin(y * q * 1.7 + o * 1.9) * 1.6) * Math.cos(y * q * 1.3 + Math.sin(x * q * 0.8 + o) * 1.4)); k /= 2 } return s }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = (0.5 - (j + 0.5) / h) * Math.PI, u = ((i + 0.5) / w - 0.5) * 2 * Math.PI, d = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)], near = d[0] * sun.x + d[1] * sun.y + d[2] * sun.z, up = Math.max(0, d[1]), o = (j * w + i) * 4
      const haze = Math.exp(-up * 5), glow = Math.max(0, near) ** 12 * 0.5 + Math.max(0, near) ** 300 * 6
      let c = [0.24 + 0.56 * haze + glow, 0.4 + 0.44 * haze + glow * 0.9, 0.68 + 0.22 * haze + glow * 0.72]
      if (d[1] > 0) { const t = 1 / (up + 0.16), m = Math.min(1, Math.max(0, (noise(d[0] * t * 0.55, d[2] * t * 0.55) - (0.72 - cloud * 0.62)) * 4)) * Math.min(1, up * 7), l = 0.86 + 0.4 * Math.max(0, near); c = c.map((x, k) => x + (l * [1, 1, 1.02][k] - x) * m * 0.88) }
      else { const g = Math.min(1, -d[1] * 9); c = c.map((x, k) => x + ([0.2, 0.2, 0.195][k] - x) * g) }
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 1
    }
    const flat = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType)
    flat.mapping = T.EquirectangularReflectionMapping; flat.magFilter = flat.minFilter = T.LinearFilter; flat.flipY = false; flat.wrapS = T.RepeatWrapping; flat.colorSpace = T.LinearSRGBColorSpace; flat.needsUpdate = true
    const flip = new Float32Array(data.length)
    for (let j = 0; j < h; j++) flip.set(data.subarray(j * w * 4, (j + 1) * w * 4), (h - 1 - j) * w * 4)
    flat.image.data = flip
    const maker = new T.PMREMGenerator(renderer), texture = maker.fromEquirectangular(flat).texture
    maker.dispose()
    return { texture, background: flat, sun }
  }
}

/** One car on screen. Call update(car) once a frame, or update(state, position, rotation, input). */
export class CarView {
  constructor(look, spec, paint, detail) {
    const T = look.T
    this.look = look; this.spec = spec; this.group = new T.Group(); this.body = []; this.wheels = []; this.seen = 0; this.lamps = {}
    if (!paint) return
    const m = look.model(spec, detail)
    const add = (list, to, own) => { for (const q of list) { const x = new T.Mesh(q.geometry, q.material === 'paint' ? paint : look.material[q.material]); x.name = q.name; x.castShadow = SHADOW.has(q.material); x.receiveShadow = true; to.add(x); if (own) this.body.push({ mesh: x, material: q.material, rest: q.geometry }); made.push(x) } }, made = []
    add(m.body, this.group, true); this.nearby = made.splice(0); add(m.far, this.group, true); this.distant = made.splice(0)
    this.lamps = { rear: this.own('glow'), front: this.own('beam') }
    for (const axle of ['front', 'rear']) for (const side of [-1, 1]) {
      const turn = new T.Group(), roll = new T.Group()
      turn.position.set((side * spec.axles[axle].track) / 2, spec.tire.radius - spec.comHeight, spec.axles[axle].z); if (side < 0) turn.rotation.y = Math.PI
      add(m.wheel, roll); this.nearby.push(...roll.children); add(m.farWheel, roll); this.distant.push(roll.children[roll.children.length - 1])
      turn.add(roll); this.group.add(turn); this.wheels.push({ turn, roll, side })
    }
  }
  own(material) { const parts = this.body.filter(b => b.material === material); if (!parts.length) return null; const m = parts[0].mesh.material.clone(); for (const p of parts) p.mesh.material = m; return m }
  update(state, position, rotation, input = {}) {
    if (state.kind === 'car') { const c = state, w = c.shown ?? { position: c.body.translation(), rotation: c.body.rotation() }; ({ position, rotation } = w); input = c.input; state = c.state }
    const g = this.group, s = this.spec
    if (position) g.position.set(position.x, position.y, position.z)
    if (rotation) g.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
    state.wheels.forEach((w, i) => { const v = this.wheels[i]; v.turn.position.y = w.mount.y - w.reach + (v.lift ?? 0); v.turn.rotation.y = (v.side < 0 ? Math.PI : 0) - w.angle; v.roll.rotation.x = (v.side < 0 ? 1 : -1) * w.turn })
    if (this.lamps.rear) this.lamps.rear.emissiveIntensity = input.brake > 0.05 ? 7 : input.lights ? 4 : 0.9
    if (this.lamps.front) this.lamps.front.emissiveIntensity = input.lights ? 8 : 0.4
    this.dent(state.crush)
  }
  /** Tell it how far the camera is, and it leaves out what cannot be seen from there. */
  from(distance) {
    const far = distance > (this.far ? 13 : 15)
    if (far === this.far) return
    this.far = far
    for (const x of this.nearby) x.visible = !far
    for (const x of this.distant) x.visible = far
    if (this.stale) this.dent(this.stale, true)
  }
  /** Bends the bodywork. Does nothing while the crush zones have not changed. */
  dent(crush, again = false) {
    let mark = 0
    for (const z of crush.zones) for (const c of z.columns) mark += c.bent
    if (!again && Math.abs(mark - this.seen) < 0.004) return
    this.seen = mark; this.stale = again || !this.distant ? null : crush
    const q = { x: 0, y: 0, z: 0 }
    for (const part of this.body) {
      // Only what is in sight now. The other set follows when it is needed.
      if (!again && !part.mesh.visible) continue
      if (part.material==='glass' && !part.keep && crush.worst>.24) part.mesh.material=this.look.material.broken
      if (part.mesh.geometry === part.rest) part.mesh.geometry = part.rest.clone()
      const from = part.rest.attributes.position.array, to = part.mesh.geometry.attributes.position, a = to.array
      for (let i = 0; i < a.length; i += 3) { q.x = from[i]; q.y = from[i + 1]; q.z = from[i + 2]; const d = bend(crush, q); a[i] = q.x + d.x; a[i + 1] = q.y + d.y; a[i + 2] = q.z + d.z }
      to.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); part.mesh.geometry.computeBoundingSphere()
      if (!part.keep) continue
      // A model from outside keeps its own shading wherever the metal did not move.
      const n = part.rest.attributes.normal.array, m = part.mesh.geometry.attributes.normal.array
      for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - from[i]) + Math.abs(a[i + 1] - from[i + 1]) + Math.abs(a[i + 2] - from[i + 2]) < 0.004) { m[i] = n[i]; m[i + 1] = n[i + 1]; m[i + 2] = n[i + 2] }
    }
  }
}

/** One person on screen. Call update(person) once a frame with a person from rapier.js. */
export class PersonView {
  constructor(look, options = {}) {
    const T = look.T, h = options.height ?? 1.76, o = { height: h, build: options.build ?? 1, long: !!options.long, seed: options.seed ?? 1, shoes: options.shoes, sole: options.sole }, model = detail => { const key = JSON.stringify([o, detail]); if (!look.people.has(key)) look.people.set(key, personModel({ ...o, detail })); return look.people.get(key) }
    this.T = T; this.height = h; this.group = new T.Group(); this.bones = BONES.map(() => new T.Bone()); this.time = Math.random() * 9; this.last = null; this.lean = { x: 0, z: 0 }
    this.group.add(...this.bones)
    const back = BONES.map(([, , x, y]) => new T.Matrix4().makeTranslation(-x * h, -y * h, 0)), skeleton = new T.Skeleton(this.bones, back)
    const kinds = { cloth: { roughness: 0.93, sheen: 0.35, sheenRoughness: 0.6 }, skin: { roughness: 0.52, sheen: 0.25, sheenRoughness: 0.4, sheenColor: '#ff9a7a' }, hair: { roughness: 0.5, sheen: 0.4 }, shoe: { roughness: 0.62 }, eye: { roughness: 0.08, clearcoat: 1 } }
    this.sets = [options.detail ?? 0.7, 0.36].map((d, i) => model(d).meshes.map(m => {
      const g = (m.geometry ??= (() => { const g = look.geometry(m); g.setAttribute('color', new T.Float32BufferAttribute(m.shade, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(m.bones, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(m.weights, 4)); return g })())
      const color = options[m.name] ?? m.color, mat = look.clothes.get(m.material + color) ?? new T.MeshPhysicalMaterial({ color, vertexColors: true, ...kinds[m.material] }), s = new T.SkinnedMesh(g, mat)
      look.clothes.set(m.material + color, mat); s.bind(skeleton, new T.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.visible = !i; this.group.add(s)
      return s
    }))
  }
  /** Tell it how far the camera is, and it switches to a lighter model. */
  from(distance) { const far = distance > 14 ? 1 : 0; if (far !== this.far) { this.far = far; this.sets.forEach((l, i) => l.forEach(m => (m.visible = i === far))) } }
  set(bones) { BONES.forEach(([n], i) => { const b = bones[n]; this.bones[i].position.set(b.p.x, b.p.y, b.p.z); this.bones[i].quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w) }) }
  update(person, dt = 1 / 60) { this.set(posed(this, person, dt)) }
}
/** The bones of a person now: walking, lying or getting up. `view` remembers the last pose. */
export function posed(view, person, dt) {
  view.time += dt
  const h = view.height
  if (person.down) { view.floor = true; return (view.last = loose(person.down, h)) }
  const at = person.shown?.position ?? person.walker.translation(), v = person.gait.velocity, l = person.gait.lean, c = Math.cos(person.angle), s = Math.sin(person.angle)
  let bones = place(stride({ speed: Math.hypot(v.x, v.z), phase: person.phase, lean: { x: l.x * s + l.z * c, z: -(l.x * c - l.z * s) }, limp: person.legs, time: view.time, height: h }), { x: at.x, y: at.y - h / 2, z: at.z }, person.angle, h)
  if (person.rising > 0 && view.floor) bones = blend(view.last, bones, 1 - (person.rising / 1.4) ** 1.6)
  else view.floor = false
  return bones
}
