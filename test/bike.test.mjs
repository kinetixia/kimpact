import test from 'node:test'
import assert from 'node:assert/strict'
import { Motorcycle } from '../web/motorcycle.js'
test('a bike banks, turns right and stops at the wall', () => {
  const b = new Motorcycle()
  for (let n = 0; n < 100; n++) b.step(1 / 60, { steer: 0.1, throttle: 1 }, () => true)
  assert.ok(b.x > 0 && b.z < 0 && b.lean > 0)
  const z = b.z
  b.step(1 / 60, { throttle: 1 }, () => false)
  assert.equal(b.z, z)
  assert.equal(b.speed, 0)
})
test('a side impact releases only the damaged mirror and leaves shared models intact', async () => {
  const T = await import('three')
  const { Look } = await import('../web/three.js')
  const { detach } = await import('../web/debris.js')
  const { cars, deriveSpec, newCar } = await import('../web/index.js')
  const spec = deriveSpec(cars.Hatchback),
    state = newCar(spec),
    look = new Look(T, { detail: 0.36 })
  const car = look.car(spec),
    other = look.car(spec)
  const count = (view) => view.body.reduce((n, p) => n + p.mesh.geometry.index.count, 0)
  const before = count(car)
  state.crush.zones.find((z) => z.name === 'left').columns[0].bent = 0.14
  const parts = detach(car, state.crush)
  assert.equal(parts.length, 1)
  assert.equal(parts[0].name, 'mirror')
  assert.ok(parts[0].center.x < 0)
  assert.ok(count(car) < before)
  assert.equal(count(other), before)
  assert.equal(detach(car, state.crush).length, 0)
})
