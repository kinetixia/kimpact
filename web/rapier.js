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

const NAMED = { asphalt: 'Asphalt', grass: 'Grass', cobble: 'Cobblestone' }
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
   * @param {object} R
   * @param {object} world
   * @param {{on?:(event:string,data:any)=>void,water?:number,frame?:{target?:number,level:number}}} [options]
   * R: the Rapier module. world: a Rapier world with gravity (0, -9.81, 0).
   * on(event, data) hears 'crash', 'hurt', 'topple', 'ejected', 'break', 'knock', 'blast' and 'gone'.
   */
  constructor(R, world, { on = () => {}, water = 0, frame = null } = {}) {
    Object.assign(this, { R, world, water, pacer: frame, droppedTime: 0, substeps: 0, ears: new Set(), before: [], rest: 0, focus: null, reach: 170, holes: new Set(), queue: [] })
    this.on = on
    this.cars = []; this.people = []; this.info = new Map(); this.owner = new Map(); this.known = 0; this.time = 0
    this.things = new Things(this, { heavy: groups(WORLD, 0xffff), light: groups(LIGHT, 0xffff) })
  }
  /** Your own listener. `ears` holds more of them, for effects, the map or another module. */
  set on(f) { this.mine = f }
  get on() { return this.mine }
  tell = (name, e) => { this.mine?.(name, e); for (const f of this.ears) f(name, e) }

  /**
   * Call once per drawn frame instead of step() and world.step(). It takes fixed steps, as many as the
   * time needs, and smooths what is drawn in between, so a car moves evenly on every screen.
   * Functions in `before` run ahead of each step and get its length.
   */
  advance(dt) {
    const h = this.world.timestep
    this.substeps = 0
    if (!Number.isFinite(dt) || !Number.isFinite(h) || h <= 0) return
    const elapsed = this.rest + Math.max(0, dt)
    // Keep the solver timestep and interpolation phase intact. Only discard
    // whole excess steps on overloaded frames (e.g. after a WebView stall).
    const nominal = Math.ceil(1 / ((this.pacer?.target || 30) * h))
    const limit = this.pacer ? Math.min(5, Math.max(2, nominal + (this.pacer.level === 3 ? 0 : 1))) : 5
    const excess = Math.max(0, Math.floor((elapsed + 1e-9) / h) - limit)
    this.rest = this.pacer ? Math.max(0, elapsed - excess * h) : Math.min(elapsed, h * 5)
    this.droppedTime += Math.max(0, elapsed - this.rest)
    let moved = false
    while (this.rest >= h - 1e-9) {
      if (this.rest < 2 * h - 1e-9) this.#remember()
      for (const f of this.before) f(h)
      this.step(h); this.world.step(); this.substeps++; this.rest = Math.max(0, this.rest - h); moved = true
    }
    this.#smooth(this.rest / h, moved)
  }
  /** Where to draw a car, a thing or a standing person now: { position, rotation }. */
  where(x) { const b = x.body ?? x.walker; return x.shown ?? { position: b.translation(), rotation: b.rotation() } }
  *#moving() {
    for (const c of this.cars) if (!c.away) yield [c, c.body]
    for (const p of this.people) if (!p.away) { if (p.down) for (const l of Object.values(p.down.parts)) yield [l, l.body]; else yield [p, p.walker] }
    for (const t of this.things.list.values()) if (!t.fixed && (!t.body.isSleeping() || t.shown)) yield [t, t.body]
  }
  #remember() { for (const [x, b] of this.#moving()) { x.last = { position: b.translation(), rotation: b.rotation() }; x.next = null } }
  #smooth(k, moved) {
    for (const [x, b] of this.#moving()) {
      if (moved || !x.next) x.next = { position: b.translation(), rotation: b.rotation() }
      const a = x.last ?? x.next, c = x.next, p = a.position, q = c.position, r = a.rotation, s = c.rotation
      // Whatever was put somewhere else jumps there.
      if (a === c || b.isSleeping() || Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z) > 4) { x.shown = c; if (b.isSleeping() && x.kind === 'thing') x.shown = x.last = null; continue }
      const w = r.x * s.x + r.y * s.y + r.z * s.z + r.w * s.w < 0 ? -1 : 1, t = { x: r.x + (s.x * w - r.x) * k, y: r.y + (s.y * w - r.y) * k, z: r.z + (s.z * w - r.z) * k, w: r.w + (s.w * w - r.w) * k }, l = Math.hypot(t.x, t.y, t.z, t.w)
      x.shown = { position: V(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k), rotation: { x: t.x / l, y: t.y / l, z: t.z / l, w: t.w / l } }
    }
  }
  /** Far from `focus` everything stands still and costs nothing, so the map there may be missing too. */
  #range() {
    const f = this.focus, far = (x, p) => {
      for (const { min, max } of this.holes) if (p.x >= min.x && p.x < max.x && p.z >= min.z && p.z < max.z) return true
      if (!f) return false
      const d = Math.hypot(p.x - f.x, p.z - f.z); return d > this.reach * (x.away ? 1 : 1.08) }
    const set = (x, body, on) => { if (!!x.away === !on) return; x.away = !on; body.setEnabled(on); x.last = x.next = x.shown = null }
    for (const c of this.cars) set(c, c.body, !far(c, c.body.translation()))
    for (const p of this.people) if (p.down) for (const l of Object.values(p.down.parts)) set(l, l.body, !far(p, p.down.parts.LowerTorso.body.translation()))
    for (const p of this.people) if (p.seat) continue; else if (p.down) p.away = p.down.parts.LowerTorso.away; else set(p, p.walker, !far(p, p.walker.translation()))
    for (const t of this.things.list.values()) if (!t.fixed && !t.body.isSleeping() || t.away) set(t, t.body, !far(t, t.body.translation()))
    this.ranged = !!f || this.holes.size > 0
  }

  /** Part of the map has no ground yet, or no longer: whatever is in this box { min: { x, z }, max: { x, z } } waits. */
  pause(box) { this.holes.add(box); this.#range() }
  resume(box) { this.holes.delete(box); this.#range() }
  /**
   * Solid ground and walls from a list of boxes { surface, tag, box: [w, h, d], position, rotation }, as cobblecat
   * writes them. each: how many per step, so that a new sector of the map does not cost a frame.
   */
  /**
   * @param {any} solids
   * @param {{each?:number,done?:(ground:any)=>void}} [options]
   */
  addGround(solids, { each = Infinity, done } = {}) {
    const g = { colliders: [], left: [...solids], each, done, ready: false }
    this.queue.push(g); this.#lay(g)
    return g
  }
  removeGround(g) { this.queue = this.queue.filter(q => q !== g); g.left = []; for (const c of g.colliders.splice(0)) this.forget(c) }
  /** Takes a collider of the map away. */
  forget(c) { if (this.world.getCollider(c.handle) !== c) return; if (this.world.colliders.len() === this.known) this.known--; this.info.delete(c.handle); this.world.removeCollider(c, false) }
  #lay(g) {
    const { R, world } = this
    const current = world.colliders.len() === this.known
    for (const s of g.left.splice(0, g.each)) {
      const [x, y, z] = s.position, [a, b, c, w] = s.rotation ?? [0, 0, 0, 1], [i, j, k] = s.box
      g.colliders.push(this.describe(world.createCollider(R.ColliderDesc.cuboid(i / 2, j / 2, k / 2).setTranslation(x, y, z).setRotation({ x: a, y: b, z: c, w })), { surface: NAMED[s.surface] ?? s.surface, tag: s.tag }))
    }
    // Every new ground collider was already described above.
    if (current) this.known = world.colliders.len()
    if (g.left.length) return
    this.queue = this.queue.filter(q => q !== g); g.ready = true; g.done?.(g)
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
    const car = { kind: 'car', card, spec, state, body, cell, shell: [lower, upper], input: { throttle: 0, brake: 0, steer: 0, handbrake: driver ? 0 : 1 }, quiet: 0, hurt: new Set(), jolt: 0, away: false }
    if (driver) state.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false, door: -1 })
    for (const x of [cell, lower, upper]) this.owner.set(x.handle, car)
    if (speed) setSpeed(state, speed)
    car.now = this.frame(car)
    this.cars.push(car)
    return car
  }
  /** Where the car is: centre of mass, speeds and axes. */
  frame(car) { const { body } = car; return { p: body.translation(), v: body.linvel(), w: body.angvel(), ...axes(body.rotation()) } }
  /** Is anything solid inside the box that these rays run through? One question instead of ten rays. */
  #empty(car, b, q, a, far) {
    const lo = V(Infinity, Infinity, Infinity), hi = V(-Infinity, -Infinity, -Infinity)
    for (const c of q.columns) {
      const o = turn(b, c.up === car.spec.crush.low ? sub(c.at, V(0, car.spec.crush.lip)) : c.at)
      for (const k of ['x', 'y', 'z']) { const s = b.p[k] + o[k], e = s + a[k] * far; lo[k] = Math.min(lo[k], s, e); hi[k] = Math.max(hi[k], s, e) }
    }
    let empty = true
    this.world.collidersWithAabbIntersectingAabb(mul(add(lo, hi), 0.5), add(mul(sub(hi, lo), 0.5), V(0.02, 0.02, 0.02)), c => {
      if (c.handle === car.cell.handle || c.handle === car.shell[0].handle || c.handle === car.shell[1].handle || !((c.collisionGroups() >>> 16) & (WORLD | CELL))) return true
      return (empty = false)
    })
    return empty
  }

  #cast(from, dir, far, own, mask) {
    const { R, world } = this
    const h = world.castRayAndGetNormal(new R.Ray(from, dir), far, true, undefined, groups(CELL, mask), undefined, own)
    return h && { t: h.timeOfImpact, normal: h.normal, collider: h.collider }
  }
  #ground(car, b) {
    // One ray per wheel is enough for traffic in the distance.
    const f = this.focus, coarse = !!f && Math.hypot(b.p.x - f.x, b.p.z - f.z) > 70
    return feelGround(car.state, b, (from, down) => {
      const far = len(down), h = this.#cast(from, mul(down, 1 / far), far, car.body, WORLD | CELL)
      if (!h || h.t <= 0) return null
      const other = h.collider.parent()
      return { t: h.t, normal: h.normal, surface: this.info.get(h.collider.handle)?.surface ?? surface('Metal'), velocity: other?.isDynamic() ? other.velocityAtPoint(add(from, mul(down, h.t / far))) : undefined }
    }, coarse)
  }
  #zones(car, b, dt, bodies) {
    const hits = []
    const near = this.cars.some(o => o !== car && len(sub(o.now.p, b.p)) < 9)
    car.state.crush.zones.forEach((q, i) => {
      const a = turn(b, q.axis), into = dot(b.v, a)
      if (into < 0.4 && !near) return
      const far = q.depth + len(b.v) * dt * 1.5 + 0.05 + (near ? 1.2 : 0)
      if (this.#empty(car, b, q, a, far)) return
      q.columns.forEach((c, j) => {
        const from = add(b.p, turn(b, c.at)), wall = h => h && h.normal.y <= 0.6 && dot(h.normal, a) <= -0.2
        let h = this.#cast(from, a, far, car.body, WORLD | CELL)
        // A planter or a low wall is caught by the lower edge of the bumper, before the wheels climb it.
        if (!wall(h) && c.up === car.spec.crush.low) h = this.#cast(sub(from, mul(b.y, car.spec.crush.lip)), a, far, car.body, WORLD | CELL)
        // Ramps and kerbs belong to the wheels.
        if (!wall(h)) return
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
    for (const g of [...this.queue]) this.#lay(g)
    this.#adopt()
    if ((this.focus || this.ranged) && !((this.turn = (this.turn ?? 0) + 1) % 12)) this.#range()
    this.things.step(dt)
    // Ask Rapier once where every car is, then decide who leads in each pair.
    const cars = this.ranged ? this.cars.filter(c => !c.away) : this.cars
    for (const car of cars) { car.now = this.frame(car); car.leads = null }
    for (let i = 0; i < cars.length; i++) for (let j = 0; j < cars.length; j++) {
      const a = cars[i].now, c = cars[j].now, x = c.p.x - a.p.x, z = c.p.z - a.p.z
      if (i === j || x * x + z * z > 81) continue
      const gap = sub(c.p, a.p), d = len(gap)
      if (d < 9 && dot(a.v, gap) / d > dot(c.v, mul(gap, -1)) / d + (i > j ? 1e-6 : 0)) cars[i].leads = cars[j]
    }
    for (const car of cars) this.#drive(car, dt)
    for (const p of this.people) if (!p.away) this.#live(p, dt)
  }
  #drive(car, dt) {
    const b = car.now, s = car.state, bodies = new Map()
    s.water = this.water
    const idle = !s.occupants.driver && len(b.v) < 0.05 && len(b.w) < 0.05 && !s.outside
    car.quiet = idle ? car.quiet + dt : 0
    // A parked car costs nothing until something comes near.
    const near = () => this.cars.some(o => o !== car && !(o.quiet > 1) && len(sub(o.now.p, b.p)) < 8 + len(o.now.v) * 0.4) || this.people.some(p => p.down && len(sub(p.down.parts.LowerTorso.body.translation(), b.p)) < 4)
    if (car.quiet > 1.5 && !near() && !this.things.at(b.p, 1.2)) { if (!car.body.isSleeping()) car.body.sleep(); return }
    this.things.car(car, b, dt)
    const ground = this.#ground(car, b), hits = this.#zones(car, b, dt, bodies), before = s.crush.worst
    const out = stepCar(s, b, car.input, ground, hits.length ? hits : null, dt)
    car.body.resetForces(false); car.body.resetTorques(false)
    // Forces, not impulses: Rapier spreads them over its substeps the same way as gravity.
    // Only when the crumple zone is used up and the cabin itself meets the wall it has to be an impulse. Otherwise
    // Rapier's contact stops the car first and the rest of the force throws it back.
    if (out.flat) { car.body.applyImpulse(mul(out.force, dt), true); car.body.applyTorqueImpulse(mul(out.torque, dt), true) }
    else { car.body.addForce(out.force, true); car.body.addTorque(out.torque, true) }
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
      if (o.broken && !o.parent) { const v = b.v; this.topple(o.collider, { at, push: mul(v, 0.6) }) }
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
    if (s.crush.worst > before + 0.02) this.tell('crash', { car, crush: s.crush.worst, g: car.jolt, at: hits[0]?.point ?? b.p })
    for (const [seat, o] of Object.entries(s.occupants)) {
      if (o.ejected && !car.hurt.has(seat)) { car.hurt.add(seat); this.tell('ejected', { car, seat, velocity: add(b.v, turn(b, o.ejected)), harm: seated(o) }) }
      else if (o.headG > 25 && o.awake <= 0) { this.tell('hurt', { car, seat, harm: seated(o), hic: o.hic, chest: o.chestG }); Object.assign(o, { hic: 0, headG: 0, chestG: 0 }) }
    }
  }
  /** A post, a lamp or a sign of the map breaks off. push: how fast it is thrown, in m/s, at the point `at`. */
  topple(old, { at = old.translation(), push = V() } = {}) {
    const info = this.info.get(old.handle)
    if (!info || info.down) return
    info.down = true
    const { R, world } = this, p = old.translation(), q = old.rotation(), mass = info.mass ?? 90
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true))
    const desc = new R.ColliderDesc(old.shape).setMass(mass).setFriction(0.6).setCollisionGroups(groups(WORLD, 0xffff))
    const fresh = world.createCollider(desc, body)
    const was = old.handle
    this.info.delete(was); world.removeCollider(old, false)
    this.info.set(fresh.handle, { ...info, strength: undefined })
    body.applyImpulseAtPoint(mul(push, mass), at, true)
    this.tell('topple', { body, collider: fresh, info, old: was })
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
      const b = car.now, k = car.spec.crush, rel = sub(at, b.p)
      if (rel.x * rel.x + rel.z * rel.z > 100) continue
      const l = V(dot(rel, b.x), dot(rel, b.y), dot(rel, b.z))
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
    this.tell('hurt', { person: p, harm, ...by })
  }

  /** From standing to a loose body. pose: rotations per bone, relative to the parent, optional. */
  /**
   * @param {any} p
   * @param {{velocity?:{x:number,y:number,z:number},stunned?:number}} [options]
   */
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
  /**
   * Puts a car, a person or a thing somewhere else, at rest. position is what addCar, addPerson and addThing take:
   * the ground under a car, the feet of a person. Whoever was lying stands there.
   */
  place(x, position, angle) {
    const p = V(position.x, position.y ?? 0, position.z), body = x.body ?? x.walker, q = angle === undefined ? null : heading(angle)
    if (x.kind === 'person') {
      if (x.down) { this.#clear(x); x.walker.setEnabled(!x.seat); x.away = !!x.seat }
      Object.assign(x, { gait: newGait(), rising: 0, falling: 0, stagger: 0, angle: angle ?? x.angle }); p.y += x.height / 2
    } else {
      if (x.kind === 'car') { p.y += x.spec.comHeight; x.quiet = 0; setSpeed(x.state, 0) }
      if (q) body.setRotation(q, true)
      body.setAngvel(V(), true)
    }
    body.setTranslation(p, true); body.setLinvel(V(), true); x.last = x.next = x.shown = null
    if (x.kind === 'car') x.now = this.frame(x)
  }
  /** Where the feet of a person are now, smoothed. Of somebody lying: the ground under the hips, roughly. */
  feet(p) { const { x, y, z } = this.where(p.down ? p.down.parts.LowerTorso : p).position; return V(x, y - (p.down ? 0.12 : p.height / 2), z) }
  remove(x) {
    if (x.kind === 'thing') this.things.remove(x)
    else if (x.kind === 'car') { for (const c of [x.cell, ...x.shell]) this.owner.delete(c.handle); this.world.removeRigidBody(x.body); this.cars = this.cars.filter(c => c !== x) }
    else { if (x.down) this.#clear(x); this.owner.delete(x.capsule.handle); this.world.removeRigidBody(x.walker); this.people = this.people.filter(c => c !== x) }
  }
}

/** Rate-independent touch steering. Pass the car's input, signed pedals, m/s and seconds.
 * Braking stays immediate. Leave tire and traction limits to the car model. */
export function driveInput(input, gas, turn, hand, speed, dt, { deadzone = 0, curve = 0.38, response = 1 } = {}) {
  const v = Number.isFinite(speed) ? Math.abs(speed) : 0
  if (!Number.isFinite(gas)) gas = 0
  const raw = Number.isFinite(turn) ? clamp(turn, -1, 1) : 0
  const zone = Number.isFinite(deadzone) ? clamp(deadzone, 0, 0.9) : 0
  const x = Math.sign(raw) * Math.max(0, Math.abs(raw) - zone) / (1 - zone)
  const blend = Number.isFinite(curve) ? clamp(curve, 0, 1) : 0.38
  const target = x * (1 - blend + blend * Math.abs(x))
  const old = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0
  const returning = old * target < 0 || Math.abs(target) < Math.abs(old)
  const tau = returning ? 0.061 : (0.087 + Math.min(v, 38) * 0.0026) / (Number.isFinite(response) ? clamp(response, 0.25, 4) : 1)
  const time = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0
  input.steer = target + (old - target) * Math.exp(-time / tau)
  if (target === 0 && Math.abs(input.steer) < 0.001) input.steer = 0
  const pedal = clamp(gas, 0, 1)
  input.throttle = pedal + Math.min(0, (Number.isFinite(input.throttle) ? clamp(input.throttle, 0, 1) : 0) - pedal) * Math.exp(-time / 0.075)
  input.brake = clamp(-gas, 0, 1)
  input.handbrake = hand || (!gas && v < 0.9) ? 1 : 0
  return input
}
