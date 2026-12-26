// Everything in the game that is no car and no person: crates, bricks, panes, barrels, balls.
// Rapier moves them. This file gives them their weight, breaks them, and adds water, wind and blasts.
import { V, add, sub, mul, dot, cross, len, unit, clamp } from './vec.js'
import { material, toughness, share, energy, volumeOf, shatter, blow, blast, blastHarm, facing, roughness } from './matter.js'

const G = 9.81
const axes = q => {
  const { x, y, z, w } = q
  return { x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) }
}
const out = (b, l) => add(add(mul(b.x, l.x), mul(b.y, l.y)), mul(b.z, l.z)), into = (b, v) => V(dot(b.x, v), dot(b.y, v), dot(b.z, v))
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }, person = { stiff: 0.5 }

export class Things {
  constructor(cs, groups) { Object.assign(this, { cs, groups, list: new Map(), waters: [], wind: V(), pieces: [], most: 240, seed: 1 }) }

  /**
   * @param {{size?:number|object,mass?:number,velocity?:object,spin?:object,color?:string|number,[key:string]:any}} [options]
   */
  add({ shape = 'box', size, material: name = 'Wood', position = V(), rotation = UPRIGHT, fixed = false, fill = 1, mass, breaks = true, velocity, spin, color, hidden = false, piece = null, size0 = null } = {}) {
    const { R, world } = this.cs, m = material(name), s = typeof size === 'number' ? V(size, size, size) : V(size.x, size.y, size.z)
    if (!(Math.min(s.x, s.y, s.z) > 0)) throw new Error('A thing needs a size in metres: a number or { x, y, z }.')
    const volume = piece ? piece.volume : volumeOf(shape, s), kg = mass ?? volume * fill * m.density
    const desc = (fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(position.x, position.y, position.z).setRotation(rotation).setCcdEnabled(!piece && !fixed)
    if (velocity) desc.setLinvel(velocity.x, velocity.y, velocity.z)
    if (spin) desc.setAngvel(spin)
    const body = world.createRigidBody(desc)
    const hull = piece && R.ColliderDesc.convexHull(new Float32Array(piece.faces.flat().flatMap(p => [p.x, p.y, p.z])))
    const form = hull || (shape === 'ball' ? R.ColliderDesc.ball(s.x / 2) : shape === 'cylinder' ? R.ColliderDesc.cylinder(s.y / 2, s.x / 2) : R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2))
    // Light things meet the outside of a car, heavy ones its crumple zones.
    const group = !fixed && kg < 60 ? this.groups.light : this.groups.heavy
    const collider = world.createCollider(form.setMass(Math.max(kg, 1e-4)).setFriction(m.friction).setRestitution(m.bounce).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(group), body)
    const strong = breaks && !piece ? toughness(m, shape, s, fill) : Infinity
    const thing = { kind: 'thing', body, collider, shape, size: s, material: name, matter: m, fill, mass: kg, volume, fixed, piece, size0, color, hidden, strong, was: velocity ?? V(), wet: 0, born: this.cs.time }
    this.cs.describe(collider, { surface: name, thing, group, strength: fixed && strong < Infinity ? strong / 0.01 : undefined })
    this.list.set(collider.handle, thing)
    if (piece) { this.pieces.push(thing); while (this.pieces.length > this.most) this.remove(this.pieces[0]) }
    return thing
  }
  remove(t) {
    if (!this.#here(t)) return
    this.list.delete(t.collider.handle)
    this.cs.info.delete(t.collider.handle); this.pieces = this.pieces.filter(p => p !== t); this.cs.world.removeRigidBody(t.body)
    this.cs.tell('gone', { thing: t })
  }
  /** Breaks a thing now. joules: what hit it. push: where the pieces go, in m/s. */
  shatter(t, { at = t.body.translation(), joules = t.strong * 2, push = V() } = {}) {
    if (!this.#here(t) || t.piece) return []
    const p = t.body.translation(), q = t.body.rotation(), b = axes(q), v = t.fixed ? V() : t.body.linvel(), w = t.fixed ? V() : t.body.angvel()
    const parts = shatter(t.matter, t.shape, t.size, { fill: t.fill, at: into(b, sub(at, p)), force: Number.isFinite(t.strong) ? joules / t.strong : 4, seed: this.seed++ })
    // Part of the energy that is left throws the pieces apart.
    const scatter = Math.min(5, 0.35 * Math.sqrt((2 * Math.max(0, joules - (Number.isFinite(t.strong) ? t.strong : 0))) / t.mass) + 0.25)
    this.remove(t)
    const long = ['x', 'y', 'z'].reduce((a, k) => (t.size[k] > t.size[a] ? k : a))
    const made = parts.map(k => {
      k.long = long
      const c = out(b, k.centre), from = sub(add(p, c), at), far = len(from), lone = k.volume * t.matter.density < 1e-3
      return lone ? null : this.add({ shape: 'box', size: V(Math.max(k.size.x, 1e-3), Math.max(k.size.y, 1e-3), Math.max(k.size.z, 1e-3)), material: t.material, color: t.color, hidden: t.hidden, size0: t.size, position: add(p, c), rotation: q, piece: k, velocity: add(add(add(v, cross(w, c)), mul(push, 1 / (1 + far * 2.5))), far > 1e-3 ? mul(from, scatter / far / (1 + far * 2)) : V()) })
    }).filter(Boolean)
    this.cs.tell('break', { thing: t, pieces: made, at, joules })
    return made
  }
  /** A blow from outside, such as a car. velocity: how fast the other one came. */
  hit(t, { at, mass, velocity, by = material('Metal') }) {
    const speed = len(velocity), joules = energy(mass, t.fixed ? Infinity : t.mass, speed) * share(t.matter, by)
    if (joules < t.strong) return false
    this.shatter(t, { at, joules, push: mul(velocity, mass / (mass + t.mass) * 0.7) })
    return true
  }

  /** Runs before every world.step(). */
  step(dt) {
    const loose = []
    for (const t of this.list.values()) if (!t.fixed && !t.away) { if (!t.body.isSleeping()) loose.push(t); else if (t.settling && this.cs.time > t.settling) t.settling = 0 }
    const limbs = []
    for (const p of this.cs.people) if (p.down) for (const [name, l] of Object.entries(p.down.parts)) { l.collider ??= l.body.collider(0); limbs.push(Object.assign(l, { person: p, name })) }
    this.#blows(loose, limbs, dt)
    for (const t of loose) if (this.#here(t)) this.#medium(t, dt)
    for (const l of limbs) { const [size, volume] = l.box ??= this.#limb(l); l.wet = this.#swim(l.body, size, volume, dt); if (this.wind.x || this.wind.y || this.wind.z) this.#air(l.body, 'cylinder', size, 1) }
    const w = len(this.wind)
    if (w > 4) for (const t of this.list.values()) if (!t.fixed && t.body.isSleeping()) { const b = axes(t.body.rotation()); if (0.6 * roughness[t.shape] * facing(t.shape, t.size, b, mul(this.wind, 1 / w)) * w * w > t.matter.friction * t.mass * G * 0.7) t.body.wakeUp() }
  }
  #limb(l) { const m = l.body.mass(), v = m / (l.name === 'UpperTorso' ? 900 : 1010), k = Math.cbrt(v / 2.5); return [V(k, 2.5 * k, k), v] }

  /** Handles are used again, so ask for the thing itself. */
  #here(t) { return !!t.person || this.list.get(t.collider.handle) === t }
  /** Who hit whom since the last step, and does anything give way? */
  #blows(loose, limbs, dt) {
    const { world, info, owner } = this.cs, broken = []
    for (const t of [...loose, ...limbs]) {
      const v = t.body.linvel(), was = t.was ?? v, jump = sub(v, add(was, V(0, -G * dt))), size = len(jump)
      if (size > 0.8 && !t.piece?.dust) {
        const n = mul(jump, 1 / size), my = t.person ? person : t.matter, mass = t.person ? 0.5 * t.person.mass : t.mass
        world.contactPairsWith(t.collider, c => {
          let at = null
          world.contactPair(t.collider, c, m => { if (m.numSolverContacts() > 0) at = m.solverContactPoint(0) })
          if (!at) return
          const thing = this.list.get(c.handle), own = owner.get(c.handle), its = thing ? thing.was : own?.was ?? V(), speed = -dot(n, sub(was, its))
          if (speed < 0.8) return
          const other = thing ? thing.matter : own?.kind === 'person' ? person : own ? material('Metal') : material(info.get(c.handle)?.name ?? 'Concrete')
          const joules = energy(mass, thing ? (thing.fixed ? Infinity : thing.mass) : own?.kind === 'person' ? own.mass : own ? own.spec.mass : Infinity, speed)
          // Benches and bins of a map that has just been loaded sink to the ground without a sound.
          if (own) t.settling = 0
          if (!t.settling || (thing && !thing.settling)) this.cs.tell('knock', { thing: t.person ? null : t, other: thing ?? null, material: t.person ? thing?.material : t.material, at, speed, joules })
          if (thing && joules * share(thing.matter, my) > thing.strong) broken.push([thing, at, joules * share(thing.matter, my), t, was, mass, joules])
          // What gives way pushes back only until it breaks.
          const back = Math.min(joules, thing ? thing.strong / share(thing.matter, my) : Infinity) * share(my, other)
          if (!t.person && back > t.strong) broken.push([t, at, back])
          if (!t.person && own?.kind === 'person' && !own.down) this.cs.injure(own, blow(my, t.mass, speed), { thing: t, speed })
        })
      }
    }
    const done = new Set()
    for (const [t, at, joules, striker, was, mass, all] of broken) {
      if (done.has(t) || !this.#here(t)) continue
      done.add(t)
      this.shatter(t, { at, joules, push: striker ? mul(was, (0.6 * mass) / (mass + t.mass)) : V() })
      // It broke, so it did not stop whatever came through.
      if (striker && !done.has(striker) && this.#here(striker)) striker.body.setLinvel(mul(was, Math.sqrt(Math.max(0, 1 - t.strong / all))), true)
    }
    for (const c of this.cs.cars) { const v = c.body.linvel(); c.was = V(v.x, v.y, v.z) }
    for (const t of [...loose, ...limbs]) if (!done.has(t) && this.#here(t)) { const v = t.body.linvel(); t.was = V(v.x, v.y, v.z) }
  }
  #medium(t, dt) {
    t.body.resetForces(false); t.body.resetTorques(false)
    t.wet = this.#swim(t.body, t.size, t.volume, dt)
    if (t.wet < 1) this.#air(t.body, t.piece ? 'box' : t.shape, t.size, t.piece ? Math.min(1, t.volume / volumeOf('box', t.size) + 0.3) : 1)
  }
  #air(body, shape, size, part) {
    const r = sub(this.wind, body.linvel()), v = len(r)
    if (v < 1.5) return
    const dir = mul(r, 1 / v), m = body.mass(), f = 0.6 * roughness[shape] * facing(shape, size, axes(body.rotation()), dir) * part * v * v
    // Something as light as paper reaches the speed of the wind at once, and no more.
    body.addForce(mul(dir, Math.min(f, (m * v) / 0.05)), false)
  }
  /** Lift and drag of water. Returns how much of the body is under water. */
  #swim(body, size, volume, dt) {
    const p = body.translation(), reach = len(size) / 2, w = this.at(p, reach)
    if (!w) { if (body.wetted) { body.wetted = false; body.setLinearDamping(0); body.setAngularDamping(body.dry ?? 0) } return 0 }
    const b = axes(body.rotation()), high = (Math.abs(b.x.y) * size.x + Math.abs(b.y.y) * size.y + Math.abs(b.z.y) * size.z) / 2, density = w.density ?? 1000
    const cells = []
    let wet = 0
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const c = add(p, out(b, V((i * size.x) / 4, (j * size.y) / 4, (k * size.z) / 4))), s = clamp((w.max.y - (c.y - high / 2)) / high, 0, 1)
      if (s > 0) { cells.push([c, s / 8]); wet += s / 8 }
    }
    if (!wet) return 0
    // A thing has to push water aside to move, so foam does not shoot out of a pool.
    const own = body.mass(), lift = density * G * volume * wet, slow = own / (own + 0.5 * density * volume * wet), felt = own * G + (lift - own * G) * slow
    for (const [c, s] of cells) body.addForceAtPoint(V(0, (felt * s) / wet), c, false)
    if (!body.wetted) { body.wetted = true; body.dry = body.angularDamping() }
    const r = sub(w.flow ?? V(), body.linvel()), v = len(r), m = own
    if (v > 0.02) { const f = 0.5 * density * facing('box', size, b, mul(r, 1 / v)) * v * v * wet * slow; body.addForce(mul(r, Math.min(f, (0.3 * m * v) / dt) / v), false) }
    // Making waves takes energy, so bobbing dies down.
    body.setLinearDamping(Math.min(1.8, 14 * wet)); body.setAngularDamping(Math.max(body.dry, Math.min(2.5, 16 * wet)))
    return wet
  }
  at(p, reach = 0) { return this.waters.find(w => p.x > w.min.x && p.x < w.max.x && p.z > w.min.z && p.z < w.max.z && p.y + reach > w.min.y && p.y - reach < w.max.y) }

  /** What water does to a car: it floats until enough has leaked in. */
  car(car, b, dt) {
    const k = car.spec.crush, long = k.nose + k.tail, w = this.at(b.p, 1.2)
    if (!w) return
    const size = V(k.width, k.height * 0.62, long), low = -car.spec.comHeight + 0.18, mid = V(0, low + size.y / 2, (k.tail - k.nose) / 2), high = (Math.abs(b.x.y) * size.x + Math.abs(b.y.y) * size.y + Math.abs(b.z.y) * size.z) / 2
    const metal = car.spec.mass / 5500, room = size.x * size.y * size.z * 0.62 * (1 - (car.flood ??= 0))
    let force = V(), torque = V(), wet = 0
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const q of [-1, 1]) {
      const arm = out(b, add(mid, V((i * size.x) / 4, (j * size.y) / 4, (q * size.z) / 4))), s = clamp((w.max.y - (b.p.y + arm.y - high / 2)) / high, 0, 1), f = V(0, (1000 * G * (metal + room) * s) / 8)
      force = add(force, f); torque = add(torque, cross(arm, f)); wet += s / 8
    }
    if (!wet) return
    // About a minute or two until a car with closed windows goes under.
    car.flood = Math.min(1, car.flood + (dt * wet) / 45)
    if (wet > 0.45) car.state.alive = false
    const r = sub(w.flow ?? V(), b.v), v = len(r), m = car.spec.mass
    if (v > 0.02) force = add(force, mul(r, Math.min(500 * 0.8 * facing('box', size, b, mul(r, 1 / v)) * v * v * wet + 0.5 * m * v * wet, (0.3 * m * v) / dt) / v))
    torque = add(torque, mul(b.w, -1.2 * m * wet))
    const was = car.state.outside
    car.state.outside = { force: add(was?.force ?? V(), force), torque: add(was?.torque ?? V(), torque) }
    car.wet = wet
  }

  /** An explosion. kg: kilograms of TNT. A gas bottle is about 5, a hand grenade 0.2. */
  blast(at, kg) {
    const { cs } = this, reach = 45 * Math.cbrt(kg), seen = []
    const meet = (p, own) => {
      const gap = sub(p, at), d = Math.max(len(gap), 0.2)
      if (d > reach) return null
      const wave = blast(kg, d), open = cs.sees(at, p, own)
      return { ...wave, pressure: wave.pressure * (open ? 1 : 0.3), impulse: wave.impulse * (open ? 1 : 0.3), dir: mul(gap, 1 / d), d }
    }
    for (const t of [...this.list.values()]) { const e = meet(t.body.translation(), t.body); if (e) seen.push([t, e]) }
    const folk = cs.people.map(p => [p, meet(p.down ? p.down.parts.UpperTorso.body.translation() : p.walker.translation(), p.walker)]).filter(x => x[1]), cars = cs.cars.map(c => [c, meet(c.body.translation(), c.body)]).filter(x => x[1])
    for (const [t, e] of seen) {
      const b = axes(t.body.rotation()), area = facing(t.shape, t.size, b, e.dir), J = e.impulse * area, joules = (J * J) / (2 * t.mass)
      if (joules > t.strong) this.shatter(t, { at: sub(t.body.translation(), mul(e.dir, Math.min(e.d, len(t.size) / 2))), joules: Math.min(joules, t.strong * 40), push: mul(e.dir, Math.min(60, J / t.mass)) })
      else if (!t.fixed) { const c = t.body.translation(); t.body.applyImpulseAtPoint(mul(e.dir, Math.min(J, 60 * t.mass)), add(c, V(0, -0.1 * t.size.y, 0.05 * t.size.x)), true); t.was = t.body.linvel() }
    }
    for (const [p, e] of folk) {
      const v = mul(add(e.dir, V(0, 0.25)), Math.min(40, (e.impulse * 0.6) / p.mass)), harm = blastHarm(e.pressure)
      if (p.down) { for (const l of Object.values(p.down.parts)) { l.body.applyImpulse(mul(v, l.body.mass()), true); l.was = l.body.linvel() } }
      else if (harm.down || len(v) > 1.5) cs.fall(p, { velocity: add(p.walker.linvel(), v), stunned: Math.max(0.6, harm.stunned) })
      cs.injure(p, harm, { blast: kg })
    }
    for (const [c, e] of cars) { const k = c.spec.crush, J = e.impulse * facing('box', V(k.width, k.height, k.nose + k.tail), axes(c.body.rotation()), e.dir); c.quiet = 0; c.body.applyImpulseAtPoint(mul(e.dir, J), add(c.body.translation(), V(0, -0.15)), true) }
    // Lamps and signs of the map bend and break off too.
    for (const [handle, i] of [...cs.info]) {
      if (!i.strength || i.thing || i.down) continue
      const c = cs.world.getCollider(handle), e = c && meet(c.translation(), null)
      if (!e) continue
      const h = i.size ?? V(0.2, 4, 0.2), area = facing('box', h, axes(c.rotation()), e.dir)
      if (e.pressure * area > i.strength) cs.topple(c, { push: mul(e.dir, Math.min(25, (e.impulse * area) / (i.mass ?? 90))) })
    }
    cs.tell('blast', { at, kg })
  }
}
