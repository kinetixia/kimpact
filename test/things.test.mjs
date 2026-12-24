import { test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Kimpact } from '../web/rapier.js'
import * as K from '../web/index.js'
const { V, len, cars, material, shatter, volumeOf, toughness, share } = K
await R.init()
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)
const world = () => {
  const w = new R.World(V(0, -9.81)), heard = [], k = new Kimpact(R, w, { on: (name, e) => heard.push({ name, ...e }) })
  w.timestep = 1 / 60
  k.describe(w.createCollider(R.ColliderDesc.cuboid(99, 1, 99).setTranslation(0, -1, 0)), { surface: 'Concrete' })
  return { w, k, heard, count: name => heard.filter(e => e.name === name).length, go(s, each) { for (let i = 0; i < s * 60; i++) { k.step(1 / 60); w.step(); each?.(i / 60) } } }
}
const brick = V(0.25, 0.065, 0.12), crate = { material: 'Wood', size: 0.6, fill: 0.11 }, pane = V(1, 1, 0.004), there = (k, t) => [...k.things.list.values()].includes(t)

test('pieces add up to the thing they came from', () => {
  for (const [name, shape, size, fill] of [['Glass', 'box', pane, 1], ['Brick', 'box', brick, 1], ['Wood', 'box', V(1, 0.1, 0.02), 1], ['Wood', 'box', V(0.6, 0.6, 0.6), 0.11]]) for (const seed of [1, 2, 3]) {
    const l = shatter(material(name), shape, size, { fill, seed, force: 3, at: V(0.1, 0.02, 0) }), v = l.reduce((a, p) => a + p.volume, 0), want = volumeOf(shape, size) * fill
    assert.ok(l.length > 1); near(v / want, 1, 0.01, `${name} volume`)
    const c = l.reduce((a, p) => K.add(a, K.mul(p.centre, p.volume / v)), V()); near(len(c), 0, 0.002, `${name} middle`)
  }
})
test('things break from the height the numbers say, and not from half of it', () => {
  for (const [name, size, fill] of [['Glass', pane, 1], ['Brick', brick, 1], ['Wood', V(0.6, 0.6, 0.6), 0.11]]) {
    const m = material(name), kg = volumeOf('box', size) * fill * m.density, height = toughness(m, 'box', size, fill) / share(m, material('Concrete')) / kg / 9.81
    for (const [k, want] of [[0.5, 0], [1.6, 1]]) { const s = world(); s.k.addThing({ material: name, size, fill, position: V(0, size.y / 2 + height * k, 0) }); s.go(0.3 + Math.sqrt((2 * height * k) / 9.81)); assert.equal(s.count('break'), want, `${name} from ${(height * k).toFixed(2)} m`) }
  }
})
test('a brick goes through a window, a slow football does not', () => {
  const at = (what, speed) => { const s = world(), w = s.k.addThing({ material: 'Glass', size: pane, position: V(0, 1.2, 0), fixed: true }), t = s.k.addThing({ ...what, position: V(0, 1.3, 2), velocity: V(0, 0.8, -speed) }); s.go(0.5); return [there(s.k, w), t.body.translation().z] }
  const [w1, z1] = at({ material: 'Brick', size: brick }, 12), [w2, z2] = at({ material: 'Rubber', shape: 'ball', size: 0.22, fill: 0.066 }, 7)
  assert.ok(!w1 && z1 < -1, `brick at ${z1}`); assert.ok(w2 && z2 > 0, `ball at ${z2}`)
})
test('what is lighter than water floats, at the depth of its density', () => {
  const s = world(); s.k.addWater({ min: V(-9, 0, -9), max: V(9, 3, 9) })
  const wood = s.k.addThing({ material: 'Wood', size: 0.4, position: V(-3, 3.4, 0) }), ice = s.k.addThing({ material: 'Ice', size: 0.4, position: V(0, 3.4, 0), breaks: false }), steel = s.k.addThing({ material: 'Metal', size: 0.3, position: V(3, 3.4, 0) }), p = s.k.addPerson({ position: V(0, 1, 4) }), car = s.k.addCar(cars.Hatchback, { position: V(0, 3.2, -4) })
  s.go(15); near(wood.wet, 0.6, 0.05, 'wood'); near(ice.wet, 0.917, 0.05, 'ice'); assert.ok(steel.body.translation().y < 0.2); assert.ok(p.walker.translation().y + 0.88 > 3, 'head above water'); assert.ok(car.body.translation().y > 2.4, 'a car floats at first'); assert.ok(len(wood.body.linvel()) < 0.02)
  s.go(75); assert.ok(car.body.translation().y < 1.6, 'and sinks later'); assert.equal(car.state.alive, false)
})
test('a blast gets weaker with distance', () => {
  near(K.blast(1, 1).pressure / 1000, 1000, 150, 'kPa at 1 m'); near(K.blast(1, 10).pressure / 1000, 10, 2, 'kPa at 10 m')
  const at = d => { const s = world(), p = s.k.addPerson({ position: V(d, 0, 0) }), c = s.k.addThing({ ...crate, position: V(0, 0.3, d) }); s.go(0.2); s.k.blast(V(0, 0.5, 0), 5); s.go(2); return [p.health, there(s.k, c)] }
  const [h1, c1] = at(1.5), [h2, c2] = at(40)
  assert.ok(h1 < 30 && !c1, `close: ${h1}`); assert.ok(h2 === 100 && c2)
})
test('a car ploughs through crates and keeps its momentum', () => {
  const s = world(); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) s.k.addThing({ ...crate, position: V((x - 1) * 0.62, 0.3 + y * 0.6, -10) })
  s.go(1); assert.equal(s.count('break'), 0, 'a stack stands')
  const car = s.k.addCar(cars.Hatchback, { speed: 14 }); s.go(1.5)
  near(len(car.body.linvel()), 12.6, 1, 'speed after'); assert.ok(car.state.crush.worst < 0.15); assert.ok(s.count('break') > 0)
})
test('wind takes a box and leaves a brick', () => {
  const s = world(); s.k.wind = V(20); const a = s.k.addThing({ material: 'Cardboard', size: 0.4, fill: 0.09, position: V(0, 0.2, 0) }), b = s.k.addThing({ material: 'Brick', size: brick, position: V(0, 0.033, 3) })
  s.go(3); assert.ok(a.body.translation().x > 5); assert.ok(Math.abs(b.body.translation().x) < 0.1)
})
test('a brick on the head hurts', () => { const s = world(), p = s.k.addPerson(); s.go(0.2); s.k.addThing({ material: 'Brick', size: brick, position: V(0, 9, 0) }); s.go(2); assert.ok(p.health < 95 && p.health > 0, `health ${p.health}`) })
test('there is a limit to the number of pieces', () => { const s = world(); s.k.things.most = 40; for (let i = 0; i < 8; i++) s.k.addThing({ material: 'Glass', size: pane, position: V(i * 2 - 8, 3, 0) }); s.go(2); assert.equal(s.count('break'), 8); assert.ok(s.k.things.pieces.length <= 40); assert.equal(s.w.colliders.len(), s.k.things.list.size + 1) })
