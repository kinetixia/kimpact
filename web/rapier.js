// Puts the cars, people and things of kimpact into a Rapier world. Rapier moves the solid parts, this
// file asks it what the wheels and crumple zones touch and hands it the forces.
import { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'
import { surface } from './tire.js'
import { dent } from './crush.js'
import { newOccupant } from './occupant.js'
import { deriveSpec } from './spec.js'
import { newCar, feelGround, stepCar, setSpeed } from './car.js'
import { Things } from './things.js'
import { Mass, Joints, struck, landing, seated, balance, tone, newGait, walk } from './body.js'

const WORLD = 1, CELL = 2, SHELL = 4, PERSON = 8, WALKER = 16, LIGHT = 32
const groups = (member, filter) => ((member << 16) | filter) >>> 0
const axes = q => {
  const { x, y, z, w } = q
  return { x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) }
}
export const heading = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
const qmul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })
const qinv = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })
const qrot = (q, v) => { const u = V(q.x, q.y, q.z), t = mul(cross(u, v), 2); return add(add(v, mul(t, q.w)), cross(u, t)) }
/** Rotation as an axis times an angle. */
const qlog = q => { const s = Math.hypot(q.x, q.y, q.z), k = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s, Math.abs(q.w)); return s < 1e-6 ? V() : mul(V(q.x, q.y, q.z), (k * a) / s) }

export class Kimpact {
  /**
   * R: the Rapier module. world: a Rapier world with gravity (0, -9.81, 0).
   * on(event, data) hears 'crash', 'hurt', 'topple', 'ejected', 'break', 'knock', 'blast' and 'gone'.
   */
  constructor(R, world, { on = () => {}, water = 0 } = {}) {
    Object.assign(this, { R, world, on, water })
    this.cars = []; this.people = []; this.info = new Map(); this.owner = new Map(); this.known = 0; this.time = 0
    this.things = new Things(this, { heavy: groups(WORLD, 0xffff), light: groups(LIGHT, 0xffff) })
  }
  /**
   * Describe a collider of the map. surface: a material name such as 'Asphalt'. strength: newtons
   * until a post gives way, then it becomes a loose body with `mass` kilograms.
   */
  describe(collider, info = {}) {
    collider.setCollisionGroups(info.group ?? groups(WORLD, 0xffff))
    const ground = surface(info.surface)
    this.info.set(collider.handle, { ...info, name: info.surface, surface: ground })
    if (!info.thing && ground.grip < 0.75) collider.setFriction(0.6 * ground.grip)
    return collider
  }
  /**
   * A loose or fixed thing: addThing({ shape: 'box', size: { x, y, z }, material: 'Wood', position, rotation,
   * fixed, fill, velocity, color }). shape: box, ball or cylinder (standing). fill: how much of it is solid,
   * 0.12 for a crate. Weight, friction, bounce and breaking follow from the material.
   */
  addThing(options) { return this.things.add(options) }
  /** Water in a box: { min, max } in metres, max.y is the surface. flow: its speed, density: 1025 for the sea. */
  addWater(area) { this.things.waters.push(area); return area }
  /** An explosion of kg kilograms of TNT. */
  blast(at, kg = 1) { this.things.blast(at, kg) }
  get wind() { return this.things.wind }
  set wind(v) { this.things.wind = V(v.x, v.y, v.z) }
  /** Is there nothing solid between two points? */
  sees(from, to, own) {
    const gap = sub(to, from), d = len(gap)
    if (d < 0.3) return true
    const h = this.world.castRay(new this.R.Ray(from, mul(gap, 1 / d)), d - 0.1, true, undefined, groups(CELL, WORLD | CELL | LIGHT), undefined, own, c => !this.info.get(c.handle)?.thing || this.info.get(c.handle).thing.mass > 200)
    return !h
  }
  /** Hurts a person. harm: as blow(), struck() or landing() return it. */
  injure(p, harm, by = {}) {
    if (harm.down && !p.down) this.fall(p, { stunned: Math.max(0.6, harm.stunned) })
    this.#harm(p, harm, by)
  }
  #adopt() {
    if (this.world.colliders.len() === this.known) return
    this.world.forEachCollider(c => { if (c.collisionGroups() === 0xffffffff) this.describe(c, this.info.get(c.handle)) })
    this.known = this.world.colliders.len()
  }

  addCar(card, { position = V(), angle = 0, speed = 0, driver = true, belted = true } = {}) {
    const { R, world } = this, spec = deriveSpec(card), state = newCar(spec), c = state.crush, k = spec.crush, I = spec.inertia
    const q = heading(angle), b = axes(q), p = add(position, V(0, spec.comHeight, 0))
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(...Object.values(mul(b.z, -speed))).setCcdEnabled(true).setCanSleep(false)
      .setAdditionalMassProperties(spec.mass, V(), I, { x: 0, y: 0, z: 0, w: 1 }))
    const cell = world.createCollider(R.ColliderDesc.cuboid(c.cell.x / 2, c.cell.y / 2, c.cell.z / 2).setTranslation(c.middle.x, c.middle.y, c.middle.z).setDensity(0).setFriction(0.45).setRestitution(0.05).setCollisionGroups(groups(CELL, WORLD | CELL | LIGHT)), body)
    // People meet the outside of the car: bumper, bonnet, windscreen, roof.
    const w = k.width / 2 - 0.03, low = 0.2 - spec.comHeight, waist = k.height * 0.6 - spec.comHeight, lip = k.height * 0.48 - spec.comHeight, roof = k.height - spec.comHeight, cowl = -k.nose + k.nose * 0.52
    const hull = [], both = (y, z, x = w) => hull.push(-x, y, z, x, y, z)
    both(low, -k.nose + 0.05, w * 0.9); both(lip, -k.nose + 0.02, w * 0.85); both(waist, cowl); both(low, k.tail - 0.05); both(waist, k.tail - 0.05)
    const lower = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON | LIGHT)), body)
    hull.length = 0
    both(waist - 0.02, cowl, w * 0.92); both(roof, cowl + (roof - waist) * 1.5, w * 0.72); both(roof, k.tail - 0.55, w * 0.72); both(waist - 0.02, k.tail - 0.1, w * 0.92)
    const upper = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON | LIGHT)), body)
    const car = { kind: 'car', card, spec, state, body, cell, shell: [lower, upper], input: { throttle: 0, brake: 0, steer: 0, handbrake: driver ? 0 : 1 }, quiet: 0, hurt: new Set(), jolt: 0 }
    if (driver) state.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false, door: -1 })
    for (const x of [cell, lower, upper]) this.owner.set(x.handle, car)
    if (speed) setSpeed(state, speed)
    this.cars.push(car)
    return car
  }
  /** Where the car is: centre of mass, speeds and axes. */
  frame(car) { const { body } = car; return { p: body.translation(), v: body.linvel(), w: body.angvel(), ...axes(body.rotation()) } }

  #cast(from, dir, far, own, mask) {
    const { R, world } = this
    const h = world.castRayAndGetNormal(new R.Ray(from, dir), far, true, undefined, groups(CELL, mask), undefined, own)
    return h && { t: h.timeOfImpact, normal: h.normal, collider: h.collider }
  }
  #ground(car, b) {
    return feelGround(car.state, b, (from, down) => {
      const far = len(down), h = this.#cast(from, mul(down, 1 / far), far, car.body, WORLD | CELL)
      if (!h || h.t <= 0) return null
      const other = h.collider.parent()
      return { t: h.t, normal: h.normal, surface: this.info.get(h.collider.handle)?.surface ?? surface('Metal'), velocity: other?.isDynamic() ? other.velocityAtPoint(add(from, mul(down, h.t / far))) : undefined }
    })
  }
  #zones(car, b, dt, bodies) {
    const hits = []
    car.state.crush.zones.forEach((q, i) => {
      const a = turn(b, q.axis), into = dot(b.v, a), near = this.cars.some(o => o !== car && len(sub(o.body.translation(), b.p)) < 9)
      if (into < 0.4 && !near) return
      const far = q.depth + len(b.v) * dt * 1.5 + 0.05 + (near ? 1.2 : 0)
      q.columns.forEach((c, j) => {
        const from = add(b.p, turn(b, c.at)), h = this.#cast(from, a, far, car.body, WORLD | CELL)
        // Ramps and kerbs belong to the wheels.
        if (!h || h.normal.y > 0.6 || dot(h.normal, a) > -0.2) return
        const point = add(from, mul(a, h.t)), other = this.owner.get(h.collider.handle), key = other ?? h.collider.handle
        let o = bodies.get(key)
        if (!o) {
          const parent = h.collider.parent(), loose = parent?.isDynamic(), info = this.info.get(h.collider.handle)
          o = { id: key, thing: info?.thing, collider: h.collider, parent: loose ? parent : null, velocity: loose ? parent.velocityAtPoint(point) : V(), mass: loose ? parent.mass() : Infinity, strength: info?.strength, points: V(), count: 0 }
          if (other) {
            // The faster one of two cars works out the crash for both.
            const back = { ...o, car: other }, face = this.#facing(other, h.normal)
            Object.assign(back, { depth: face.depth, base: face.base, rate: face.rate, face })
            o = back
          }
          bodies.set(key, o)
        }
        if (o.car && o.car.leads === car) return
        if (!o.car && h.t > q.depth + len(sub(b.v, o.velocity)) * dt * 1.5 + 0.05) return
        o.points = add(o.points, point); o.count++
        hits.push({ zone: i, column: j, point, normal: h.normal, body: o })
      })
    })
    return hits
  }
  #facing(car, normal) {
    const b = axes(car.body.rotation())
    let best = -2, zone
    for (const q of car.state.crush.zones) { const f = dot(turn(b, q.axis), normal); if (f > best) { best = f; zone = q } }
    return zone
  }

  /** Call right before world.step(). dt has to be the world's time step. */
  step(dt) {
    const { world } = this
    this.time += dt
    this.#adopt()
    this.things.step(dt)
    // Decide once per frame who leads in each pair.
    for (const car of this.cars) car.leads = null
    for (const a of this.cars) for (const c of this.cars) {
      if (a === c) continue
      const gap = sub(c.body.translation(), a.body.translation()), d = len(gap)
      if (d < 9 && dot(a.body.linvel(), gap) / d > dot(c.body.linvel(), mul(gap, -1)) / d + (this.cars.indexOf(a) > this.cars.indexOf(c) ? 1e-6 : 0)) a.leads = c
    }
    for (const car of this.cars) this.#drive(car, dt)
    for (const p of this.people) this.#live(p, dt)
  }
  #drive(car, dt) {
    const b = this.frame(car), s = car.state, bodies = new Map()
    s.water = this.water
    const idle = !s.occupants.driver && len(b.v) < 0.05 && len(b.w) < 0.05 && !s.outside
    car.quiet = idle ? car.quiet + dt : 0
    // A parked car costs nothing until something comes near.
    const near = () => this.cars.some(o => o !== car && !(o.quiet > 1) && len(sub(o.body.translation(), b.p)) < 8 + len(o.body.linvel()) * 0.4) || this.people.some(p => p.down && len(sub(p.down.parts.LowerTorso.body.translation(), b.p)) < 4)
    if (car.quiet > 1.5 && !near() && !this.things.at(b.p, 1.2)) { if (!car.body.isSleeping()) car.body.sleep(); return }
    this.things.car(car, b, dt)
    const ground = this.#ground(car, b), hits = this.#zones(car, b, dt, bodies), before = s.crush.worst
    const out = stepCar(s, b, car.input, ground, hits.length ? hits : null, dt)
    car.body.resetForces(false); car.body.resetTorques(false)
    // Forces, not impulses: Rapier spreads them over its substeps the same way as gravity.
    car.body.addForce(out.force, true)
    car.body.addTorque(out.torque, true)
    car.jolt = len(V(s.accel.x, 0, s.accel.z)) / 9.81
    for (const o of bodies.values()) {
      if (!o.count) continue
      const at = mul(o.points, 1 / o.count)
      if (o.thing) {
        // A thing breaks or takes the blow. A pane or a crate does not stop a car.
        const v = sub(b.v, o.velocity)
        if ((o.impulse || o.broken) && this.things.hit(o.thing, { at, mass: car.spec.mass, velocity: v })) continue
        if (o.thing.fixed) continue
      }
      if (o.broken && !o.parent) this.#topple(o, at, car)
      if (!o.impulse) continue
      if (o.car) {
        const other = o.car, f = mul(o.impulse, 1 / dt), was = other.state.outside, ob = this.frame(other), arm = sub(at, ob.p)
        other.state.outside = { force: add(was?.force ?? V(), f), torque: add(was?.torque ?? V(), cross(arm, f)) }
        for (const h of hits) if (h.body === o && h.theirs > 0) {
          const l = sub(h.point, ob.p), n = mul(h.normal, -1), local = v => V(dot(v, ob.x), dot(v, ob.y), dot(v, ob.z))
          dent(other.state.crush, local(l), local(n), h.theirs)
        }
      } else if (o.parent) o.parent.applyImpulseAtPoint(o.impulse, at, true)
    }
    if (s.crush.worst > before + 0.02) this.on('crash', { car, crush: s.crush.worst, g: car.jolt, at: hits[0]?.point ?? b.p })
    for (const [seat, o] of Object.entries(s.occupants)) {
      if (o.ejected && !car.hurt.has(seat)) { car.hurt.add(seat); this.on('ejected', { car, seat, velocity: add(b.v, turn(b, o.ejected)), harm: seated(o) }) }
      else if (o.headG > 25 && o.awake <= 0) { this.on('hurt', { car, seat, harm: seated(o), hic: o.hic, chest: o.chestG }); Object.assign(o, { hic: 0, headG: 0, chestG: 0 }) }
    }
  }
  #topple(o, at, car) {
    const info = this.info.get(o.collider.handle)
    if (!info || info.down) return
    info.down = true
    const { R, world } = this, old = o.collider, p = old.translation(), q = old.rotation(), mass = info.mass ?? 90
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true))
    const desc = new R.ColliderDesc(old.shape).setMass(mass).setFriction(0.6).setCollisionGroups(groups(WORLD, 0xffff))
    const fresh = world.createCollider(desc, body)
    this.info.set(fresh.handle, { ...info, strength: undefined })
    world.removeCollider(old, false)
    const v = car.body.linvel()
    body.applyImpulseAtPoint(mul(v, mass * 0.6), at, true)
    this.on('topple', { body, collider: fresh, info, old: old.handle })
  }

  /** A person who walks, staggers, falls and gets hurt. */
  addPerson({ position = V(), angle = 0, height = 1.76, mass = 75, health = 100 } = {}) {
    const { R, world } = this, h = height
    const walker = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x, position.y + h / 2, position.z).lockRotations().setLinearDamping(0).setCanSleep(false))
    const capsule = world.createCollider(R.ColliderDesc.capsule(h / 2 - 0.24, 0.24).setMass(mass).setFriction(0).setRestitution(0).setCollisionGroups(groups(WALKER, WORLD | WALKER | CELL | LIGHT)), walker)
    const person = { kind: 'person', walker, capsule, height: h, mass, health, want: V(), angle, gait: newGait(), phase: 0, legs: 0, down: null, falling: 0, standing: false, stagger: 0, rising: 0 }
    this.owner.set(capsule.handle, person)
    this.people.push(person)
    return person
  }
  #live(p, dt) {
    if (p.rising > 0) p.rising = Math.max(0, p.rising - dt)
    if (p.down) return this.#lie(p, dt)
    const at = p.walker.translation(), v = p.walker.linvel(), foot = this.#cast(at, V(0, -1), p.height / 2 + 0.12, p.walker, WORLD | CELL | LIGHT)
    // A car about to hit: become a body now, so that the blow meets limbs and not a post.
    for (const car of this.cars) {
      const b = this.frame(car), k = car.spec.crush, rel = sub(at, b.p), l = V(dot(rel, b.x), dot(rel, b.y), dot(rel, b.z))
      const closing = sub(b.v, v), lv = V(dot(closing, b.x), 0, dot(closing, b.z)), ahead = V(l.x - lv.x * dt * 2, l.y, l.z - lv.z * dt * 2)
      const inside = q => Math.abs(q.x) < k.width / 2 + 0.24 && q.z > -k.nose - 0.24 && q.z < k.tail + 0.24 && Math.abs(q.y) < 1.8
      if (!inside(ahead) && !inside(l)) continue
      const speed = len(lv)
      if (speed < 1.4) {
        // Slow cars just push people aside.
        const side = Math.abs(l.x) > k.width / 2 - 0.1 ? mul(b.x, Math.sign(l.x)) : mul(b.z, Math.sign(l.z))
        if (inside(l)) p.walker.setLinvel(add(mul(side, speed + 0.6), V(0, v.y)), true)
        continue
      }
      const harm = struck(speed)
      this.fall(p, { velocity: v, stunned: harm.stunned, hit: true })
      this.#harm(p, harm, { car, speed })
      return
    }
    const flat = V(v.x, 0, v.z), pool = this.things.at(at, p.height / 2), deep = pool ? clamp((pool.max.y - at.y + p.height / 2) / p.height, 0, 1) : 0
    p.wet = deep
    if (deep > 0.45) p.falling = Math.min(p.falling, 4)
    if (deep > 0.78) {
      // Swimming: the head stays up, slow strokes.
      p.standing = false
      const want = mul(p.want, 0.6 / Math.max(1, len(p.want))), up = clamp((pool.max.y - p.height * 0.36 - at.y) * 2.5, -1.2, 1.2), k = 1 - Math.exp(-dt * 2.5)
      p.walker.setLinvel(V(v.x + (want.x + (pool.flow?.x ?? 0) - v.x) * k, v.y + (up - v.y) * (1 - Math.exp(-dt * 6)) + 9.81 * dt, v.z + (want.z + (pool.flow?.z ?? 0) - v.z) * k), true)
      p.gait.velocity = flat; p.phase += dt * 0.7
      return
    }
    if (foot) {
      if (!p.standing && p.falling > 4) {
        const harm = landing(p.falling)
        if (harm.down) this.fall(p, { velocity: flat, stunned: harm.stunned })
        this.#harm(p, harm, { speed: p.falling })
        p.falling = 0; p.standing = true
        if (p.down) return
      }
      p.standing = true; p.falling = 0
      // A push that the legs did not ask for.
      const push = len(sub(flat, p.gait.velocity))
      if (push > 1.5) {
        const [how, steps] = balance(push, p.height, p.legs)
        if (how === 'fall') return void this.fall(p, { velocity: v })
        if (how === 'stagger') p.stagger = steps * 0.32
        p.gait.velocity = flat
      }
      p.stagger = Math.max(0, p.stagger - dt)
      const grip = Math.min(1, this.info.get(foot.collider.handle)?.surface.grip ?? 1)
      const [now] = walk(p.gait, p.stagger ? mul(p.gait.velocity, 0.6) : p.rising ? V() : deep > 0.1 ? mul(p.want, 1 - 0.75 * deep) : p.want, dt, grip, p.legs)
      const lift = (p.height / 2 - foot.t) * 12
      p.walker.setLinvel(V(now.x, clamp(lift, -3, 3), now.z), true)
      if (len(now) > 0.2) { const goal = Math.atan2(-now.x, -now.z); let d = goal - p.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); p.angle += clamp(d, -7 * dt, 7 * dt) }
      p.phase += len(now) * dt
    } else { p.standing = false; p.falling = Math.max(p.falling, -v.y); p.gait.velocity = flat }
  }
  #harm(p, harm, by) {
    if (harm.damage < 0.5) return
    p.health = Math.max(0, p.health - harm.damage)
    p.legs = Math.max(p.legs, harm.legs)
    this.on('hurt', { person: p, harm, ...by })
  }

  /** From standing to a loose body. pose: rotations per bone, relative to the parent, optional. */
  fall(p, { velocity, stunned = 0.6 } = {}) {
    if (p.down) return
    const { R, world } = this, h = p.height, at = p.walker.translation(), base = sub(at, V(0, h / 2)), q0 = heading(p.angle), v = velocity ?? p.walker.linvel()
    const parts = {}, joints = []
    const bone = (name, y, x, half, r, share, z = 0) => {
      const c = add(base, qrot(q0, V(x * h, y * h, z * h)))
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(q0).setLinvel(v.x, v.y, v.z).setAngularDamping(0.6).setCcdEnabled(true))
      const shape = half > 0 ? R.ColliderDesc.capsule(half * h, r * h) : R.ColliderDesc.ball(r * h)
      const col = world.createCollider(shape.setMass(share * p.mass).setFriction(0.62).setRestitution(0).setCollisionGroups(groups(PERSON, WORLD | SHELL | PERSON | LIGHT)), body)
      this.owner.set(col.handle, p)
      parts[name] = { body, rest: V(x * h, y * h, z * h) }
    }
    bone('LowerTorso', 0.545, 0, 0.02, 0.075, Mass.LowerTorso)
    bone('UpperTorso', 0.72, 0, 0.055, 0.085, Mass.UpperTorso)
    bone('Head', 0.935, 0, 0.015, 0.05, Mass.Head)
    for (const [side, k] of [['Left', -1], ['Right', 1]]) {
      bone(side + 'UpperArm', 0.735, k * 0.115, 0.065, 0.026, Mass.UpperArm)
      bone(side + 'LowerArm', 0.55, k * 0.115, 0.075, 0.02, Mass.LowerArm + Mass.Hand)
      bone(side + 'UpperLeg', 0.4, k * 0.052, 0.085, 0.042, Mass.UpperLeg)
      bone(side + 'LowerLeg', 0.165, k * 0.052, 0.1, 0.03, Mass.LowerLeg + Mass.Foot)
    }
    const joint = (name, a, c, spot) => {
      const A = parts[a], C = parts[c], s = mul(spot, h), k = Joints[name.replace(/^(Left|Right)/, '')], out = name.startsWith('Left') ? -1 : 1
      const data = k.bend ? R.JointData.revolute(sub(s, A.rest), sub(s, C.rest), V(1)) : R.JointData.spherical(sub(s, A.rest), sub(s, C.rest))
      if (k.bend) { data.limitsEnabled = true; data.limits = k.bend.map(d => (d * Math.PI) / 180) }
      const j = world.createImpulseJoint(data, A.body, C.body, true)
      j.setContactsEnabled(false)
      joints.push({ a: A.body, c: C.body, k, out, j })
    }
    joint('Waist', 'LowerTorso', 'UpperTorso', V(0, 0.61)); joint('Neck', 'UpperTorso', 'Head', V(0, 0.86))
    for (const [side, k] of [['Left', -1], ['Right', 1]]) {
      joint(side + 'Shoulder', 'UpperTorso', side + 'UpperArm', V(k * 0.115, 0.81)); joint(side + 'Elbow', side + 'UpperArm', side + 'LowerArm', V(k * 0.115, 0.63))
      joint(side + 'Hip', 'LowerTorso', side + 'UpperLeg', V(k * 0.052, 0.52)); joint(side + 'Knee', side + 'UpperLeg', side + 'LowerLeg', V(k * 0.052, 0.285))
    }
    p.walker.setEnabled(false)
    p.down = { parts, joints, since: 0, stunned, still: 0, from: V(at.x, at.y, at.z) }
    this.known = -1
  }
  #lie(p, dt) {
    const d = p.down
    d.since += dt
    const alive = p.health > 0, power = alive ? tone(d.since, d.stunned) : 0.02
    for (const { a, c, k, out } of d.joints) {
      const qa = a.rotation(), qc = c.rotation(), rel = qmul(qinv(qa), qc), turnv = qlog(rel), spin = sub(c.angvel(), a.angvel())
      // Soft tissue brakes every movement, muscles pull back to the middle.
      // Solved implicitly, and apart for bending and twisting: a forearm weighs little, weighs next
      // to nothing around its own axis, and would start to shake otherwise.
      const m = c.mass(), soft = (stiff, damp, heavy) => 1 / (1 + (damp * dt + stiff * dt * dt) / heavy), long = qrot(rel, V(0, -1))
      const pull = k.strong * power * 1.2, damp = k.slack * (1 + power * 3), local = qrot(qinv(qa), spin), want = add(mul(turnv, -pull), mul(local, -damp))
      const twist = mul(long, dot(want, long)), swing = sub(want, twist), heavy = 0.4 * m * (0.09 * p.height) ** 2
      let t = add(mul(swing, soft(pull, damp, heavy)), mul(twist, soft(pull, damp, 0.4 * m * (0.022 * p.height) ** 2)))
      if (k.cone) {
        // Neck and waist point up, but the cone works the same either way.
        const rad = Math.PI / 180, mid = unit(V(out * Math.sin(k.tilt[1] * rad), -1, -Math.sin(k.tilt[0] * rad))), off = Math.acos(clamp(dot(long, mid), -1, 1)) - k.cone * rad
        const axis = cross(long, mid), l = len(axis)
        if (off > 0 && l > 1e-4) { const n = mul(axis, 1 / l), stiff = k.strong * 6, d = k.strong * 0.12; t = add(t, mul(n, (stiff * Math.min(off, 0.4) - d * Math.min(0, dot(local, n))) * soft(stiff, d, heavy))) }
      }
      const world = mul(qrot(qa, t), dt)
      c.applyTorqueImpulse(world, true); a.applyTorqueImpulse(mul(world, -1), true)
    }
    const hip = d.parts.LowerTorso.body, v = len(hip.linvel())
    d.still = v < 0.25 ? d.still + dt : 0
    if (alive && d.still > 0.6 && d.since > d.stunned + 1.2) this.rise(p)
  }
  rise(p) {
    const d = p.down, hip = d.parts.LowerTorso.body.translation(), chest = d.parts.UpperTorso.body.translation(), g = this.#cast(add(hip, V(0, 0.4)), V(0, -1), 3, undefined, WORLD), y = g ? hip.y + 0.4 - g.t : hip.y
    p.angle = Math.atan2(-(chest.x - hip.x), -(chest.z - hip.z))
    this.#clear(p)
    p.walker.setEnabled(true); p.walker.setTranslation(V(hip.x, y + p.height / 2 + 0.02, hip.z), true); p.walker.setLinvel(V(), true)
    p.gait = newGait(); p.rising = 1.4; p.falling = 0; p.standing = true
  }
  #clear(p) {
    for (const { body } of Object.values(p.down.parts)) { for (let i = 0; i < body.numColliders(); i++) this.owner.delete(body.collider(i).handle); this.world.removeRigidBody(body) }
    p.down = null
  }
  remove(x) {
    if (x.kind === 'thing') this.things.remove(x)
    else if (x.kind === 'car') { for (const c of [x.cell, ...x.shell]) this.owner.delete(c.handle); this.world.removeRigidBody(x.body); this.cars = this.cars.filter(c => c !== x) }
    else { if (x.down) this.#clear(x); this.owner.delete(x.capsule.handle); this.world.removeRigidBody(x.walker); this.people = this.people.filter(c => c !== x) }
  }
}
