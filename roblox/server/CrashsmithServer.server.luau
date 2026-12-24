--!strict
-- The server owns the truth: which cars exist, who drives, how deep the dents are, who gets hurt.
-- Players' computers move the cars they drive, and everything they send is checked here.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Folder = ReplicatedStorage:WaitForChild("Crashsmith")
local Units = require(Folder.Units)
local Config = require(Folder.Config)
local Rig = require(Folder.Rig)
local Spec = require(Folder.Spec)
local Crush = require(Folder.Crush)
local Occupant = require(Folder.Occupant)
local Body = require(Folder.Body)
local Ragdoll = require(Folder.Ragdoll)
local S = Units.Stud

type Car = { model: Model, root: BasePart, seat: VehicleSeat, spec: any, crush: any, airbag: boolean, keeper: Player?, driver: Player?, fast: number, past: { { t: number, v: vector } }, crash: number?, before: vector, still: number, calls: number }
type Person = { character: Model, humanoid: Humanoid, root: BasePart, loose: any?, falling: number, safe: number, last: vector }
local cars: { [Model]: Car } = {}
local people: { [Model]: Person } = {}

local function remote(class: string, name: string): any
	local r = Instance.new(class)
	r.Name = name
	r.Parent = Folder
	return r
end
local Dents = remote("RemoteEvent", "Dents") :: RemoteEvent
local Topple = remote("RemoteEvent", "Topple") :: RemoteEvent
-- For your own scripts: Hurt(character, harm), Crash(car, metres).
local Hurt = remote("BindableEvent", "Hurt") :: BindableEvent
local Crash = remote("BindableEvent", "Crash") :: BindableEvent
Rig.groups()

local function keep(car: Car, who: Player?)
	if car.keeper == who then
		return
	end
	car.keeper = who
	car.model:SetAttribute("Keeper", if who then who.UserId else 0)
	car.root.Anchored = who == nil
	if who and car.root:CanSetNetworkOwnership() then
		car.root:SetNetworkOwner(who)
	end
end

local function hurt(p: Person, harm: any, velocity: vector?)
	if os.clock() < p.safe then
		return
	end
	p.safe = os.clock() + 0.6
	local damage = harm.damage * (Units.option("Damage") :: number)
	if harm.legs > 0 then
		p.character:SetAttribute("CrashsmithLegs", math.max(p.character:GetAttribute("CrashsmithLegs") :: number? or 0, harm.legs))
	end
	if (harm.down or damage >= p.humanoid.Health) and Units.option("Ragdolls") and not p.loose then
		p.loose = Ragdoll.fall(p.character, velocity, harm.stunned)
	end
	if damage > 0 then
		p.humanoid:TakeDamage(damage)
	end
	Hurt:Fire(p.character, harm)
end

local function addCar(model: Instance)
	if not model:IsA("Model") or cars[model] then
		return
	end
	local card = Rig.card(model:GetAttribute("Car") :: string)
	local root, seat = model:FindFirstChild("Root"), model:FindFirstChild("Seat")
	if not card or not root or not seat then
		return
	end
	local spec = Spec.derive(card)
	local car: Car = { model = model, root = root :: BasePart, seat = seat :: VehicleSeat, spec = spec, crush = Crush.new(spec.crush), airbag = card.airbag ~= false, fast = 0, past = {}, before = vector.zero, still = 0, calls = 0 }
	cars[model] = car
	local prompt = seat:FindFirstChildOfClass("ProximityPrompt")
	if prompt then
		prompt.Triggered:Connect(function(player)
			local character = player.Character
			local person = character and people[character]
			if person and not person.loose and not car.seat.Occupant then
				car.seat:Sit(person.humanoid)
			end
		end)
	end
	car.seat:GetPropertyChangedSignal("Occupant"):Connect(function()
		local sitting = car.seat.Occupant
		car.driver = if sitting then Players:GetPlayerFromCharacter(sitting.Parent :: Model) else nil
		if prompt then
			prompt.Enabled = sitting == nil
		end
		if car.driver then
			keep(car, car.driver)
		end
	end)
end
CollectionService:GetInstanceAddedSignal("CrashsmithCar"):Connect(addCar)
CollectionService:GetInstanceRemovedSignal("CrashsmithCar"):Connect(function(model)
	cars[model :: Model] = nil
end)
for _, model in CollectionService:GetTagged("CrashsmithCar") do
	addCar(model)
end

-- A part with the tag CrashsmithSpawn and the attribute Car turns into that car.
local function spawnAt(spot: Instance)
	if spot:IsA("BasePart") and spot:IsDescendantOf(workspace) then
		local at = spot.CFrame * CFrame.new(0, -spot.Size.Y / 2, 0)
		local model = Rig.build(spot:GetAttribute("Car") :: string? or "Hatchback", at, { Color = spot:GetAttribute("Color") or spot.Color })
		spot:Destroy()
		model.Parent = workspace
	end
end
CollectionService:GetInstanceAddedSignal("CrashsmithSpawn"):Connect(function(spot)
	task.defer(spawnAt, spot)
end)
for _, spot in CollectionService:GetTagged("CrashsmithSpawn") do
	spawnAt(spot)
end

local function addPerson(character: Model)
	local humanoid = character:WaitForChild("Humanoid", 10) :: Humanoid?
	local root = character:WaitForChild("HumanoidRootPart", 10) :: BasePart?
	if not humanoid or not root or people[character] then
		return
	end
	humanoid.BreakJointsOnDeath = false
	humanoid.RequiresNeck = false
	local function join(p: Instance)
		if p:IsA("BasePart") and p.CollisionGroup == "Default" then
			p.CollisionGroup = Rig.Groups.People
		end
	end
	for _, p in character:GetDescendants() do
		join(p)
	end
	character.DescendantAdded:Connect(join)
	local person: Person = { character = character, humanoid = humanoid, root = root, falling = 0, safe = os.clock() + 1, last = root.AssemblyLinearVelocity * S :: any }
	people[character] = person
	humanoid.Died:Connect(function()
		if not person.loose and Units.option("Ragdolls") then
			person.loose = Ragdoll.fall(character, nil, 10)
		end
	end)
	character.AncestryChanged:Connect(function(_, parent)
		if not parent then
			people[character] = nil
		end
	end)
end
local function addPlayer(player: Player)
	player.CharacterAdded:Connect(addPerson)
	if player.Character then
		task.spawn(addPerson, player.Character)
	end
end
Players.PlayerAdded:Connect(addPlayer)
for _, player in Players:GetPlayers() do
	task.spawn(addPlayer, player)
end
-- Other people, such as townsfolk: give their model the tag CrashsmithPerson.
CollectionService:GetInstanceAddedSignal("CrashsmithPerson"):Connect(function(model)
	addPerson(model :: Model)
end)
for _, model in CollectionService:GetTagged("CrashsmithPerson") do
	task.spawn(addPerson, model :: Model)
end
Players.PlayerRemoving:Connect(function(player)
	for _, car in cars do
		if car.keeper == player then
			car.driver = nil
			keep(car, nil)
		end
	end
end)

--- The deepest dent that `v` metres per second could have made.
local function deepest(v: number): number
	return 0.08 + v * 0.052
end
Dents.OnServerEvent:Connect(function(player, model, text)
	local car = typeof(model) == "Instance" and cars[model :: Model]
	if not car or car.keeper ~= player or type(text) ~= "string" or #text > 200 then
		return
	end
	-- Twelve reports a second are plenty.
	car.calls += 1
	if car.calls > 12 then
		return
	end
	-- What counts is the fastest thing the server saw near this car, not what the report says.
	local fast = car.fast
	for _, other in cars do
		if other ~= car and vector.magnitude((other.root.Position - car.root.Position) :: any) * S < 9 then
			fast = math.max(fast, other.fast)
		end
	end
	local before = car.crush.worst
	if Crush.read(car.crush, text, deepest(fast)) then
		model:SetAttribute("Dents", Crush.write(car.crush))
		if car.crush.worst > before + 0.02 then
			Crash:Fire(model, car.crush.worst)
		end
	end
end)

Topple.OnServerEvent:Connect(function(player, prop)
	if typeof(prop) ~= "Instance" or not (prop:IsA("Model") or prop:IsA("BasePart")) or not CollectionService:HasTag(prop, "SmithProp") or prop:GetAttribute("Toppled") then
		return
	end
	local where = prop:GetPivot().Position
	for _, car in cars do
		if car.keeper == player and car.fast > 2 and vector.magnitude((where - car.root.Position) :: any) * S < car.fast * 0.3 + 9 then
			prop:SetAttribute("Toppled", true)
			local kind = Config.Props[prop:GetAttribute("Kind") :: string] or Config.Props.Default
			local parts: { BasePart } = {}
			for _, d in prop:GetDescendants() do
				if d:IsA("BasePart") then
					table.insert(parts, d)
				end
			end
			if prop:IsA("BasePart") then
				table.insert(parts, prop)
			end
			local volume, main = 0, parts[1]
			if not main then
				return
			end
			for _, p in parts do
				volume += p.Size.X * p.Size.Y * p.Size.Z
				if p.Size.Magnitude > main.Size.Magnitude then
					main = p
				end
			end
			for _, p in parts do
				p.CustomPhysicalProperties = PhysicalProperties.new(math.clamp(kind[2] / Units.Mass / volume, 0.0001, 100), 0.6, 0.05)
				if p ~= main then
					local w = Instance.new("WeldConstraint")
					w.Part0, w.Part1 = main, p
					w.Parent = p
				end
			end
			for _, p in parts do
				p.Anchored = false
			end
			local weight = Units.lighten(main)
			weight.Force = Vector3.new(0, main.AssemblyMass * math.max(0, workspace.Gravity - Units.Gravity / S), 0)
			main:SetNetworkOwner(player)
			main:ApplyImpulseAtPosition(car.root.AssemblyLinearVelocity * main.AssemblyMass * 0.6, Vector3.new(main.Position.X, where.Y + 1.5, main.Position.Z))
			return
		end
	end
end)

-- People in the way of a car. The server decides, with a little lead for the way of the message.
local function meet(car: Car, b: any, person: Person)
	local k = car.spec.crush
	local at = person.root.Position * S - b.p
	if vector.magnitude(at :: any) > 12 then
		return
	end
	local v = person.root.AssemblyLinearVelocity * S
	local closing = b.v - v
	local lead = 0.05
	local x, y, z = vector.dot(at :: any, b.x) - vector.dot(closing, b.x) * lead, vector.dot(at :: any, b.y), vector.dot(at :: any, b.z) - vector.dot(closing, b.z) * lead
	if math.abs(x) > k.width / 2 + 0.25 or z < -k.nose - 0.3 or z > k.tail + 0.3 or math.abs(y) > 1.9 then
		return
	end
	local speed = vector.magnitude(vector.create(vector.dot(closing, b.x), 0, vector.dot(closing, b.z)))
	-- Standing on the bonnet of a moving car is no crash.
	if speed > 1.4 and y < k.height - car.spec.comHeight + 0.3 then
		hurt(person, Body.struck(speed), v :: any)
		if person.loose and car.keeper and person.root:CanSetNetworkOwnership() then
			person.root:SetNetworkOwner(car.keeper)
		end
	end
end

local clock, second = 0, 0
RunService.Heartbeat:Connect(function(dt)
	clock += dt
	second += dt
	local drivers = {}
	for model, car in cars do
		local b = Units.body(car.root)
		local v = b.v
		local speed = vector.magnitude(v)
		car.fast = math.max(speed, car.fast - 9 * dt)
		if second >= 1 then
			car.calls = 0
		end
		if car.driver then
			table.insert(drivers, car)
		end
		-- A crash is a change of speed that no brake can make. The people inside feel all of it.
		table.insert(car.past, { t = clock, v = v })
		while #car.past > 2 and clock - car.past[1].t > 0.16 do
			table.remove(car.past, 1)
		end
		local sitting = car.seat.Occupant
		local first = car.past[1]
		if sitting and not car.crash and vector.magnitude(v - first.v) > 3.2 and clock > first.t then
			car.crash, car.before = clock + 0.12, first.v
		elseif car.crash and clock > car.crash then
			car.crash = nil
			local change = v - car.before
			local person = sitting and people[sitting.Parent :: Model]
			local size = vector.magnitude(change)
			if person and size > 3.2 and size < 90 then
				local o = Occupant.new({ belted = model:GetAttribute("Belted") ~= false, airbag = car.airbag })
				Occupant.crash(o, vector.create(vector.dot(change, b.x), 0, vector.dot(change, b.z)), 0.1, (Crush.depth(car.crush, "left")))
				local harm = Body.seated(o)
				if o.ejected then
					person.humanoid.Sit = false
					harm.down = true
					person.root.CFrame = car.root.CFrame * CFrame.new(0, 0.3 / S, -(car.spec.crush.nose + 0.6) / S)
				end
				hurt(person, harm, if o.ejected then car.before else nil)
			end
			table.clear(car.past)
		end
		if speed > 1.4 and car.keeper then
			for _, person in people do
				if not person.loose and not person.humanoid.SeatPart then
					meet(car, b, person)
				end
			end
		end
		-- Nobody at the wheel: sleep once it stands still.
		if not car.driver and car.keeper then
			car.still = if speed < 0.12 then car.still + dt else 0
			if car.still > 1.5 then
				keep(car, nil)
			end
		end
	end
	-- Hand a parked car to whoever is about to hit it, so that both halves of a crash happen in one place.
	for _, car in cars do
		if car.keeper == nil then
			for _, near in drivers do
				if vector.magnitude((near.root.Position - car.root.Position) :: any) * S < 7 + near.fast * 0.9 and near.fast > 0.5 then
					car.still = 0
					keep(car, near.keeper)
					break
				end
			end
		end
	end
	for character, p in people do
		local v = p.root.AssemblyLinearVelocity * S :: any
		if p.loose then
			local l = p.loose
			l.since += dt
			l.still = if vector.magnitude(v) < 0.3 then l.still + dt else 0
			if second >= 1 then
				Ragdoll.brace(l, p.humanoid.Health > 0)
			end
			if p.humanoid.Health > 0 and l.still > 0.6 and l.since > l.stunned + 1.2 then
				Ragdoll.rise(character, l)
				p.loose = nil
				local player = Players:GetPlayerFromCharacter(character)
				if player and p.root:CanSetNetworkOwnership() then
					p.root:SetNetworkOwner(player)
				end
			end
		elseif not p.humanoid.SeatPart then
			-- Roblox falls 5.6 times too fast, so the height counts and not the speed on the ground.
			local down = -v.y
			if down > p.falling then
				p.falling = down
			elseif down < p.falling * 0.4 then
				local height = p.falling ^ 2 / 2 / (workspace.Gravity * S)
				p.falling = 0
				if height > 1.5 then
					local harm = Body.landing(math.sqrt(2 * Units.Gravity * height))
					if harm.damage > 0 or harm.down then
						hurt(p, harm, nil)
					end
				end
			end
		else
			p.falling = 0
		end
	end
	if second >= 1 then
		second = 0
	end
end)
