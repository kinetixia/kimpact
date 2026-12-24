#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { cars } from '../web/cars.js'
import { checkCard } from '../web/spec.js'
import { material, volumeOf, toughness, share } from '../web/matter.js'
import { measure, crash, fit, stop } from './track.mjs'
import { carGlb, personGlb } from './glb.mjs'
import { carsCs } from './csharp.mjs'
import { WEB, CORE, GODOT, UNITY } from 'kimpact-files'

const HELP = `kimpact: physics of everything in a game: cars, people and things

  kimpact cars                          list the cars and what they do on the test track
  kimpact measure <car>                 0-100, top speed, braking, cornering
  kimpact crash <car> [--kmh 56] [--overlap 0.4] [--post 0.3] [--unbelted]
  kimpact fit <car>                     tune the car to the numbers under "real" in its data sheet
  kimpact model <car|person> [--out file.glb] [--detail 1] [--color #8e1b1d]
  kimpact things                            what common things weigh and when they break
  kimpact install [folder] --for web|godot|unity

<car> is a built-in name, a name from .kimpact/cars.json, or a path to a data sheet in JSON.`
const args = process.argv.slice(2), flags = {}, words = []
for (let i = 0; i < args.length; i++) { const a = args[i]; if (!a.startsWith('--')) words.push(a); else { const [k, v] = a.slice(2).split('='); flags[k] = v ?? (args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true) } }
const fail = text => { console.error(text); process.exit(1) }
const own = () => { const p = '.kimpact/cars.json'; if (!existsSync(p)) return {}; try { return JSON.parse(readFileSync(p, 'utf8')) } catch (e) { return fail(`${p} is no valid JSON: ${e.message}`) } }
const all = () => { const o = own(); for (const [name, c] of Object.entries(o)) { if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) fail(`"${name}" cannot be the name of a car. Use letters, digits and _.`); c.name ??= name } return { ...cars, ...o } }
const pick = name => {
  if (!name) fail('Which car? Try: kimpact cars')
  let card = all()[name]
  if (!card && name.endsWith('.json')) { if (!existsSync(name)) fail(`There is no file ${name}.`); card = JSON.parse(readFileSync(name, 'utf8')) }
  if (!card) fail(`There is no car "${name}". Known: ${Object.keys(all()).join(', ')}.`)
  const problem = checkCard(card)
  if (problem) fail(`${name}: ${problem}`)
  return card
}
const number = (k, d, lo, hi) => { if (flags[k] === undefined) return d; const n = Number(flags[k]); if (!(n >= lo && n <= hi)) fail(`--${k} has to lie between ${lo} and ${hi}.`); return n }
const n1 = (x, d = 1) => (x === undefined ? '-' : x.toFixed(d))
const put = (path, data) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, data) }
const sheet = (name, c) => { const m = measure(c); return `${name.padEnd(12)} 0-50 ${n1(m.to50)} s  0-100 ${n1(m.to100)} s  top ${n1(m.top, 0)} km/h  100-0 ${n1(m.stop100)} m  corner ${n1(m.corner, 2)} g` }

const engine = (to, kind) => {
  const godot = kind === 'godot'
  if (!existsSync(join(to, godot ? 'project.godot' : 'Assets'))) fail(godot ? `${to} is no Godot project: there is no project.godot.` : `${to} is no Unity project: there is no Assets folder.`)
  const at = join(to, flags.dir ?? (godot ? 'kimpact' : 'Assets/kimpact')), files = { ...CORE, ...(godot ? GODOT : UNITY) }
  let list
  try { list = carsCs(all()) } catch (e) { fail(e.message) }
  for (const [f, text] of Object.entries(files)) put(join(at, f), text)
  put(join(at, 'CarCards.cs'), list)
  console.log(`${relative(process.cwd(), at) || at}: ${Object.keys(files).length + 1} C# files. Put one ${godot ? 'KimpactWorld node into the scene. It needs the .NET edition of Godot 4' : 'KimpactWorld component on an empty object. Import .glb models with glTFast'}.`)
}
const commands = {
  cars() { for (const [name, c] of Object.entries(all())) { const problem = checkCard(c); console.log(problem ? `${name.padEnd(12)} ${problem}` : sheet(name, c)) } },
  measure() {
    const c = pick(words[1]), m = measure(c), r = c.real ?? {}
    for (const [k, label, unit, d] of [['to50', '0-50 km/h', 's', 1], ['to100', '0-100 km/h', 's', 1], ['to130', '0-130 km/h', 's', 1], ['top', 'top speed', 'km/h', 0], ['stop100', 'braking 100-0', 'm', 1], ['corner', 'cornering', 'g', 2]]) console.log(`${label.padEnd(15)}${n1(m[k], d).padStart(6)} ${unit}${r[k] ? `   real ${r[k]}` : ''}`)
    console.log(`${'wet, 100-0'.padEnd(15)}${n1(stop(c, 100, { water: 0.5 })).padStart(6)} m`)
  },
  crash() {
    const c = pick(words[1]), kmh = number('kmh', 56, 5, 250), r = crash(c, kmh, { overlap: flags.overlap && number('overlap', 1, 0.1, 1), post: flags.post && number('post', 0.3, 0.05, 2), belted: !flags.unbelted })
    console.log(`${kmh} km/h into ${flags.post ? 'a post' : 'a wall'}: crushed ${n1(r.crush, 2)} m, peak ${n1(r.peak, 0)} g, ${r.runs ? 'engine still runs' : 'engine dead'}`)
    console.log(`driver ${flags.unbelted ? 'without' : 'with'} belt: HIC15 ${n1(r.hic, 0)}, chest ${n1(r.chest, 0)} g, damage ${n1(r.damage, 0)} of 100, risk of death ${n1(r.death * 100, 0)} %`)
  },
  fit() {
    const name = words[1], c = pick(name)
    if (!c.real) fail('The data sheet needs measured numbers, for example "real": { "to100": 8.4, "top": 224, "stop100": 34.7 }.')
    const k = fit(c)
    if (name.endsWith('.json')) put(name, JSON.stringify(k, null, 2) + '\n')
    else { put('.kimpact/cars.json', JSON.stringify({ ...own(), [name]: k }, null, 2) + '\n'); if (!existsSync('.kimpact/.gitignore')) put('.kimpact/.gitignore', '*\n') }
    console.log(sheet(name, k)); console.log(`grip ${k.grip}, engine x${k.scale}, drag ${k.cd}, saved in ${name.endsWith('.json') ? name : '.kimpact/cars.json'}`)
  },
  model() {
    const name = words[1], detail = number('detail', 1, 0.3, 1.5), color = flags.color ?? '#8e1b1d'
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail('--color looks like #8e1b1d.')
    const data = name === 'person' ? personGlb({ detail, ...(flags.color ? { top: color } : {}), long: !!flags.long }) : carGlb(pick(name), { detail, color }), out = flags.out ?? `${name.replace(/\.json$/, '').split('/').pop()}.glb`
    put(out, data); console.log(`${out}, ${Math.round(data.length / 1024)} kB`)
  },
  things() {
    console.log(`${''.padEnd(26)}${'kg'.padStart(8)}${'breaks at'.padStart(12)}   fall on concrete`)
    for (const [label, name, shape, size, fill] of [['brick', 'Brick', 'box', [0.25, 0.065, 0.12]], ['pane of glass, 1 m2', 'Glass', 'box', [1, 1, 0.004]], ['bottle', 'Glass', 'cylinder', [0.075, 0.28, 0.075], 0.3], ['plate', 'Ceramic', 'box', [0.25, 0.006, 0.25]], ['wooden crate, 60 cm', 'Wood', 'box', [0.6, 0.6, 0.6], 0.11], ['board, 1 m', 'Wood', 'box', [1, 0.02, 0.1]], ['paving slab', 'Concrete', 'box', [0.4, 0.06, 0.4]], ['steel barrel, empty', 'Metal', 'cylinder', [0.58, 0.88, 0.58], 0.0095], ['football', 'Rubber', 'ball', [0.22, 0.22, 0.22], 0.066]]) {
      const m = material(name), s = { x: size[0], y: size[1], z: size[2] }, kg = volumeOf(shape, s) * (fill ?? 1) * m.density, J = toughness(m, shape, s, fill)
      console.log(`${label.padEnd(26)}${n1(kg, 2).padStart(8)}${(J < Infinity ? n1(J, 0) + ' J' : 'never').padStart(12)}   ${J < Infinity ? `from ${n1(J / share(m, material('Concrete')) / kg / 9.81, 1)} m` : '-'}`)
    }
  },
  install() {
    const to = resolve(words[1] ?? '.'), kind = flags.for
    if (!existsSync(to)) fail(`There is no folder ${to}.`)
    if (kind === 'godot' || kind === 'unity') return engine(to, kind)
    if (kind !== 'web') fail('Say where the game runs: --for web, --for godot or --for unity.')
    const at = join(to, flags.dir ?? 'kimpact')
    for (const [f, text] of Object.entries(WEB)) put(join(at, f), text)
    const extra = own(); if (Object.keys(extra).length) put(join(at, 'my-cars.json'), JSON.stringify(extra, null, 2) + '\n')
    console.log(`${relative(process.cwd(), at) || at}: ${Object.keys(WEB).length} modules. In a three.js game start with play.js, otherwise with rapier.js (physics alone). They need @dimforge/rapier3d-compat and three, which stay your own packages.`)
  }
}
const command = Object.hasOwn(commands, words[0]) ? commands[words[0]] : null
if (command) command(); else { console.log(HELP); if (words[0] && words[0] !== 'help') process.exitCode = 1 }
