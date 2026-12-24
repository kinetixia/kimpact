// Loads the Luau kit into the official Luau VM, with just enough of Roblox around it.
import { readFileSync, readdirSync } from 'node:fs'
import { workshop } from './vm.mjs'
import { cars } from '../web/cars.js'
import { luau } from '../src/luau.mjs'
import { pack } from '../src/pack.mjs'
const root = new URL('..', import.meta.url), wasm = readFileSync(new URL('luau.wasm.br', import.meta.url))
const folder = dir => Object.fromEntries(readdirSync(new URL(dir, root)).filter(f => f.endsWith('.luau') && !f.includes('.server.') && !f.includes('.client.')).map(f => [f.slice(0, -5), readFileSync(new URL(dir + f, root), 'utf8')]))
const FAKE = `
local ray, shapes = {}, {}
Vector3 = { new = vector.create, zero = vector.zero }
Enum = setmetatable({}, { __index = function() return setmetatable({}, { __index = function(_, k) return k end }) end })
Color3 = { fromRGB = function(...) return { ... } end }
RaycastParams = { new = function() return {} end }
workspace = { Gravity = 196.2, Raycast = function(_, from, dir) return ray.cast(from, dir) end }
local tags = { HasTag = function(_, part, tag) return part.tag == tag end }
local parts = setmetatable({ Shapes = { FindFirstChild = function(_, n) return shapes[n] end } }, { __index = function(_, n) return n end })
local services = { CollectionService = tags, ReplicatedStorage = { WaitForChild = function() return parts end }, EncodingService = { Base64Decode = function(_, b)
  local map, n, out = {}, buffer.len(b), {}
  local abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  for i = 1, 64 do map[string.byte(abc, i)] = i - 1 end
  local pad = (if buffer.readu8(b, n - 1) == 61 then 1 else 0) + (if buffer.readu8(b, n - 2) == 61 then 1 else 0)
  local r, at = buffer.create(n // 4 * 3 - pad), 0
  for i = 0, n - 1, 4 do
    local v = 0
    for k = 0, 3 do v = v * 64 + (map[buffer.readu8(b, i + k)] or 0) end
    for k = 2, 0, -1 do if at < buffer.len(r) then buffer.writeu8(r, at, v // 256 ^ k % 256) at += 1 end end
  end
  return r
end } }
game = { GetService = function(_, n) return services[n] or {} end }
CS.ray, CS.shapes = ray, shapes`
export function kit({ roblox = false } = {}) {
  const modules = { ...folder('kit/'), ...Object.fromEntries(Object.entries(cars).map(([n, c]) => [n, luau(c)])) }
  if (roblox) Object.assign(modules, { Config: folder('roblox/shared/').Config, Units: folder('roblox/shared/').Units.replace('script.Parent:GetAttribute(name)', 'nil'), Rig: 'return { Groups = {} }', Drive: folder('roblox/client/').Drive, Shape: folder('roblox/client/').Shape.replace('return Shape', 'Shape.unpack = unpack\nreturn Shape') })
  const job = workshop(wasm, modules, roblox ? FAKE : '')
  if (roblox) job('CS.shapes.Tiny = { GetChildren = function() return arg end, WaitForChild = function(_, n) return { Value = arg[tonumber(n)] } end } return "1"', pack(cars.Tiny).chunks)
  return job
}
