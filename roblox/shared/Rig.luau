--!strict
-- Builds the solid parts of a car. One invisible box carries the weight, a smaller box is the
-- passenger cell, two shells meet people. What you see is added by every player's own computer.
local PhysicsService = game:GetService("PhysicsService")
local CollectionService = game:GetService("CollectionService")
local Units = require(script.Parent.Units)
local Spec = require(script.Parent.Spec)
local Crush = require(script.Parent.Crush)
local Rig = {}
local S = Units.Stud

Rig.Groups = { Cell = "CrashsmithCell", Shell = "CrashsmithShell", People = "CrashsmithPeople", Feel = "CrashsmithFeel" }

--- The cell meets the world and other cars, the shell meets only people.
function Rig.groups()
	local g = Rig.Groups
	for _, name in g do
		if not PhysicsService:IsCollisionGroupRegistered(name) then
			PhysicsService:RegisterCollisionGroup(name)
		end
	end
	for _, other in PhysicsService:GetRegisteredCollisionGroups() do
		PhysicsService:CollisionGroupSetCollidable(g.Shell, other.name, other.name == g.People)
	end
	PhysicsService:CollisionGroupSetCollidable(g.Cell, g.People, false)
	PhysicsService:CollisionGroupSetCollidable(g.Feel, g.People, false)
	PhysicsService:CollisionGroupSetCollidable(g.Feel, g.Shell, false)
end

function Rig.card(name: string): any?
	local module = script.Parent.Cars:FindFirstChild(name)
	return if module and module:IsA("ModuleScript") then require(module) :: any else nil
end

local function part(class: string, name: string, size: Vector3, cf: CFrame, group: string?, parent: Instance): BasePart
	local p = Instance.new(class) :: BasePart
	p.Name, p.Size, p.CFrame = name, size, cf
	p.Transparency, p.CastShadow = 1, false
	p.Massless = true
	p.CanTouch = false
	p.CanCollide = group ~= nil
	p.CanQuery = group == Rig.Groups.Cell
	p.CollisionGroup = group or "Default"
	p.CustomPhysicalProperties = PhysicalProperties.new(0.7, if group == Rig.Groups.Shell then 0.3 else 0.45, 0.02)
	p.Parent = parent
	return p
end

--- `at`: the point on the road under the middle of the car, facing forward.
function Rig.build(name: string, at: CFrame, look: { [string]: any }?): Model
	local card = assert(Rig.card(name), `crashsmith knows no car called "{name}". Add a module of that name to Crashsmith.Cars.`)
	local spec = Spec.derive(card)
	local k, crush = spec.crush, Crush.new(spec.crush)
	local model = Instance.new("Model")
	model.Name = name
	local centre = at * CFrame.new(0, (spec.comHeight + 0.02) / S, 0)

	-- The box whose own inertia comes closest to the car's.
	local I, m = spec.inertia, spec.mass
	local function side(a: number, b: number, c: number): number
		return math.max(0.3, math.sqrt(math.max(0, 6 * (a + b - c) / m))) / S
	end
	local size = Vector3.new(side(I.y, I.z, I.x), side(I.x, I.z, I.y), side(I.x, I.y, I.z))
	local root = part("Part", "Root", size, centre, nil, model)
	root.Massless = false
	root.RootPriority = 127
	root.Anchored = true
	root.CustomPhysicalProperties = PhysicalProperties.new(math.clamp(m / Units.Mass / (size.X * size.Y * size.Z), 0.0001, 100), 0.45, 0.02)
	model.PrimaryPart = root

	local function weld(p: BasePart)
		local w = Instance.new("WeldConstraint")
		w.Part0, w.Part1 = root, p
		w.Parent = p
	end
	local function studs(x: number, y: number, z: number): CFrame
		return centre * CFrame.new(x / S, y / S, z / S)
	end
	local c = crush.cell
	weld(part("Part", "Cell", Vector3.new(c.x, c.y, c.z) / S, studs(crush.middle.x, crush.middle.y, crush.middle.z), Rig.Groups.Cell, model))
	local low, waist, roof = 0.2 - spec.comHeight, k.height * 0.6 - spec.comHeight, k.height - spec.comHeight
	local long = k.nose + k.tail - 0.1
	weld(part("Part", "Lower", Vector3.new(k.width - 0.08, waist - low, long) / S, studs(0, (low + waist) / 2, (k.tail - k.nose) / 2), Rig.Groups.Shell, model))
	local front, back = -k.nose * 0.48, k.tail - 0.5
	weld(part("Part", "Upper", Vector3.new(k.width * 0.78, roof - waist, back - front - 0.6) / S, studs(0, (roof + waist) / 2, (front + 0.6 + back) / 2), Rig.Groups.Shell, model))
	-- The windscreen is a slope, so that people slide up and over it.
	local screen = part("WedgePart", "Screen", Vector3.new(k.width * 0.78, roof - waist, 0.6) / S, studs(0, (roof + waist) / 2, front + 0.3), Rig.Groups.Shell, model)
	weld(screen)

	local seat = part("VehicleSeat", "Seat", Vector3.new(0.5, 0.15, 0.5) / S, studs(-0.37 * k.width / 1.79, 0.42 - spec.comHeight, 0.1), nil, model) :: VehicleSeat
	seat.HeadsUpDisplay = false
	seat.MaxSpeed, seat.Torque, seat.TurnSpeed = 0, 0, 0
	weld(seat)
	local prompt = Instance.new("ProximityPrompt")
	prompt.ActionText, prompt.ObjectText = "Drive", card.name or name
	prompt.MaxActivationDistance = 9
	prompt.RequiresLineOfSight = false
	prompt.Parent = seat

	local grip = Instance.new("Attachment")
	grip.Name = "Drive"
	grip.Parent = root
	for class, id in { VectorForce = "Push", Torque = "Twist" } do
		local f = Instance.new(class) :: any
		f.Name, f.Attachment0, f.RelativeTo = id, grip, Enum.ActuatorRelativeTo.World
		if class == "VectorForce" then
			f.ApplyAtCenterOfMass = true
			f.Force = Vector3.zero
		end
		f.Parent = root
	end
	model:SetAttribute("Car", name)
	model:SetAttribute("Dents", "")
	model:SetAttribute("Keeper", 0)
	model:SetAttribute("Color", (look and look.Color) or Color3.fromRGB(120, 24, 26))
	CollectionService:AddTag(model, "CrashsmithCar")
	return model
end
return Rig
