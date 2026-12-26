import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Kimpact } from '../web/rapier.js'
import { cars, V, len } from '../web/index.js'
await R.init()
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)
const world = () => {
  const w = new R.World({ x: 0, y: -9.81, z: 0 }), heard = [], cs = new Kimpact(R, w, { on: (name, e) => heard.push({ name, ...e }) })
  w.timestep = 1 / 60
  cs.describe(w.createCollider(R.ColliderDesc.cuboid(500, 0.5, 500).setTranslation(0, -0.5, 0)), { surface: 'Asphalt' })
  return { w, cs, heard, go(s, each) { for (let i = 0; i < s * 60; i++) { cs.step(1 / 60); w.step(); if (each?.(i / 60)) return i / 60 } } }
}
const speed = b => len(b.linvel())
test('a car in Rapier drives like on the test track', () => {
  const { cs, go } = world(), car = cs.addCar(cars.Hatchback)
  go(1); near(car.body.translation().y, car.spec.comHeight, 0.01, 'height at rest')
  car.input.throttle = 1
  near(go(12, () => speed(car.body) >= 100 / 3.6), 8.4, 0.3, '0-100')
})
test('two equal cars head-on share the damage, a hit from behind keeps the momentum', () => {
  let { cs, go } = world(), a = cs.addCar(cars.Hatchback, { speed: 50 / 3.6 }), b = cs.addCar(cars.Hatchback, { position: V(0, 0, -12), angle: Math.PI, speed: 50 / 3.6 })
  go(1.2); near(a.state.crush.worst, b.state.crush.worst, 0.05, 'crush'); assert.ok(a.state.crush.worst > 0.4); assert.ok(speed(a.body) < 3)
  ;({ cs, go } = world()); a = cs.addCar(cars.Hatchback, { speed: 14 }); b = cs.addCar(cars.Hatchback, { position: V(0, 0, -7), driver: false })
  a.body.setLinvel(V(0, 0, -14), true); go(0.6); const sum = -a.body.linvel().z - b.body.linvel().z
  assert.ok(sum > 11 && sum < 14.2, `momentum ${sum}`); assert.ok(b.state.crush.worst > 0.1)
})
test('a parked car sleeps until somebody comes', () => {
  const { cs, go } = world(), car = cs.addCar(cars.Sedan, { driver: false })
  go(4); assert.ok(car.body.isSleeping()); cs.addCar(cars.Hatchback, { position: V(0, 0, 12), speed: 10 }); go(1.2); assert.ok(!car.body.isSleeping()); assert.ok(car.state.crush.worst > 0.05)
})
test('a person walks, is thrown further by a faster car, and gets up after a slow one', () => {
  const thrown = kmh => {
    const { cs, go, heard } = world(), p = cs.addPerson({ position: V(0, 0, -6) }), car = cs.addCar(cars.Hatchback, { speed: kmh / 3.6 })
    let far = 0
    go(6, t => { car.input.brake = t > 0.6 ? 1 : 0; if (p.down) far = Math.max(far, -6 - p.down.parts.LowerTorso.body.translation().z) })
    return { far, health: p.health, up: !p.down, heard: heard.filter(e => e.name === 'hurt').length }
  }
  const slow = thrown(25), fast = thrown(60)
  assert.ok(slow.up && slow.health > 75 && slow.heard === 1, JSON.stringify(slow)); assert.ok(fast.far > slow.far + 4 && fast.health < 40, JSON.stringify([slow, fast]))
  const { cs, go } = world(), p = cs.addPerson({}); p.want = V(1.4); go(3); near(p.walker.translation().x, 4, 0.4, 'walked')
})
test('a post breaks off', () => {
  const { w, cs, go, heard } = world()
  cs.describe(w.createCollider(R.ColliderDesc.cylinder(3.5, 0.1).setTranslation(0, 3.5, -8)), { surface: 'Metal', strength: 60e3, mass: 95 })
  const car = cs.addCar(cars.Hatchback, { speed: 16 }); go(1.5); assert.ok(heard.some(e => e.name === 'topple')); assert.ok(speed(car.body) > 7)
})
test('a car does not climb planters and low walls, but takes a kerb', () => {
  const drive = (height, x, fixed, v) => {
    const { w, cs, go } = world(), size = V(1.2, height, 1.2), position = V(x, height / 2 + 0.01, -6)
    if (fixed) cs.describe(w.createCollider(R.ColliderDesc.cuboid(0.6, height / 2, 0.6).setTranslation(x, height / 2, -6)), { surface: 'Concrete' })
    else cs.addThing({ size, position, material: 'Metal', mass: 240, breaks: false })
    const car = cs.addCar(cars.Hatchback, { speed: v }); car.input.throttle = 0.4
    let tilt = 0
    go(5, () => { const q = car.body.rotation(); tilt = Math.max(tilt, Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z))) * 57.3) })
    return { tilt, z: car.body.translation().z }
  }
  for (const h of [0.3, 0.45, 0.6]) for (const x of [0.3, 0.75, 1.1]) for (const fixed of [false, true]) { const { tilt } = drive(h, x, fixed, 3.5); assert.ok(tilt < 9, `${fixed ? 'wall' : 'planter'} ${h} m high at ${x}: tilted ${tilt} degrees`) }
  const kerb = drive(0.15, 0.75, true, 3.5); assert.ok(kerb.z < -20 && kerb.tilt < 7, JSON.stringify(kerb))
})
test('a listener can be wrapped', () => {
  const { cs } = world(), heard = [], was = cs.on
  cs.on = (name, e) => { was(name, e); heard.push(name) }
  cs.blast(V(0, 1, 0), 0.1); assert.deepEqual(heard, ['blast'])
})
test('a car that hits a wall at any speed stays there', () => {
  for (const name of ['Hatchback', 'Sedan', 'Van', 'Tiny']) for (const v of [15, 25, 28, 30, 32, 35, 40]) for (const thick of [0.04, 0.7]) {
    const { w, cs, go } = world()
    cs.describe(w.createCollider(R.ColliderDesc.cuboid(6, 0.65, thick / 2).setTranslation(0, 0.65, -12)), { surface: 'Concrete' })
    const car = cs.addCar(cars[name], { speed: v }); let back = 0
    go(1.5, () => { back = Math.max(back, car.body.linvel().z) })
    assert.ok(back < 4 && car.body.translation().z > -12, `${name} at ${v} m/s, wall ${thick} m: came back with ${back} m/s, at ${car.body.translation().z}`)
  }
})

test('the origin belongs to exactly one paused sector', () => {
  const { w, cs } = world()
  try {
    const car = cs.addCar(cars.Hatchback, { position: V(0, 3, 0) })
    const negative = { min: { x: -64, z: -64 }, max: { x: 0, z: 0 } }
    const positive = { min: { x: 0, z: 0 }, max: { x: 64, z: 64 } }
    cs.pause(negative)
    assert.ok(car.body.isEnabled())
    cs.pause(positive)
    assert.ok(!car.body.isEnabled())
    cs.resume(positive)
    assert.ok(car.body.isEnabled())
  } finally { w.free() }
})
