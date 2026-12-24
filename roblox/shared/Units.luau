--!strict
-- Between Roblox and metres, kilograms, newtons. One stud is 0.28 m, one unit of mass 21.952 kg.
local Config = require(script.Parent.Config)
local Units = {}
local S = Config.StudMetres
local MASS = 1000 * S ^ 3 -- Water has density 1 in Roblox and 1000 kg per cubic metre here.
Units.Stud = S
Units.Mass = MASS
Units.Force = MASS * S
Units.Torque = MASS * S * S
Units.Gravity = 9.81

function Units.option(name: string): any
	local given = script.Parent:GetAttribute(name)
	return if given == nil then (Config :: any)[name] else given
end

--- Roblox pulls everything down 5.6 times too hard for its own scale. This takes the rest away
--- from one loose part, so that it falls like a real one. Change workspace.Gravity freely.
function Units.lighten(part: BasePart)
	local at = Instance.new("Attachment")
	at.Name = "CrashsmithWeight"
	at.Parent = part
	local force = Instance.new("VectorForce")
	force.Name = "CrashsmithWeight"
	force.ApplyAtCenterOfMass = true
	force.RelativeTo = Enum.ActuatorRelativeTo.World
	force.Attachment0 = at
	force.Force = Vector3.new(0, part:GetMass() * math.max(0, workspace.Gravity - Units.Gravity / S), 0)
	force.Parent = part
	return force
end

--- Where a car is: centre of mass, speeds and axes, in metres.
function Units.body(root: BasePart): any
	local cf = root.CFrame
	local x, y = cf.XVector :: any, cf.YVector :: any
	return { p = root.Position * S, v = root.AssemblyLinearVelocity * S, w = root.AssemblyAngularVelocity, x = x, y = y, z = vector.cross(x, y) }
end
return Units
