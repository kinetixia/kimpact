import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Crashsmith } from '../web/rapier.js'
import { cars, V, len } from '../web/index.js'
await R.init()
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)
const world = () => {
  const w = new R.World({ x: 0, y: -9.81, z: 0 }), heard = [], cs = new Crashsmith(R, w, { on: (name, e) => heard.push({ name, ...e }) })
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
