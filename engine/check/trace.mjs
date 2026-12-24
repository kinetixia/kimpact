// The same scenes as Trace.cs, in the same order. One line per number: label, then values.
import { V, add, sub, dot, len } from '../../web/vec.js'
import { cars } from '../../web/cars.js'
import { deriveSpec } from '../../web/spec.js'
import { newCar, setSpeed, feelGround, stepCar } from '../../web/car.js'
import { surface } from '../../web/tire.js'
import { newOccupant } from '../../web/occupant.js'
import { bend, writeDents } from '../../web/crush.js'
import { material, volumeOf, toughness, shatter, blast, blow, blastHarm } from '../../web/matter.js'
import { struck, landing, seated, balance } from '../../web/body.js'

const lines = [], put = (label, ...v) => lines.push([label, ...v.map(x => (typeof x === 'number' ? (Number.isFinite(x) ? x : 1e99) : x ? 1 : 0))])
export function trace() {
  lines.length = 0
  for (const [name, card] of Object.entries(cars)) {
    for (const scene of ['drive', 'wet', 'wall']) {
      const spec = deriveSpec(card), s = newCar(spec), wall = scene === 'wall', ground = surface(scene === 'wet' ? 'Grass' : 'Asphalt')
      let b = { p: V(0, spec.comHeight), v: V(), w: V(), x: V(1), y: V(0, 1), z: V(0, 0, 1) }
      s.occupants.driver = newOccupant({ belted: name !== 'Sedan', airbag: card.airbag !== false })
      if (wall) { setSpeed(s, 15.5); b.v = V(0, 0, -15.5) }
      s.water = scene === 'wet' ? 1.5 : 0
      const body = { velocity: V(), mass: Infinity }
      for (let i = 0; i < (wall ? 60 : 720); i++) {
        const t = i / 60, input = wall ? { throttle: 0, brake: 0, steer: 0, handbrake: 0 } : { throttle: t < 6 ? 1 : 0, brake: t > 8 ? 1 : 0, steer: t > 4 && t < 8 ? Math.sin(t * 2) * 0.6 : 0, handbrake: 0 }
        const hits = []
        if (wall) s.crush.zones[0].columns.forEach((c, j) => { const f = add(b.p, V(dot(V(b.x.x, b.y.x, b.z.x), c.at), dot(V(b.x.y, b.y.y, b.z.y), c.at), dot(V(b.x.z, b.y.z, b.z.z), c.at))); if (f.x < 0.2) hits.push({ zone: 0, column: j, point: V(f.x, f.y, -4), normal: V(0, 0, 1), body }) })
        const g = feelGround(s, b, (o, d) => { const k = -o.y / d.y; return k >= 0 && k <= 1 ? { t: k * len(d), normal: V(0, 1), surface: ground } : null })
        b = stepCar(s, b, input, g, hits.length ? hits : null, 1 / 60).body
        if (i % 20 === 19) put(`${name} ${scene} ${i}`, b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z, b.w.x, b.w.y, b.w.z, s.rpm, s.gear, s.steer, s.temp, ...s.wheels.map(w => w.load), ...s.wheels.map(w => w.spin), s.crush.worst)
      }
      const o = s.occupants.driver, h = seated(o), m = bend(s.crush, V(0.4, 0.1, -spec.crush.nose + 0.05))
      put(`${name} ${scene} driver`, o.hic, o.chestG, o.headG, h.damage, h.death, m.x, m.y, m.z, ...writeDents(s.crush).match(/../g).map(x => parseInt(x, 16)))
    }
  }
  let seed = 3
  for (const [name, shape, x, y, z, fill] of [['Glass', 'box', 1, 1, 0.004, 1], ['Wood', 'box', 0.5, 0.5, 0.5, 0.12], ['Brick', 'box', 0.25, 0.065, 0.12, 1], ['Glass', 'cylinder', 0.075, 0.28, 0.075, 0.3], ['Concrete', 'ball', 0.6, 0.6, 0.6, 1], ['Wood', 'cylinder', 0.3, 2, 0.3, 1]]) {
    const m = material(name), s = V(x, y, z)
    put(`${name} ${shape}`, m.density, m.friction, m.bounce, volumeOf(shape, s), toughness(m, shape, s, fill))
    for (const [i, p] of shatter(m, shape, s, { fill, at: V(0.1 * x, 0.2 * y, 0), force: 3, seed: seed++ }).entries()) put(`${name} ${shape} piece ${i}`, p.centre.x, p.centre.y, p.centre.z, p.size.x, p.size.y, p.size.z, p.volume, p.faces.length)
    const b = blow(m, 3, 9); put(`${name} ${shape} blow`, b.damage, b.stunned, b.death, b.down)
  }
  for (const d of [0.5, 2, 5, 12, 40]) { const e = blast(5, d), h = blastHarm(e.pressure); put(`blast ${d}`, e.pressure, e.time, e.impulse, h.damage, h.stunned, h.death) }
  for (const v of [1, 3, 6, 9, 14, 20]) { const a = struck(v), l = landing(v), [how, n] = balance(v); put(`speed ${v}`, a.damage, a.legs, a.stunned, a.death, l.damage, l.legs, l.death, l.down, how === 'fall' ? -1 : n) }
  return lines
}
