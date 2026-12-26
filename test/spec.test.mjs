import test from 'node:test'
import assert from 'node:assert/strict'
import { Hatchback, cars } from '../web/cars.js'
import { checkCard, deriveSpec } from '../web/spec.js'

test('default idle is applied before calculating torque', () => {
  for (const card of Object.values(cars)) {
    const k = { ...card }
    delete k.idle
    const engine = deriveSpec(k).engine
    assert.equal(engine.idle, 800)
    assert.ok(engine.torque.flat().every(Number.isFinite))
    assert.deepEqual(engine.torque, deriveSpec({ ...k, idle: 800 }).engine.torque)
    assert.ok(!('idle' in k))
  }
})
test('invalid drivetrains are rejected before simulation', () => {
  for (const change of [
    { gears: [0] },
    { gears: [Infinity] },
    { gears: [-2] },
    { tyre: '0/45 R17' },
    { tyre: 'bad' },
    { idle: NaN },
    {
      torqueCurve: [
        [2, 1],
        [2, 3],
      ],
    },
    {
      torqueCurve: [
        [1, NaN],
        [3, 4],
      ],
    },
  ]) {
    const card = { ...Hatchback, ...change }
    assert.ok(checkCard(card))
    assert.throws(() => deriveSpec(card))
  }
})
