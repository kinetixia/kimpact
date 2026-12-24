--!strict
-- From a walking character to a loose body and back. Works with Motor6D and AnimationConstraint
-- joints, R15 and R6. The limits of every joint come from Body.luau.
local Body = require(script.Parent.Body)
local Units = require(script.Parent.Units)
local Rig = require(script.Parent.Rig)
local Ragdoll = {}

-- R6 joints carry other names, and their axes are turned.
local R6 = { ["Left Shoulder"] = "LeftShoulder", ["Right Shoulder"] = "RightShoulder", ["Left Hip"] = "LeftHip", ["Right Hip"] = "RightHip", Neck = "Neck" }
export type Loose = { made: { Instance }, joints: { { constraint: any, strong: number } }, off: { any }, since: number, stunned: number, still: number }

local function joints(character: Model): { any }
	local out = {}
	for _, d in character:GetDescendants() do
		if (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) and d.Name ~= "Root" and d.Name ~= "RootJoint" and d.Name ~= "RightGrip" then
			table.insert(out, d)
		end
	end
	return out
end

--- Server. Returns nil when the character has no joints that could come loose.
function Ragdoll.fall(character: Model, velocity: vector?, stunned: number?): Loose?
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not humanoid or not root then
		return nil
	end
	local loose: Loose = { made = {}, joints = {}, off = {}, since = 0, stunned = stunned or 0.6, still = 0 }
	local tone = Body.tone(0, loose.stunned)
	for _, j in joints(character) do
		local a: BasePart?, b: BasePart?, c0: CFrame, c1: CFrame
		if j:IsA("Motor6D") then
			a, b, c0, c1 = j.Part0, j.Part1, j.C0, j.C1
		else
			local at0, at1 = j.Attachment0, j.Attachment1
			if at0 and at1 then
				a, b, c0, c1 = at0.Parent, at1.Parent, at0.CFrame, at1.CFrame
			end
		end
		local name = R6[j.Name] or j.Name
		local limits = Body.joint(name)
		if not a or not b or not limits then
			continue
		end
		local right = string.sub(name, 1, 5) ~= "Left"
		local up = name == "Neck" or name == "Waist"
		local at0, at1 = Instance.new("Attachment"), Instance.new("Attachment")
		local constraint: any
		if limits.bend then
			constraint = Instance.new("HingeConstraint")
			at0.CFrame, at1.CFrame = CFrame.new(c0.Position), CFrame.new(c1.Position)
			constraint.LimitsEnabled = true
			constraint.LowerAngle, constraint.UpperAngle = limits.bend[1], limits.bend[2]
			-- A motor that wants to stand still is friction.
			constraint.ActuatorType = Enum.ActuatorType.Motor
			constraint.AngularVelocity = 0
			constraint.MotorMaxTorque = limits.strong * tone / Units.Torque
		else
			constraint = Instance.new("BallSocketConstraint")
			-- x runs along the limb. The cone is tilted, because a leg swings further forward than back.
			local along = if up then CFrame.Angles(0, 0, math.pi / 2) else CFrame.Angles(0, 0, -math.pi / 2)
			local t = limits.tilt or { 0, 0 }
			local lean = CFrame.Angles(math.rad(t[1]), 0, 0) * CFrame.Angles(0, 0, math.rad(if right then t[2] else -t[2]))
			at0.CFrame = CFrame.new(c0.Position) * lean * along
			at1.CFrame = CFrame.new(c1.Position) * along
			constraint.LimitsEnabled, constraint.TwistLimitsEnabled = true, true
			constraint.UpperAngle = limits.cone or 45
			constraint.TwistLowerAngle, constraint.TwistUpperAngle = -(limits.twist or 20), limits.twist or 20
			constraint.MaxFrictionTorque = limits.strong * tone / Units.Torque
		end
		at0.Parent, at1.Parent = a, b
		constraint.Attachment0, constraint.Attachment1 = at0, at1
		constraint.Parent = b
		local apart = Instance.new("NoCollisionConstraint")
		apart.Part0, apart.Part1 = a, b
		apart.Parent = b
		table.insert(loose.joints, { constraint = constraint, strong = limits.strong })
		for _, made in { at0, at1, constraint, apart } do
			table.insert(loose.made, made)
		end
		table.insert(loose.off, j)
		j.Enabled = false
	end
	if #loose.joints == 0 then
		return nil
	end
	-- Humanoids switch collisions of their limbs off again and again, so each limb gets a stand-in.
	for _, p in character:GetChildren() do
		if p:IsA("BasePart") and p ~= root then
			local solid = Instance.new("Part")
			solid.Name = "CrashsmithLimb"
			solid.Size = p.Size * Vector3.new(0.72, 0.9, 0.72)
			solid.CFrame = p.CFrame
			solid.Transparency, solid.Massless, solid.CanQuery, solid.CanTouch = 1, true, false, false
			solid.CollisionGroup = Rig.Groups.People
			solid.CustomPhysicalProperties = PhysicalProperties.new(0.7, 0.62, 0)
			local w = Instance.new("WeldConstraint")
			w.Part0, w.Part1 = p, solid
			w.Parent = solid
			solid.Parent = character
			table.insert(loose.made, solid)
			local force = Units.lighten(p)
			table.insert(loose.made, force)
			table.insert(loose.made, force.Attachment0 :: any)
			if velocity then
				p.AssemblyLinearVelocity = (velocity :: any) / Units.Stud
			end
		end
	end
	humanoid.AutoRotate = false
	humanoid.PlatformStand = true
	character:SetAttribute("CrashsmithDown", true)
	return loose
end

--- Muscles come back after the blow. Call it a few times a second.
function Ragdoll.brace(loose: Loose, alive: boolean)
	local tone = if alive then Body.tone(loose.since, loose.stunned) else 0.02
	for _, j in loose.joints do
		local torque = j.strong * tone / Units.Torque
		if j.constraint:IsA("HingeConstraint") then
			j.constraint.MotorMaxTorque = torque
		else
			j.constraint.MaxFrictionTorque = torque
		end
	end
end

function Ragdoll.rise(character: Model, loose: Loose)
	for _, made in loose.made do
		made:Destroy()
	end
	for _, j in loose.off do
		j.Enabled = true
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid.PlatformStand = false
		humanoid.AutoRotate = true
	end
	character:SetAttribute("CrashsmithDown", nil)
end
return Ragdoll
