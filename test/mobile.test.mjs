import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Kimpact, driveInput } from '../web/rapier.js'
test('a pause never lengthens the physics step or loses the fractional phase', () => {
  const h = 1 / 60, frame = { level: 3, target: 30 }
  let steps = 0
  const k = new Kimpact({}, { timestep: h, step() { steps++ } }, { frame })
  k.step = dt => assert.equal(dt, h)
  k.advance(h * 8.5)
  assert.equal(steps, 2)
  assert.ok(Math.abs(k.droppedTime - h * 6) < 1e-8)
  k.advance(h * 0.5)
  assert.equal(steps, 3)
  k.advance(NaN)
  assert.equal(steps, 3)
})
test('touch response matches across rates, softens at speed and releases on braking', () => {
  function steer(hz, speed) {
    const input = { steer: 0 }
    for (let i = 0; i < hz / 10; i++) driveInput(input, 1, 0.5, false, speed, 1 / hz)
    return input
  }
  const a = steer(30, 25), b = steer(60, 25)
  assert.ok(Math.abs(a.steer - b.steer) < 1e-8 && a.steer < steer(30, 1).steer)
  assert.ok(a.throttle > 0 && a.throttle < 1)
  driveInput(a, -1, 0, false, 25, 1 / 30)
  assert.equal(a.brake, 1)
  assert.equal(a.throttle, 0)
  assert.ok(a.steer < b.steer)
})
