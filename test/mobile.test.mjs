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

import { checkCard, deriveSpec } from '../web/spec.js'
test('motorcycle cards retain the rider mass and reject invalid dimensions independently of cars', () => {
  for (const mass of [262,275]) {
    const card = { bike:true, mass, wheelbase:1.36, length:2.06, width:0.76, height:1.15, track:0.16, kw:118, nm:114, idle:1300, redline:13500, final:4.3, drive:'rwd', tyre:'150/60 R17', gears:[2.6,2.03,1.67,1.44,1.28,1.17] }
    assert.equal(checkCard(card), null)
    const spec = deriveSpec(card)
    assert.equal(spec.mass,mass)
    assert.equal(spec.inertia.z,mass)
    assert.match(checkCard({...card,bike:false}),/mass/)
    assert.match(checkCard({...card,track:0}),/track/)
    assert.match(checkCard({...card,mass:90}),/mass/)
  }
})
test('steering profiles suppress noise and recover from invalid samples without losing braking', () => {
 const prefs={deadzone:0.1,curve:0.8,response:0.7}
 const steer=(t,p)=>driveInput({},1,t,false,5,1/30,p).steer
 assert.equal(steer(.08,prefs),0)
 assert.ok(steer(.5,prefs)<steer(.5))
 assert.equal(steer(-1,prefs),-steer(1,prefs))
 const c=driveInput({steer:NaN,throttle:NaN},-1,NaN,false,Infinity,1/30,prefs)
 assert.equal(c.steer,0)
 assert.equal(c.throttle,0)
 assert.equal(c.brake,1)
})
