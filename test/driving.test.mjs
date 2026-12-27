import test from 'node:test'
import assert from 'node:assert/strict'
import { balanceBike, driveFallback, bikeEngines } from '../web/driving.js'
test('rider leans consistently across frame rates and can lift either wheel', () => {
  const simulate = (hz) => {
    const c = { v: 12, rate: 0.25, m: { id: 'stunt' } }
    for (let i = 0; i < hz; i++) balanceBike(c, 1 / hz, 1, 1)
    return c
  }
  const a = simulate(30),
    b = simulate(60)
  assert.ok(a.up2 > 0.6 && Math.abs(a.lean - b.lean) < 1e-8)
  assert.equal(bikeEngines.stunt.mass, 262)
  for (let i = 0; i < 60; i++) balanceBike(b, 1 / 60, -1, 1)
  assert.ok(b.up2 < 0)
})
test('fallback uses short collision steps and a bounded time after a pause', () => {
  const c = { m: { vmax: 42, pull: 3, base: 2, mid: 0, L: 4, w: 0.8, R: 0.3 }, x: 0, z: 0, h: 0, v: 25 }
  let probes = 0
  driveFallback(c, 5, 0, 0, false, {
    nearest: () => [0],
    height: () => 0,
    bump: () => {
      probes++
      return false
    },
  })
  assert.ok(c.x <= 2.5 && c.x > 2 && probes >= 21)
})
