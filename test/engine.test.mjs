// The C# version for Godot and Unity against the JavaScript one. Needs the .NET SDK 8, and for the
// second test the path of a Godot 4 .NET binary in GODOT. Without them these tests are skipped.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { trace } from '../engine/check/trace.mjs'
import { play } from '../engine/check/play.mjs'

const here = new URL('.', import.meta.url).pathname, cli = join(here, '../dist/kimpact.mjs'), dotnet = !spawnSync('dotnet', ['--version']).error, godot = process.env.GODOT
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'pipe'], timeout: 280e3 })
const project = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework><OutputType>Exe</OutputType><LangVersion>9.0</LangVersion><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>'

test('install refuses folders that are no project of the engine', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kimpact-'))
  for (const kind of ['godot', 'unity']) assert.throws(() => run('node', [cli, 'install', dir, '--for', kind]), /is no/)
  mkdirSync(join(dir, 'Assets')); run('node', [cli, 'install', dir, '--for', 'unity'])
  assert.match(readFileSync(join(dir, 'Assets/kimpact/CarCards.cs'), 'utf8'), /Hatchback/); assert.match(readFileSync(join(dir, 'Assets/kimpact/KimpactWorld.cs'), 'utf8'), /MonoBehaviour/)
  rmSync(dir, { recursive: true })
})

test('C# and JavaScript give the same numbers', { skip: !dotnet && 'no .NET SDK' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'kimpact-'))
  writeFileSync(join(dir, 'project.godot'), ''); run('node', [cli, 'install', dir, '--for', 'godot'])
  for (const f of ['KimpactWorld', 'GodotBody', 'KimpactViews']) rmSync(join(dir, `kimpact/${f}.cs`))
  writeFileSync(join(dir, 't.csproj'), project); cpSync(join(here, '../engine/check/Trace.cs'), join(dir, 'Trace.cs'))
  run('dotnet', ['build', '-c', 'Release', '-v', 'q', '-nologo', '-o', join(dir, 'out')], dir)
  const cs = run('dotnet', [join(dir, 'out/t.dll')], dir).trim().split('\n').map(l => l.split('\t')), js = trace()
  assert.equal(cs.length, js.length)
  js.forEach(([label, ...v], i) => { assert.equal(cs[i][0], label); assert.equal(cs[i].length - 1, v.length, label); v.forEach((x, k) => assert.ok(Math.abs(x - Number(cs[i][k + 1])) <= 1e-8 * Math.max(1, Math.abs(x)), `${label} ${k}: ${x} and ${cs[i][k + 1]}`)) })
  rmSync(dir, { recursive: true })
})

test('Godot plays the same scenes as the browser', { skip: !(dotnet && godot) && 'set GODOT to the path of Godot 4 .NET' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kimpact-'))
  writeFileSync(join(dir, 'project.godot'), 'config_version=5\n[application]\nconfig/name="t"\nrun/main_scene="res://main.tscn"\n[dotnet]\nproject/assembly_name="t"\n[physics]\n3d/physics_engine="Jolt Physics"\n')
  writeFileSync(join(dir, 't.csproj'), '<Project Sdk="Godot.NET.Sdk/4.6.0"><PropertyGroup><TargetFramework>net8.0</TargetFramework><EnableDynamicLoading>true</EnableDynamicLoading></PropertyGroup></Project>')
  writeFileSync(join(dir, 'main.tscn'), '[gd_scene load_steps=3 format=3]\n[ext_resource type="Script" path="res://Main.cs" id="1"]\n[ext_resource type="Script" path="res://plain.gd" id="2"]\n[node name="Main" type="Node3D"]\nscript = ExtResource("1")\n[node name="Plain" type="Node3D" parent="."]\nposition = Vector3(0, 0, 0)\nscript = ExtResource("2")\n')
  for (const f of ['Main.cs', 'plain.gd']) cpSync(join(here, '../engine/check', f), join(dir, f))
  run('node', [cli, 'install', dir, '--for', 'godot'])
  run('node', [cli, 'model', 'Hatchback', '--out', join(dir, 'car.glb')]); run('node', [cli, 'model', 'person', '--out', join(dir, 'person.glb')])
  run('dotnet', ['build', '-v', 'q', '-nologo'], dir)
  const text = run(godot, ['--headless', '--path', dir, '--fixed-fps', '60'], dir), result = /RESULT (\{.*\})/.exec(text)
  assert.ok(result, text.slice(-2000))
  assert.match(text, /GDSCRIPT ok/)
  const g = JSON.parse(result[1]), js = await play(), near = (k, a, b, part) => assert.ok(Math.abs(a - b) <= part * Math.max(Math.abs(b), 0.2), `${k}: ${a}, expected about ${b}`)
  near('0-100', g.to100, 8.4, 0.03); near('100-0', g.stop100, 34.7, 0.03); near('rest', g['rest height'], 0, 0.05); assert.ok(g['fast wall rebound'] < 4 && js['fast wall rebound'] < 4, `rebound ${g['fast wall rebound']} ${js['fast wall rebound']}`); assert.ok(Math.abs(g['low wall height']) < 0.1 && Math.abs(g['low wall z'] - js['low wall z']) < 0.3, `low wall: ${g['low wall height']} ${g['low wall z']} ${js['low wall z']}`); assert.equal(g.models, 2)
  for (const [k, part] of Object.entries({ 'wall crush': 0.1, 'head-on a': 0.1, 'head-on b': 0.1, 'post speed after': 0.08, 'fall damage': 0.15, walked: 0.05, 'hit damage': 0.05, thrown: 0.25, 'stood up': 0.2, 'speed after crates': 0.08, 'blast damage': 0.1, 'box blown': 0.25, 'person blown': 0.2, 'car blown': 0.02 })) near(k, g[k], js[k], part)
  for (const k of ['broke pane', 'broke crate high', 'crates broken', 'post fell']) assert.equal(g[k], js[k], k)
  near('wood floats', g['wood floats'], -0.05, 0.3); assert.ok(g.concrete < -7.8 && g['car floats'] > -0.5 && g.swims > -0.8, 'water'); assert.ok(g['limb far'] < 0.9 && g['limb fast'] < 0.5, 'a body on the ground lies still and stays whole')
  rmSync(dir, { recursive: true })
})
