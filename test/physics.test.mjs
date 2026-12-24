import { test } from 'node:test'
import assert from 'node:assert/strict'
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
