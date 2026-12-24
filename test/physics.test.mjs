import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kit } from '../sim/kit.mjs'
import * as K from '../web/index.js'
import { measure, stop, crash, fit } from '../src/track.mjs'
const { V, cars } = K
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)

test('the hatchback does what the road test measured', () => {
  const m = measure(cars.Hatchback), r = cars.Hatchback.real
  near(m.to50, r.to50, 0.2, '0-50'); near(m.to100, r.to100, 0.15, '0-100'); near(m.to130, r.to130, 0.8, '0-130'); near(m.top, r.top, 4, 'top speed'); near(m.stop100, r.stop100, 0.5, 'braking')
  assert.ok(stop(cars.Hatchback, 100, { water: 0.5 }) > m.stop100 * 1.2, 'wet roads are longer')
})
test('frame rate does not change the physics', () => {
  const at = [30, 60, 144, 240].map(hz => [stop(cars.Hatchback, 100, { hz }), crash(cars.Hatchback, 56, { hz }).crush])
  for (const k of [0, 1]) { const l = at.map(a => a[k]); assert.ok(Math.max(...l) - Math.min(...l) < l[0] * 0.02, l.join(' ')) }
})
test('crashes hurt more when they are faster, and without a belt', () => {
  const at = (kmh, belted) => crash(cars.Hatchback, kmh, { belted }).damage
  assert.ok(at(20, true) < 5); assert.ok(at(56, true) > at(30, true)); assert.ok(at(90, true) > 90)
  for (const kmh of [30, 56, 70]) assert.ok(at(kmh, false) > at(kmh, true), `no belt at ${kmh}`)
  assert.ok(crash(cars.Hatchback, 60, { post: 0.2, strength: 60e3 }).broke, 'a lamp post gives way')
  near(K.Injury.pedestrian(68), 0.5, 0.15, 'pedestrian risk at 68 km/h')
  near(2 * (K.Mass.UpperArm + K.Mass.LowerArm + K.Mass.Hand + K.Mass.UpperLeg + K.Mass.LowerLeg + K.Mass.Foot) + K.Mass.Head + K.Mass.UpperTorso + K.Mass.LowerTorso, 1, 0.002, 'body weight')
})
test('fit finds a car from three measured numbers', () => {
  const m = measure(fit({ ...cars.Sedan, real: { to100: 7.1, top: 235, stop100: 36 } }))
  near(m.to100, 7.1, 0.15, '0-100'); near(m.top, 235, 5, 'top'); near(m.stop100, 36, 0.6, 'braking')
})
test('Luau and JavaScript are the same physics', () => {
  const plan = t => (t < 4 ? [1, 0, 0, 0] : t < 5.5 ? [0.5, 0, 1, 0] : t < 6.5 ? [0.2, 0, -1, 0] : t < 8 ? [0, 1, 0.3, 0] : t < 9 ? [0, 0, 0.5, 1] : [1, 0, 0, 0]), steps = Array.from({ length: 60 * 11 }, (_, i) => plan(i / 60)), job = kit()
  for (const name of Object.keys(cars)) for (const z of name === 'Hatchback' ? [null, -30] : [null]) {
    const luau = job(`local Car, Spec, Tire, Occupant = load("Car"), load("Spec"), load("Tire"), load("Occupant")
      local spec = Spec.derive(load(arg.name)) local c = Car.new(spec) c.occupants.a = Occupant.new()
      local b = { p = vector.create(0, spec.comHeight, 0), v = vector.zero, w = vector.zero, x = vector.create(1, 0, 0), y = vector.create(0, 1, 0), z = vector.create(0, 0, 1) }
      local road, up, wall = Tire.surface("Asphalt"), vector.create(0, 1, 0), { velocity = vector.zero, mass = math.huge }
      local function cast(o, d) local len = vector.magnitude(d) local t = if d.y < 0 then o.y / -d.y * len else -1 if t >= 0 and t <= len then return t, up, road end return nil end
      local out = {}
      for i, s in arg.steps do
        local hits = {}
        if arg.z then for zi, q in c.crush.zones do local a = b.x * q.axis.x + b.y * q.axis.y + b.z * q.axis.z if a.z < -0.2 then for ci, k in q.columns do
          local from = b.p + b.x * k.at.x + b.y * k.at.y + b.z * k.at.z local t = (arg.z - from.z) / a.z
          if t < q.depth + vector.magnitude(b.v) / 40 + 0.05 then table.insert(hits, { zone = zi, column = ci, point = from + a * t, normal = vector.create(0, 0, 1), body = wall }) end end end end end
        local _, _, after = Car.step(c, b, { throttle = s[1], brake = s[2], steer = s[3], handbrake = s[4] }, Car.feel(c, b, cast), if #hits > 0 then hits else nil, 1 / 60)
        b = after
        if i % 60 == 0 then table.insert(out, { b.p.x, b.p.y, b.p.z, b.v.x, b.v.z, c.rpm / 1000, c.crush.worst, c.occupants.a.hic / 100 }) end
      end return host.encode(out)`, { name, steps, z })
    const spec = K.deriveSpec(cars[name]), c = K.newCar(spec), wall = { velocity: V(), mass: Infinity }, road = K.surface('Asphalt')
    c.occupants.a = K.newOccupant()
    let b = { p: V(0, spec.comHeight, 0), v: V(), w: V(), x: V(1), y: V(0, 1), z: V(0, 0, 1) }
    const cast = (o, d) => { const l = K.len(d), t = d.y < 0 ? (o.y / -d.y) * l : -1; return t >= 0 && t <= l ? { t, normal: V(0, 1), surface: road } : null }
    steps.forEach((s, i) => {
      const hits = []
      if (z !== null) c.crush.zones.forEach((q, zone) => { const a = K.turn(b, q.axis); if (a.z < -0.2) q.columns.forEach((k, column) => { const from = K.add(b.p, K.turn(b, k.at)), t = (z - from.z) / a.z; if (t < q.depth + K.len(b.v) / 40 + 0.05) hits.push({ zone, column, point: K.add(from, K.mul(a, t)), normal: V(0, 0, 1), body: wall }) }) })
      b = K.stepCar(c, b, { throttle: s[0], brake: s[1], steer: s[2], handbrake: s[3] }, K.feelGround(c, b, cast), hits.length ? hits : null, 1 / 60).body
      if ((i + 1) % 60 === 0) [b.p.x, b.p.y, b.p.z, b.v.x, b.v.z, c.rpm / 1000, c.crush.worst, c.occupants.a.hic / 100].forEach((v, n) => near(v, luau[(i + 1) / 60 - 1][n], 0.02, `${name}${z ? ' into a wall' : ''}, second ${(i + 1) / 60}, value ${n}`))
    })
  }
})
