import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { Kimpact } from '../web/rapier.js'
import { Hatchback } from '../web/cars.js'

const require = createRequire(process.argv[2] ? resolve(process.argv[2], 'package.json') : import.meta.url)
const R = require('@dimforge/rapier3d-compat')
await R.init()
const world = new R.World({ x: 0, y: -9.81, z: 0 })
const k = new Kimpact(R, world)
k.addGround(
  Array.from({ length: 20000 }, (_, i) => ({
    box: [4, 0.5, 4],
    position: [((i % 200) - 100) * 4, -0.25, (Math.floor(i / 200) - 50) * 4],
    surface: 'Asphalt',
  }))
)
for (let i = 0; i < 20; i++) k.addCar(Hatchback, { position: { x: i * 6, y: 0, z: 0 } })
const times = []
for (let i = 0; i < 360; i++) {
  const start = performance.now()
  k.step(1 / 60)
  world.step()
  if (i >= 120) times.push(performance.now() - start)
}
times.sort((a, b) => a - b)
console.log({ version: R.version(), median: times[120], p95: times[228] })
world.free()
