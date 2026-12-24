import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kit } from '../sim/kit.mjs'
import { deriveSpec } from '../web/spec.js'
import { cars } from '../web/cars.js'
import { carModel } from '../web/carmodel.js'

// A box in studs with Roblox's gravity, moved in 240 steps a second as Roblox does it.
const WORLD = `
local Units, Drive, Spec, Car, Tire = load("Units"), load("Drive"), load("Spec"), load("Car"), load("Tire")
local S = Units.Stud
local wall = arg.wall
local function flat(from, dir)
  if wall and dir.z < 0 and math.abs(dir.y) < math.abs(dir.z) * 0.5 then
    local t = (wall / S - from.z) / dir.z
    if t >= 0 and t <= 1 then return { Instance = { Anchored = true, tag = "", Parent = workspace, FindFirstAncestorOfClass = function() return nil end }, Distance = t * vector.magnitude(dir), Normal = vector.create(0, 0, 1), Position = from + dir * t, Material = { Name = "Concrete" } } end
  end
  if dir.y >= 0 then return nil end
  local t = -from.y / dir.y
  if t < 0 or t > 1 then return nil end
  return { Instance = { Anchored = true, tag = "", Parent = workspace, FindFirstAncestorOfClass = function() return nil end }, Distance = t * vector.magnitude(dir), Normal = vector.create(0, 1, 0), Position = from + dir * t, Material = { Name = "Asphalt" } }
end
CS.ray.cast = flat
local spec = Spec.derive(load(arg.car))
local I = spec.inertia / Units.Mass / S / S * 1.3
local m = spec.mass / Units.Mass
local x, y, z = vector.create(1, 0, 0), vector.create(0, 1, 0), vector.create(0, 0, 1)
local root = { Anchored = false, Position = vector.create(0, spec.comHeight / S, 0), AssemblyLinearVelocity = vector.create(0, 0, -(arg.speed or 0) / S), AssemblyAngularVelocity = vector.zero }
local function frame() root.CFrame = { XVector = x, YVector = y, ZVector = z } end
frame()
local function into(v) return vector.create(vector.dot(v, x), vector.dot(v, y), vector.dot(v, z)) end
local function out(v) return x * v.x + y * v.y + z * v.z end
function root.AngularAccelerationToTorque(_, a, w) local l, k = into(a), into(w) return out(vector.create(l.x * I.x, l.y * I.y, l.z * I.z) + vector.cross(k, vector.create(k.x * I.x, k.y * I.y, k.z * I.z))) end
local sent = {}
local u = { model = {}, root = root, push = {}, twist = {}, spec = spec, state = Car.new(spec), input = { throttle = 0, brake = 0, steer = 0, handbrake = 0 }, params = {}, sent = "", wait = 0 }
if arg.speed then Car.setSpeed(u.state, arg.speed) end
local all = { [u.model] = u }
local r = { marks = {} }
local hz = arg.hz or 60
for i = 1, arg.seconds * hz do
  local t = i / hz
  u.input.throttle, u.input.brake, u.input.steer = arg.gas or 0, arg.brake or 0, arg.steer or 0
  Drive.step({ u }, all, 1 / hz, { FireServer = function(_, _, text) table.insert(sent, text) end }, { FireServer = function() end })
  for _ = 1, 240 / hz do
    local dt = 1 / 240
    root.AssemblyLinearVelocity += (u.push.Force / m - vector.create(0, workspace.Gravity, 0)) * dt
    root.Position += root.AssemblyLinearVelocity * dt
    local k = into(root.AssemblyAngularVelocity)
    local l = into(u.twist.Torque) - vector.cross(k, vector.create(k.x * I.x, k.y * I.y, k.z * I.z))
    local w = root.AssemblyAngularVelocity + out(vector.create(l.x / I.x, l.y / I.y, l.z / I.z)) * dt
    root.AssemblyAngularVelocity = w
    x = vector.normalize(x + vector.cross(w, x) * dt)
    y = y + vector.cross(w, y) * dt
    y = vector.normalize(y - x * vector.dot(x, y))
    z = vector.cross(x, y)
    frame()
  end
  local v = -vector.dot(root.AssemblyLinearVelocity, z) * S * 3.6
  if not r.to100 and v >= 100 then r.to100 = t end
  if not r.stopped and arg.brake and v < 0.5 then r.stopped = -root.Position.z * S end
  r.speed = v
end
r.height, r.x, r.crush, r.sent, r.up = root.Position.y * S, root.Position.x * S, u.state.crush.worst, sent, y.y
return host.encode(r)`
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, expected ${want} ± ${by}`)

test('a car in Roblox units drives, stops and crashes like the measured one', () => {
  const job = kit({ roblox: true }), spec = deriveSpec(cars.Hatchback)
  const still = job(WORLD, { car: 'Hatchback', seconds: 2 })
  near(still.height, spec.comHeight, 0.01, 'height at rest'); near(still.speed, 0, 0.1, 'speed at rest')
  near(job(WORLD, { car: 'Hatchback', seconds: 10, gas: 1 }).to100, 8.4, 0.25, '0-100 km/h')
  near(job(WORLD, { car: 'Hatchback', seconds: 4.5, brake: 1, speed: 100 / 3.6 }).stopped, 34.7, 1.2, 'braking distance')
  const right = job(WORLD, { car: 'Hatchback', seconds: 2, speed: 12, steer: 1 })
  assert.ok(right.x > 2, `steering right goes right, got ${right.x}`); assert.ok(right.up > 0.95)
  const crash = job(WORLD, { car: 'Hatchback', seconds: 2, speed: 56 / 3.6, wall: -8 })
  near(crash.crush, 0.6, 0.06, 'crush at 56 km/h'); assert.ok(crash.sent.length > 0 && crash.sent.length < 8, 'a few reports to the server'); assert.match(crash.sent.at(-1), /^[0-9a-f]{72}$/)
})
test('the packed bodywork comes out in Roblox as it went in', () => {
  const got = kit({ roblox: true })('local list = load("Shape").unpack("Tiny") local r = {} for _, m in list do local lo, hi = m.points[1], m.points[1] for _, p in m.points do lo, hi = vector.min(lo, p), vector.max(hi, p) end table.insert(r, { m.material, #m.points, #m.faces / 3, lo.z, hi.z, m.wheel }) end return host.encode(r)')
  const spec = deriveSpec(cars.Tiny), model = carModel(spec, { detail: 0.4 }), paint = got.filter(m => m[0] === 'paint'), z = model.meshes.filter(m => m.material === 'paint').flatMap(m => m.position.filter((_, i) => i % 3 === 2))
  near(Math.min(...paint.map(m => m[3])), z.reduce((a, b) => Math.min(a, b)), 0.001, 'nose'); near(Math.max(...paint.map(m => m[4])), z.reduce((a, b) => Math.max(a, b)), 0.001, 'tail')
  assert.equal(got.reduce((n, m) => n + m[2], 0), [...model.meshes, ...model.wheel].reduce((n, m) => n + m.triangles, 0)); assert.ok(got.every(m => m[2] <= 19000 && m[1] <= 60000))
})
