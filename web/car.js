// A whole car. The physics engine of your game moves one solid box. This
// module works out every force on it in small steps of its own, so a car drives the same at any
// frame rate. Metres, kilograms, seconds, newtons. x right, y up, z back, as in three.js.
import { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'
import { newTire, stepTire, surface, wetness } from './tire.js'
import { newCrush, stepCrush, depth } from './crush.js'
import { stepOccupant } from './occupant.js'

const G = 9.81, STEP = 1 / 480, RPM = 9.5493, RAYS = [0, 0.6, -0.6], ONE = [0]
const sign = Math.sign

export function newCar(spec) {
  const wheels = [0, 1, 2, 3].map(i => {
    const front = i < 2, left = i % 2 ? 1 : -1, axle = front ? spec.axles.front : spec.axles.rear
    return { mount: V((left * axle.track) / 2, axle.mount, axle.z), front, left, reach: axle.rest, speed: 0, spin: 0, turn: 0, angle: 0, tire: newTire(), load: axle.load, abs: false, heat: 40, flat: false, bent: 0, jam: 0, drive: spec.driven[i], grounded: false, bump: 0, along: 0 }
  })
  return { spec, wheels, crush: newCrush(spec.crush), rpm: spec.engine.idle, gear: 1, shifting: 0, since: 1, wait: 0, throttle: 0, boost: 0, steer: 0, coolant: 1, temp: 90, alive: true, water: 0, gravity: V(0, -G, 0), accel: V(), travelled: 0, occupants: {}, skid: 0, outside: null }
}

/** Start at `speed` m/s with turning wheels and a fitting gear. */
export function setSpeed(s, speed) {
  const { tire, gears: box, engine } = s.spec, turnRate = speed / tire.radius
  for (const w of s.wheels) { w.spin = turnRate; w.along = speed }
  if (speed <= 0) return
  const at = g => turnRate * box.ratios[g - 1] * box.final * RPM
  s.gear = 1
  while (s.gear < box.ratios.length && at(s.gear) > engine.redline * 0.45) s.gear++
  s.rpm = Math.max(engine.idle, at(s.gear))
}

/** Three rays per wheel. cast(origin, vector) returns { t, normal, surface, velocity } or null. */
export function feelGround(s, b, cast, coarse = false) {
  return s.wheels.map(w => {
    const axle = w.front ? s.spec.axles.front : s.spec.axles.rear, r = s.spec.tire.radius, top = add(b.p, turn(b, w.mount))
    const down = mul(b.y, -(axle.longest + r + 0.15 + Math.max(0, -dot(b.v, b.y)) / 30))
    let best = Infinity, hit = null
    for (const part of coarse ? ONE : RAYS) {
      const ahead = part * r, h = cast(sub(top, mul(b.z, ahead)), down)
      if (h && dot(h.normal, b.y) > 0.3) {
        const bottom = h.t - Math.sqrt(r * r - ahead * ahead) + r
        // What is higher than the hub can get stands beside the wheel, not under it.
        if (bottom < best && bottom > axle.shortest) { best = bottom; hit = h }
      }
    }
    return hit && { point: sub(top, mul(b.y, best)), normal: hit.normal, surface: hit.surface ?? surface(), velocity: hit.velocity }
  })
}

export function torqueAt(curve, rpm) {
  if (rpm <= curve[0][0]) return curve[0][1] * Math.max(0, rpm / curve[0][0])
  for (let i = 1; i < curve.length; i++) if (rpm <= curve[i][0]) { const [x0, y0] = curve[i - 1], [x1, y1] = curve[i]; return y0 + ((y1 - y0) * (rpm - x0)) / (x1 - x0) }
  return 0
}
function ratio(s) { const g = s.gear, box = s.spec.gears; return g === 0 ? 0 : g < 0 ? -box.reverse * box.final : box.ratios[g - 1] * box.final }

function choose(s, speed, want, dt) {
  const e = s.spec.engine, box = s.spec.gears, n = box.ratios.length
  s.since += dt
  if (s.shifting > 0) { s.shifting -= dt; return }
  if (s.gear < 1 || n < 2 || s.since < 0.35) return
  const at = g => (Math.abs(speed) / s.spec.tire.radius) * box.ratios[g - 1] * box.final * RPM, calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ** 1.3
  let g = s.gear
  if (g < n && at(g) > calm) g++
  else if (g > 1 && at(g) < e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ** 2.2 && at(g - 1) < Math.min(calm * 0.94, e.redline * 0.93)) g--
  if (g !== s.gear) { s.gear = g; s.shifting = box.shift; s.since = 0 }
}
function steering(s, b, i, speed, dt) {
  const k = s.spec.steer, v = Math.max(Math.abs(speed), 1), useful = (s.spec.wheelbase * s.spec.tire.grip * G) / (v * v) + s.spec.tire.slipY * 1.15
  let want = clamp(i.steer ?? 0, -1, 1) * Math.min(k.lock, Math.max(useful, 0.035))
  if (speed > 4) { const slide = Math.atan2(dot(b.v, b.x) + dot(b.w, b.y) * s.spec.axles.front.z, speed); if (Math.abs(slide) > 0.05) want += slide * k.assist }
  s.steer += clamp(clamp(want, -k.lock, k.lock) - s.steer, -k.rate * dt, k.rate * dt)
}

/**
 * Moves everything on by one frame.
 * input: { throttle, brake, steer, handbrake, gear?, clutch? }, 0..1, steer -1..1 (right is +).
 * Returns the mean { force, torque } in world axes about the centre of mass, without gravity,
 * and `body`, where the car would be if nothing else touched it.
 */
export function stepCar(s, start, input, ground, hits, time) {
  const k = s.spec, n = Math.max(1, Math.ceil(time / STEP - 0.01)), dt = time / n, b = { ...start }, e = k.engine, box = k.gears, r = k.tire.radius, wheels = s.wheels
  let total = V(), twist = V(), flat = false
  const fwd = -dot(b.v, b.z), hold = clamp(input.handbrake ?? 0, 0, 1), touching = !!hits?.length
  let gas = clamp(input.throttle ?? 0, 0, 1), stop = clamp(input.brake ?? 0, 0, 1)
  const manual = input.gear !== undefined && input.gear !== null
  if (manual) {
    if (input.gear !== s.gear && s.shifting <= 0) { s.gear = clamp(Math.round(input.gear), -1, box.ratios.length); s.shifting = box.shift }
  } else {
    s.wait = stop > 0 && gas === 0 && Math.abs(fwd) < 0.4 && hold === 0 ? s.wait + time : 0
    if (s.wait > 0.35 && s.gear > 0) s.gear = -1
    else if (gas > 0 && fwd > -0.6 && s.gear < 1) s.gear = 1
    if (s.gear === -1) [gas, stop] = [stop, gas]
    choose(s, fwd, gas, time)
  }
  if (!s.alive) gas = 0
  if (gas === 0 && stop === 0 && Math.abs(fwd) < 0.3 && !manual) stop = 0.4
  steering(s, b, input, fwd, time)

  const gear = ratio(s), I = k.inertia, iw = k.tire.inertia, L = k.wheelbase, esc = [0, 0, 0, 0]
  s.skid = 0
  for (let q = 0; q < n; q++) {
    let force = V(), torque = V()
    const speed = -dot(b.v, b.z), yaw = dot(b.w, b.y)
    const locked = e.idle === 0 || Math.abs(wheels.reduce((sum, w) => sum + w.drive * w.spin, 0) * gear) * RPM >= e.idle * 1.6
    let cap = Infinity
    if (k.aids.tc && gear !== 0) {
      cap = 0
      const heavy = iw + (e.inertia * gear * gear) / 2, way = sign(gear)
      for (const w of wheels) if (w.drive > 0) cap += Math.max(0, w.tire.fx * way * r + (heavy * ((Math.max(w.along * way, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r - w.spin * way)) / 0.05)
      cap /= Math.abs(gear) * box.efficiency
    }
    s.throttle += (gas - s.throttle) * Math.min(1, dt / 0.06)
    s.boost += (s.throttle - s.boost) * Math.min(1, dt / (s.throttle > s.boost ? e.lag : 0.1))
    const rpm = s.rpm, now = s.shifting > 0 || rpm > e.redline ? 0 : s.throttle, drag = e.drag[0] + e.drag[1] * rpm
    let te
    if (s.alive) {
      te = Math.min(torqueAt(e.torque, rpm) * (e.lag > 0 ? 0.55 + 0.45 * s.boost : 1) * e.scale * now, locked ? cap : Infinity) - drag * (1 - now)
      if (e.idle > 0 && rpm < e.idle * 1.1) te += (e.idle * 1.1 - rpm) * 0.35
    } else te = -drag - (rpm > 1 ? 20 : 0)

    esc.fill(0)
    if (k.aids.esc && speed > 6 && hold === 0) {
      const most = (0.95 * k.tire.grip * G) / speed, ask = clamp((-speed * s.steer) / (L * (1 + (speed / k.steer.calm) ** 2)), -most, most), off = yaw - ask
      if (Math.abs(off) > 0.09) {
        const press = Math.min((Math.abs(off) - 0.09) * 9000, 2600)
        if (off * (Math.abs(ask) > 0.02 ? sign(ask) : sign(yaw)) > 0) esc[yaw > 0 ? 1 : 0] = press
        else esc[ask > 0 ? 2 : 3] = press * 0.6
      }
    }
    const roll = [(wheels[1].reach - wheels[0].reach) * k.axles.front.bar, (wheels[3].reach - wheels[2].reach) * k.axles.rear.bar]

    for (let i = 0; i < 4; i++) {
      const w = wheels[i], axle = w.front ? k.axles.front : k.axles.rear, arm = turn(b, w.mount), g = ground[i], tire = w.tire, radius = w.flat ? r * 0.75 : r, m = k.tire.mass
      let angle = w.bent
      if (w.front && s.steer !== 0) { const t = Math.tan(s.steer); angle += Math.atan((L * t) / (L + (k.steer.ackermann * w.left * -t * axle.track) / 2)) }
      w.angle = angle
      let away = Infinity, up = 1
      const moving = g?.velocity ?? V()
      if (g) { up = dot(b.y, g.normal); if (up > 0.2) away = dot(sub(add(b.p, arm), g.point), g.normal) / up - radius }
      if (g && g.surface.rough > 0) { w.bump = g.surface.rough * (Math.sin(s.travelled * 9.7 + (i + 1) * 2.1) + 0.6 * Math.sin(s.travelled * 23.3 + (i + 1) * 4.3)) * 0.5; away -= w.bump }
      const squeeze = w.reach - away
      let fz = 0
      if (g && squeeze > 0) fz = Math.max(0, k.tire.stiffness * squeeze + 350 * (w.speed - dot(sub(add(b.v, cross(b.w, arm)), moving), g.normal) / up))
      const damp = (w.speed < 0 ? axle.bump : axle.rebound) / (1 + Math.abs(w.speed) * 0.35), short = axle.shortest + 0.02 - w.reach
      let fs = Math.max(0, axle.spring * (axle.free - w.reach)) + (w.front ? roll[0] : roll[1]) * -w.left
      if (short > 0) fs += (short * 90e3 + short * short * 1.5e6) * (w.speed > 0 ? 0.3 : 1)
      w.speed += ((fs + m * G - fz * up) / m) * dt
      w.speed /= 1 + (damp * dt) / m
      fs -= damp * w.speed
      w.reach += w.speed * dt
      if (w.reach > axle.longest) { w.reach = axle.longest; w.speed = Math.min(0, w.speed); if (fz === 0) fs = 0 }
      else if (w.reach < axle.shortest - 0.03) { w.reach = axle.shortest - 0.03; w.speed = Math.max(0, w.speed) }
      const push = mul(b.y, fs + (fz > 0 ? m * G : 0))
      force = add(force, push); torque = add(torque, cross(arm, push))
      w.load = fz; w.grounded = fz > 0
      let vx = 0
      const rolling = r - clamp(squeeze, 0, 0.05) / 3
      if (g && fz > 0) {
        let ahead = add(mul(b.z, -Math.cos(angle)), mul(b.x, Math.sin(angle)))
        ahead = unit(sub(ahead, mul(g.normal, dot(ahead, g.normal))))
        const right = cross(ahead, g.normal), v = sub(add(b.v, cross(b.w, sub(arm, mul(b.y, w.reach + radius)))), moving)
        vx = dot(v, ahead)
        const mu = k.tire.grip * g.surface.grip * wetness(g.surface, s.water, Math.abs(vx), k.tire.pressure) * (w.flat ? 0.45 : 1)
        stepTire(tire, k.tire, g.surface, mu, vx, dot(v, right), w.spin * rolling, fz, -w.left * axle.camber, dt)
        const f = add(mul(ahead, tire.fx), mul(right, tire.fy))
        force = add(force, f); torque = add(torque, cross(sub(arm, mul(b.y, w.reach + radius - axle.link)), f))
        if (tire.slip > 1.6 && Math.abs(vx) + Math.abs(w.spin * r) > 2) s.skid = Math.max(s.skid, Math.min(1, (tire.slip - 1.6) / 2))
      } else stepTire(tire, k.tire, surface(), 0, 0, 0, 0, 0, 0, dt)
      w.spin -= ((tire.fx * rolling) / iw) * dt
      w.along = vx
      let want = stop * axle.brake * (1 - 0.5 * clamp((w.heat - 450) / 400, 0, 1))
      w.abs = false
      if (k.aids.abs && Math.abs(vx) > 1.5 && fz > 0) {
        const way = sign(vx), goal = (vx * (1 - 0.95 * Math.max(tire.peakX, 0.05))) / r, most = Math.max(0, -tire.fx * way * r + (iw * (w.spin - goal) * way) / 0.012)
        w.abs = want > most; want = Math.min(want, most)
      }
      want += esc[i] + (w.front ? 0 : hold * k.brakes.hand) + w.jam
      const slow = ((want + (g && fz > 0 ? g.surface.rolling * (w.flat ? 6 : 1) * fz * r : 0.4)) / iw) * dt
      w.heat += ((want * Math.abs(w.spin)) / 4200 - (w.heat - 25) * (0.004 + Math.abs(speed) * 0.0006)) * dt
      w.spin = Math.abs(w.spin) <= slow ? 0 : w.spin - sign(w.spin) * slow
    }

    let we = rpm / RPM + (te / e.inertia) * dt
    if (gear !== 0) {
      let wg = 0, inv = 0
      for (const w of wheels) { wg += w.drive * w.spin * gear; inv += (w.drive * w.drive * gear * gear) / iw }
      let grab = e.peak * 1.6
      if (s.shifting > 0) grab = 0
      else if (!locked) grab = gas === 0 && !manual ? 0 : clamp((we * RPM - (e.idle * 1.05 + (e.launch - e.idle) * s.throttle)) * 1.1, gas > 0 ? 12 : 0, e.peak * 1.6)
      if (!locked) grab = Math.min(grab, Math.max(12, cap))
      if (wheels.some(w => w.abs && w.drive > 0)) grab = 0
      if (input.clutch) grab *= 1 - clamp(input.clutch, 0, 1)
      const pass = clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab), out = pass * gear * (pass > 0 ? box.efficiency : 1)
      we -= (pass / e.inertia) * dt
      for (const w of wheels) w.spin += ((out * w.drive) / iw) * dt
      for (const [i, j, still, part] of k.locks) {
        const a = wheels[i], c = wheels[j], most = still + part * Math.abs(out), t = clamp(((a.spin - c.spin) * iw) / 2 / dt, -most, most)
        a.spin -= (t / iw) * dt; c.spin += (t / iw) * dt
      }
    }
    s.rpm = clamp(we * RPM, 0, e.redline * 1.15)

    const flow = len(b.v)
    if (flow > 1) {
      const lift = -0.6125 * speed * speed, f = mul(b.y, lift * k.aero.front), h = mul(b.y, lift * k.aero.rear)
      force = add(add(sub(force, mul(b.v, 0.6125 * k.aero.drag * flow)), f), h)
      torque = add(torque, add(cross(mul(b.z, k.axles.front.z), f), cross(mul(b.z, k.axles.rear.z), h)))
    }
    if (touching) { const [f, t] = stepCrush(s.crush, hits, b, dt); flat ||= s.crush.flat; force = add(force, f); torque = add(torque, t) }

    if (s.outside) { force = add(force, s.outside.force); torque = add(torque, s.outside.torque) }
    total = add(total, force); twist = add(twist, torque)
    const a = mul(force, 1 / k.mass)
    b.v = add(b.v, mul(add(a, s.gravity), dt)); b.p = add(b.p, mul(b.v, dt))
    let wb = V(dot(b.w, b.x), dot(b.w, b.y), dot(b.w, b.z))
    const t = sub(V(dot(torque, b.x), dot(torque, b.y), dot(torque, b.z)), cross(wb, V(wb.x * I.x, wb.y * I.y, wb.z * I.z)))
    wb = add(wb, V((t.x / I.x) * dt, (t.y / I.y) * dt, (t.z / I.z) * dt))
    b.w = turn(b, wb)
    b.x = unit(add(b.x, mul(cross(b.w, b.x), dt)))
    const y = add(b.y, mul(cross(b.w, b.y), dt))
    b.y = unit(sub(y, mul(b.x, dot(y, b.x))))
    b.z = cross(b.x, b.y)
    s.travelled += Math.abs(speed) * dt
    s.accel = V(dot(a, b.x), dot(a, b.y) - G, dot(a, b.z))
    const people = Object.values(s.occupants)
    if (touching || len(s.accel) > 25) { const flat = V(s.accel.x, 0, s.accel.z); for (const o of people) stepOccupant(o, flat, dt, touching ? depth(s.crush, o.door > 0 ? 'right' : 'left')[1] : 0) }
    else for (const o of people) if (o.awake > 0) stepOccupant(o, V(), dt)
  }
  for (const w of wheels) w.turn = (((w.turn + w.spin * time) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  s.outside = null
  wear(s, time)
  return { force: mul(total, 1 / n), torque: mul(twist, 1 / n), body: b, flat }
}

/** What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres. */
export function wear(s, dt) {
  const c = s.crush
  if (c.worst > 0.02) {
    const mean = depth(c, 'front')[0], front = c.zones[0].columns
    if (mean > 0.18) s.coolant = Math.max(0, s.coolant - (dt * mean) / 25)
    if (mean > 0.62) s.alive = false
    for (let i = 0; i < 2; i++) {
      const deep = front[i ? 8 : 0].bent, w = s.wheels[i]
      w.bent = Math.max(Math.abs(w.bent), clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left
      if (deep > 0.5) { w.jam = 1500 * Math.min(1, (deep - 0.5) * 8); w.flat = true }
    }
  }
  s.temp += (90 + (1 - s.coolant) * 160 - s.temp) * dt * (0.01 + (0.03 * s.rpm) / 6000)
  if (s.temp > 135) s.alive = false
}
