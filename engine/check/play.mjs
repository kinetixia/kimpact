// The scenes of Main.cs once more in Rapier, to compare the two.
import R from '@dimforge/rapier3d-compat'
import { Kimpact } from '../../web/rapier.js'
import { V, len } from '../../web/vec.js'
import { cars } from '../../web/cars.js'
import { depth } from '../../web/crush.js'

export async function play() {
  await R.init()
  const seen = {}, say = (n, v) => { seen[n] ??= v }
  const scene = (until, start, each) => {
    const world = new R.World(V(0, -9.81, 0)), hear = {}, k = new Kimpact(R, world, { on: (n, e) => hear[n]?.(e) })
    const block = (s, p, info = {}) => k.describe(world.createCollider(R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2).setTranslation(p.x, p.y, p.z)), info)
    k.floor = block(V(4000, 1, 4000), V(0, -0.5), { surface: 'Asphalt' })
    const s = start(k, block, hear)
    for (let t = 1 / 60; t < until; t += 1 / 60) { k.step(1 / 60); world.step(); each?.(k, t, s) }
    world.free()
  }
  const crush = (c, n = 'front') => depth(c.state.crush, n)[0], speed = b => len(b.linvel()), fast = 14
  scene(3, (k, block, hear) => { hear.hurt = e => { say('wall hic', e.hic); say('wall chest', e.chest) }; block(V(12, 4, 2), V(0, 2, -6)); return k.addCar(cars.Hatchback, { speed: 56 / 3.6 }) }, (k, t, a) => { if (t > 2.5) say('wall crush', crush(a)) })
  scene(3, k => [k.addCar(cars.Hatchback, { position: V(0, 0, 8), speed: fast }), k.addCar(cars.Sedan, { position: V(0.3, 0, -8), angle: Math.PI, speed: fast })], (k, t, [a, b]) => { if (t > 2.5) { say('head-on a', crush(a)); say('head-on b', crush(b)) } })
  scene(3, (k, block, hear) => { hear.topple = () => say('post fell', 1); block(V(0.15, 5, 0.15), V(0, 2.5, -8), { strength: 60000, mass: 80 }); return k.addCar(cars.Hatchback, { speed: fast }) }, (k, t, a) => { if (t > 2.5) say('post speed after', speed(a.body)) })
  scene(4, (k, block) => { block(V(1.2, 0.45, 1.2), V(0.75, 0.225, -6)); const c = k.addCar(cars.Hatchback, { speed: 3.5 }); c.input.throttle = 0.4; return c }, (k, t, a) => { if (t > 3.5) { say('low wall z', a.body.translation().z); say('low wall height', a.body.translation().y - a.spec.comHeight) } })
  let back = 0
  scene(2, (k, block) => { block(V(200, 4, 2), V(0, 2, -12)); return [25, 28, 30, 32, 35, 40].map((v, i) => k.addCar(i % 2 ? cars.Sedan : cars.Hatchback, { position: V(i * 8 - 20), speed: v })) }, (k, t, all) => { back = Math.max(back, ...all.map(c => c.body.linvel().z)); if (t > 1.8) say('fast wall rebound', back) })
  scene(9, (k, block, hear) => { block(V(4, 6, 4), V(12, 3)); const p = k.addPerson(), q = k.addPerson({ position: V(10.5, 6) }); p.want = V(0, 0, -1.4); q.want = V(-1.4); hear.hurt = e => { if (e.person === q) say('fall damage', e.harm.damage) }; return [p, q] }, (k, t, [p]) => { if (t > 5) say('walked', -p.walker.translation().z / 5) })
  let high = 0
  scene(6, (k, block, hear) => { hear.hurt = e => say('hit damage', e.harm.damage); return [k.addPerson({ position: V(0.2, 0, -9), angle: 1 }), k.addCar(cars.Hatchback, { speed: 40 / 3.6 })] }, (k, t, [p, a]) => {
    a.input.brake = t > 1 ? 1 : 0; const parts = p.down && Object.values(p.down.parts).map(l => l.body.translation())
    if (parts && t > 0.6) high = Math.max(high, ...parts.map(q => q.y))
    if (t > 5) { say('thrown', -9 - (p.down ? p.down.parts.LowerTorso.body : p.walker).translation().z); say('thrown high', high) }
  })
  scene(9, k => { const p = k.addPerson(); k.fall(p, { velocity: V(2.5) }); return p }, (k, t, p) => { if (!p.down && t > 1) say('stood up', t) })
  scene(5, (k, block, hear) => {
    hear.break = e => { say(`broke ${e.thing.color}`, e.pieces.length) }
    const put = (color, size, material, position, o = {}) => k.addThing({ color, size, material, position, ...o }), half = V(0.5, 0.5, 0.5)
    put('crate high', half, 'Wood', V(0, 5), { fill: 0.12 }); put('crate low', half, 'Wood', V(3, 1.2), { fill: 0.12 }); put('pane', V(1, 1, 0.004), 'Glass', V(6, 0.8), { fixed: true }); return put('brick', V(0.25, 0.065, 0.12), 'Brick', V(6, 0.9, 3), { velocity: V(0, 1.5, -9) })
  }, (k, t, u) => { if (t > 4.5) say('brick through', seen['broke brick'] ? 99 : u.body.translation().z) })
  let broken = 0
  scene(4, (k, block, hear) => { hear.break = () => broken++; for (let i = 0; i < 6; i++) k.addThing({ size: V(0.5, 0.5, 0.5), material: 'Wood', position: V(-0.6 + (i % 3) * 0.6, 0.26 + Math.floor(i / 3) * 0.52, -8), fill: 0.12 }); return k.addCar(cars.Hatchback, { speed: 14 }) }, (k, t, a) => { if (t > 1) { say('crates broken', broken); say('speed after crates', speed(a.body)); say('crush by crates', a.state.crush.worst) } })
  scene(6, (k, block, hear) => { hear.hurt = e => say('blast damage', e.harm.damage); return [k.addPerson({ position: V(5) }), k.addThing({ size: V(0.5, 0.5, 0.5), material: 'Plastic', position: V(-6, 0.25), fill: 0.05 }), k.addCar(cars.Hatchback, { position: V(0, 0, -7), driver: false })] }, (k, t, [p, x, a]) => {
    if (t > 0.5 && !seen.boom) { seen.boom = 1; k.blast(V(0, 0.5), 5) }
    if (t > 5.5) { say('box blown', -x.body.translation().x); say('person blown', (p.down ? p.down.parts.LowerTorso.body : p.walker).translation().x); say('car blown', -a.body.translation().z) }
  })
  return seen
}
if (process.argv[1] === new URL(import.meta.url).pathname) console.log(JSON.stringify(await play(), (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)))
