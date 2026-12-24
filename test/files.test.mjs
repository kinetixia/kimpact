import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { carModel, personModel, deriveSpec, cars, stride, place } from '../web/index.js'
const cli = new URL('../dist/crashsmith.mjs', import.meta.url).pathname, inside = fn => { const cwd = mkdtempSync(join(tmpdir(), 'crashsmith-')); try { fn(cwd, (...a) => execFileSync('node', [cli, ...a], { cwd, encoding: 'utf8' })) } finally { rmSync(cwd, { recursive: true }) } }
const whole = m => { const n = m.position.length / 3; assert.ok(m.index.length % 3 === 0 && m.position.every(Number.isFinite) && m.normal.every(Number.isFinite), m.name); for (const i of m.index) assert.ok(i < n) }

test('models have no holes in their data', () => {
  for (const c of Object.values(cars)) { const m = carModel(deriveSpec(c), { detail: 0.35 }); [...m.meshes, ...m.wheel].forEach(whole); const xs = m.meshes.filter(q => q.name === 'body').flatMap(q => q.position.filter((_, i) => i % 3 === 0)), w = xs.reduce((a, b) => Math.max(a, b)) * 2; assert.ok(Math.abs(w - c.width) < 0.12, `${c.name} is ${w} m wide`) }
  const p = personModel({ detail: 0.4 }); p.meshes.forEach(whole)
  for (const m of p.meshes) for (let i = 0; i < m.weights.length; i += 4) assert.ok(Math.abs(m.weights[i] + m.weights[i + 1] + m.weights[i + 2] + m.weights[i + 3] - 1) < 1e-4, m.name)
})
test('a planted foot does not slide', () => {
  for (const speed of [0.8, 1.4, 2]) {
    const at = d => place(stride({ speed, phase: d }), { x: 0, y: 0, z: -d }, 0, 1.76).LeftFoot.p, still = []
    for (let d = 0.12; d < 0.4; d += 0.02) still.push(at(d).z)
    assert.ok(Math.max(...still) - Math.min(...still) < 0.03, `${speed} m/s: ${Math.max(...still) - Math.min(...still)}`)
  }
})
test('the command installs into web and Roblox projects', () => inside((cwd, run) => {
  run('install', '.', '--for', 'web'); assert.ok(existsSync(join(cwd, 'crashsmith/rapier.js')))
  writeFileSync(join(cwd, 'default.project.json'), JSON.stringify({ name: 'x', tree: { $className: 'DataModel', ReplicatedStorage: { Mine: { $path: 'src' } } } }))
  run('install', '.', '--for', 'roblox', '--cars', 'Tiny', '--dir', 'x')
  const tree = JSON.parse(readFileSync(join(cwd, 'default.project.json'))).tree
  assert.ok(tree.ReplicatedStorage.Mine && tree.ReplicatedStorage.Crashsmith && tree.StarterPlayer.StarterPlayerScripts.Crashsmith); assert.deepEqual(readdirSync(join(cwd, 'crashsmith/shared/Cars')), ['Tiny.luau'])
  run('install', '.', '--for', 'roblox', '--cars', 'Tiny', '--file'); const x = readFileSync(join(cwd, 'crashsmith.rbxmx'), 'utf8')
  assert.equal(x.split('<Item ').length, x.split('</Item>').length); assert.ok(x.includes('RunContext')); assert.ok(!/&(?!amp;|lt;|gt;|quot;)/.test(x))
}))
test('models are written as valid glb', () => inside((cwd, run) => {
  for (const what of ['Tiny', 'person']) {
    run('model', what, '--detail', '0.4', '--out', 'm.glb'); const b = readFileSync(join(cwd, 'm.glb'))
    assert.equal(b.readUInt32LE(0), 0x46546c67); assert.equal(b.readUInt32LE(8), b.length); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
    for (const v of j.bufferViews) assert.ok(v.byteOffset + v.byteLength <= j.buffers[0].byteLength && v.byteOffset % 4 === 0); assert.ok(what === 'Tiny' ? j.nodes.some(n => n.name === 'Wheel4') : j.skins[0].joints.length === 15)
  }
}))
test('mistakes get a clear answer', () => inside(cwd => {
  const say = (...a) => { const r = spawnSync('node', [cli, ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 1, a.join(' ')); return r.stderr }
  assert.match(say('measure', 'Nothing'), /no car/); assert.match(say('install'), /--for web/); assert.match(say('crash', 'Tiny', '--kmh', '9999'), /between/)
  writeFileSync(join(cwd, 'bad.json'), JSON.stringify({ ...cars.Tiny, mass: 3 })); assert.match(say('measure', 'bad.json'), /mass is 3/)
}))
