#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { cars } from '../web/cars.js'
import { checkCard } from '../web/spec.js'
import { measure, crash, fit, stop } from './track.mjs'
import { pack } from './pack.mjs'
import { luau } from './luau.mjs'
import { carGlb, personGlb } from './glb.mjs'
import * as X from './rbxmx.mjs'
import { KIT, WEB } from 'crashsmith-files'

const HELP = `crashsmith: physics of cars and people for browser games, other engines and Roblox

  crashsmith cars                          list the cars and what they do on the test track
  crashsmith measure <car>                 0-100, top speed, braking, cornering
  crashsmith crash <car> [--kmh 56] [--overlap 0.4] [--post 0.3] [--unbelted]
  crashsmith fit <car>                     tune the car to the numbers under "real" in its data sheet
  crashsmith model <car|person> [--out file.glb] [--detail 1] [--color #8e1b1d]
  crashsmith install [folder] --for web|roblox [--cars Hatchback,Van]

<car> is a built-in name, a name from .crashsmith/cars.json, or a path to a data sheet in JSON.`
const args = process.argv.slice(2), flags = {}, words = []
for (let i = 0; i < args.length; i++) { const a = args[i]; if (!a.startsWith('--')) words.push(a); else { const [k, v] = a.slice(2).split('='); flags[k] = v ?? (args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true) } }
const fail = text => { console.error(text); process.exit(1) }
const own = () => { const p = '.crashsmith/cars.json'; if (!existsSync(p)) return {}; try { return JSON.parse(readFileSync(p, 'utf8')) } catch (e) { return fail(`${p} is no valid JSON: ${e.message}`) } }
const all = () => { const o = own(); for (const [name, c] of Object.entries(o)) { if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) fail(`"${name}" cannot be the name of a car. Use letters, digits and _.`); c.name ??= name } return { ...cars, ...o } }
const pick = name => {
  if (!name) fail('Which car? Try: crashsmith cars')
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
    else { put('.crashsmith/cars.json', JSON.stringify({ ...own(), [name]: k }, null, 2) + '\n'); if (!existsSync('.crashsmith/.gitignore')) put('.crashsmith/.gitignore', '*\n') }
    console.log(sheet(name, k)); console.log(`grip ${k.grip}, engine x${k.scale}, drag ${k.cd}, saved in ${name.endsWith('.json') ? name : '.crashsmith/cars.json'}`)
  },
  model() {
    const name = words[1], detail = number('detail', 1, 0.3, 1.5), color = flags.color ?? '#8e1b1d'
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail('--color looks like #8e1b1d.')
    const data = name === 'person' ? personGlb({ detail, ...(flags.color ? { top: color } : {}), long: !!flags.long }) : carGlb(pick(name), { detail, color }), out = flags.out ?? `${name.replace(/\.json$/, '').split('/').pop()}.glb`
    put(out, data); console.log(`${out}, ${Math.round(data.length / 1024)} kB`)
  },
  install() {
    const to = resolve(words[1] ?? '.'), kind = flags.for, list = all(), names = flags.cars ? String(flags.cars).split(',') : Object.keys(list)
    if (!existsSync(to)) fail(`There is no folder ${to}.`)
    if (kind === 'web') {
      const at = join(to, flags.dir ?? 'crashsmith')
      for (const [f, text] of Object.entries(WEB)) put(join(at, f), text)
      const extra = own(); if (Object.keys(extra).length) put(join(at, 'my-cars.json'), JSON.stringify(extra, null, 2) + '\n')
      console.log(`${relative(process.cwd(), at) || at}: ${Object.keys(WEB).length} modules. Start with rapier.js (physics) and three.js (looks). They need @dimforge/rapier3d-compat and three, which stay your own packages.`)
      return
    }
    if (kind !== 'roblox') fail('Say where the game runs: --for web or --for roblox.')
    const chosen = names.map(n => [n, pick(n)]), packed = chosen.map(([n, c]) => [n, pack(c)]), note = '-- A data sheet of crashsmith.\n', project = readdirSync(to).filter(f => f.endsWith('.project.json')).sort((a, b) => (b === 'default.project.json') - (a === 'default.project.json'))[0]
    if (!project || flags.file) {
      const L = n => KIT[n], modules = Object.keys(KIT).filter(f => /^(kit|shared)\//.test(f)).map(f => X.module(f.split('/')[1].replace('.luau', ''), L(f)))
      const out = join(to, 'crashsmith.rbxmx')
      put(out, X.file(X.folder('Crashsmith', ...modules, X.folder('Cars', ...chosen.map(([n, c]) => X.module(n, luau(c, note)))), X.folder('Shapes', ...packed.map(([n, p]) => X.folder(n, ...p.chunks.map((t, i) => X.text(i + 1, t))))), X.script('CrashsmithServer', L('server/CrashsmithServer.server.luau'), 1), X.folder('Client', X.module('Drive', L('client/Drive.luau')), X.module('Shape', L('client/Shape.luau')), X.script('CrashsmithClient', L('client/CrashsmithClient.client.luau'), 2)))))
      console.log(`${relative(process.cwd(), out)}: in Studio, right-click ReplicatedStorage, Insert from File. Then give a part the tag CrashsmithSpawn and the attribute Car = "${names[0]}".`)
      return
    }
    const base = join(to, 'crashsmith')
    for (const [f, text] of Object.entries(KIT)) put(join(base, f.replace(/^kit\//, 'shared/')), text)
    for (const [n, c] of chosen) put(join(base, 'shared/Cars', n + '.luau'), luau(c, note))
    for (const [n, p] of packed) p.chunks.forEach((t, i) => put(join(base, 'shared/Shapes', n, `${i + 1}.txt`), t))
    const file = join(to, project), text = readFileSync(file, 'utf8')
    let json; try { json = JSON.parse(text) } catch { fail(`${project} is no plain JSON, so nothing was added to it. The files are in crashsmith/.`) }
    const tree = json.tree ?? fail(`${project} has no tree.`), need = (o, k, cls) => (o[k] ??= { $className: cls })
    if (tree.$className !== 'DataModel') fail(`${project} builds a model, not a place. The files are in crashsmith/. Add them to the project of your place.`)
    need(tree, 'ReplicatedStorage', 'ReplicatedStorage').Crashsmith = { $path: 'crashsmith/shared' }
    need(tree, 'ServerScriptService', 'ServerScriptService').Crashsmith = { $path: 'crashsmith/server' }
    need(need(tree, 'StarterPlayer', 'StarterPlayer'), 'StarterPlayerScripts', 'StarterPlayerScripts').Crashsmith = { $path: 'crashsmith/client' }
    writeFileSync(file, JSON.stringify(json, null, /\n\t/.test(text) ? '\t' : 2) + '\n')
    console.log(`crashsmith/ is part of ${project}. ${packed.map(([n, p]) => `${n} ${p.triangles} triangles`).join(', ')}. Give a part the tag CrashsmithSpawn and the attribute Car = "${names[0]}".`)
  }
}
const command = Object.hasOwn(commands, words[0]) ? commands[words[0]] : null
if (command) command(); else { console.log(HELP); if (words[0] && words[0] !== 'help') process.exitCode = 1 }
