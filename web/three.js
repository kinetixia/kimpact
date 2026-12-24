// Draws kimpact cars with three.js: materials, daylight, wheels, lamps and dents.
// three is handed in, so your game keeps its own copy: const look = new Look(THREE)
import { carModel } from './carmodel.js'
import { bend } from './crush.js'
import { ThingViews } from './thingview.js'
import { personModel, BONES, stride, place, loose, blend } from './person.js'

export class Look {
  constructor(THREE, { detail = 1 } = {}) {
    this.T = THREE; this.detail = detail; this.models = new Map(); this.paints = new Map()
    const S = o => new THREE.MeshStandardMaterial(o), P = o => new THREE.MeshPhysicalMaterial(o), B = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    this.material = {
      glass: P({ color: '#0b1013', roughness: 0.04, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), broken: P({ color: '#c9d6d8', roughness: 0.55, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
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
    return g
  }
  /** Geometry is made once for each data sheet and shared by every car that uses it, until one is dented. */
  model(spec, detail = this.detail) {
    const card = spec.card, key = card.name + '/' + detail
    if (!this.models.has(key)) { const m = carModel(spec, { detail }), pack = l => l.map(q => ({ name: q.name, material: q.material, geometry: this.geometry(q) })); this.models.set(key, { body: pack(m.meshes), wheel: pack(m.wheel) }) }
    return this.models.get(key)
  }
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

/** One car on screen. Call update(car.state, position, rotation) once a frame. */
export class CarView {
  constructor(look, spec, paint, detail) {
    const T = look.T, m = look.model(spec, detail)
    this.look = look; this.spec = spec; this.group = new T.Group(); this.body = []; this.wheels = []; this.seen = 0
    const add = (list, to, own) => { for (const q of list) { const x = new T.Mesh(q.geometry, q.material === 'paint' ? paint : look.material[q.material]); x.name = q.name; x.castShadow = !['glass', 'cover', 'gap', 'groove'].includes(q.material); x.receiveShadow = true; to.add(x); if (own) this.body.push({ mesh: x, material: q.material, rest: q.geometry }) } }
    add(m.body, this.group, true)
    this.lamps = { rear: this.own('glow'), front: this.own('beam') }
    for (const axle of ['front', 'rear']) for (const side of [-1, 1]) {
      const turn = new T.Group(), roll = new T.Group()
      turn.position.set((side * spec.axles[axle].track) / 2, spec.tire.radius - spec.comHeight, spec.axles[axle].z); if (side < 0) turn.rotation.y = Math.PI
      add(m.wheel, roll)
      turn.add(roll); this.group.add(turn); this.wheels.push({ turn, roll, side })
    }
  }
  own(material) { const part = this.body.find(b => b.material === material); if (!part) return null; part.mesh.material = part.mesh.material.clone(); return part.mesh.material }
  update(state, position, rotation, input = {}) {
    const g = this.group, s = this.spec
    if (position) g.position.set(position.x, position.y, position.z)
    if (rotation) g.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
    state.wheels.forEach((w, i) => { const v = this.wheels[i]; v.turn.position.y = w.mount.y - w.reach; v.turn.rotation.y = (v.side < 0 ? Math.PI : 0) - w.angle; v.roll.rotation.x = (v.side < 0 ? 1 : -1) * w.turn })
    if (this.lamps.rear) this.lamps.rear.emissiveIntensity = input.brake > 0.05 ? 4.5 : 0.9
    if (this.lamps.front) this.lamps.front.emissiveIntensity = input.lights ? 3 : 0.4
    this.dent(state.crush)
  }
  /** Tell it how far the camera is, and it leaves out what cannot be seen from there. */
  from(distance) {
    const far = distance > 38
    if (far === this.far) return
    this.far = far
    this.group.traverse(o => { if (o.isMesh) o.visible = !far || !['inside', 'steering', 'under', 'brake', 'grille'].includes(o.name) })
  }
  /** Bends the bodywork. Does nothing while the crush zones have not changed. */
  dent(crush) {
    let mark = 0
    for (const z of crush.zones) for (const c of z.columns) mark += c.bent
    if (Math.abs(mark - this.seen) < 0.004) return
    this.seen = mark
    const q = { x: 0, y: 0, z: 0 }
    for (const part of this.body) {
      if (part.mesh.geometry === part.rest) part.mesh.geometry = part.rest.clone()
      const from = part.rest.attributes.position.array, to = part.mesh.geometry.attributes.position, a = to.array
      for (let i = 0; i < a.length; i += 3) { q.x = from[i]; q.y = from[i + 1]; q.z = from[i + 2]; const d = bend(crush, q); a[i] = q.x + d.x; a[i + 1] = q.y + d.y; a[i + 2] = q.z + d.z }
      to.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); part.mesh.geometry.computeBoundingSphere()
    }
  }
}

/** One person on screen. Call update(person) once a frame with a person from rapier.js. */
export class PersonView {
  constructor(look, options = {}) {
    const T = look.T, h = options.height ?? 1.76, model = detail => { const o = { ...options, detail }, key = JSON.stringify(o); look.people ??= new Map(); if (!look.people.has(key)) look.people.set(key, personModel(o)); return look.people.get(key) }
    this.T = T; this.height = h; this.group = new T.Group(); this.bones = BONES.map(() => new T.Bone()); this.time = Math.random() * 9; this.last = null; this.lean = { x: 0, z: 0 }
    this.group.add(...this.bones)
    const back = BONES.map(([, , x, y]) => new T.Matrix4().makeTranslation(-x * h, -y * h, 0)), skeleton = new T.Skeleton(this.bones, back)
    const kinds = { cloth: { roughness: 0.93, sheen: 0.35, sheenRoughness: 0.6 }, skin: { roughness: 0.52, sheen: 0.25, sheenRoughness: 0.4, sheenColor: '#ff9a7a' }, hair: { roughness: 0.5, sheen: 0.4 }, shoe: { roughness: 0.62 }, eye: { roughness: 0.08, clearcoat: 1 } }
    this.sets = [options.detail ?? 0.7, 0.36].map((d, i) => model(d).meshes.map(m => {
      const g = (m.geometry ??= (() => { const g = look.geometry(m); g.setAttribute('color', new T.Float32BufferAttribute(m.shade, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(m.bones, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(m.weights, 4)); return g })())
      const mat = (m.look ??= new T.MeshPhysicalMaterial({ color: m.color, vertexColors: true, ...kinds[m.material] })), s = new T.SkinnedMesh(g, mat)
      s.bind(skeleton, new T.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.visible = !i; this.group.add(s)
      return s
    }))
  }
  /** Tell it how far the camera is, and it switches to a lighter model. */
  from(distance) { const far = distance > 14 ? 1 : 0; if (far !== this.far) { this.far = far; this.sets.forEach((l, i) => l.forEach(m => (m.visible = i === far))) } }
  set(bones) { BONES.forEach(([n], i) => { const b = bones[n]; this.bones[i].position.set(b.p.x, b.p.y, b.p.z); this.bones[i].quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w) }) }
  update(person, dt = 1 / 60) {
    this.time += dt
    const h = this.height
    if (person.down) { this.set((this.last = loose(person.down, h))); this.floor = true; return }
    const at = person.walker.translation(), v = person.gait.velocity, l = person.gait.lean, c = Math.cos(person.angle), s = Math.sin(person.angle)
    let bones = place(stride({ speed: Math.hypot(v.x, v.z), phase: person.phase, lean: { x: l.x * s + l.z * c, z: -(l.x * c - l.z * s) }, limp: person.legs, time: this.time, height: h }), { x: at.x, y: at.y - h / 2, z: at.z }, person.angle, h)
    if (person.rising > 0 && this.floor) bones = blend(this.last, bones, 1 - (person.rising / 1.4) ** 1.6)
    else this.floor = false
    this.set(bones)
  }
}
