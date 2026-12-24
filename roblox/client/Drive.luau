--!strict
-- Moves the cars this computer is responsible for: rays for wheels and crumple zones in, one force
-- and one torque out. Runs once per frame, before Roblox's own physics.
local CollectionService = game:GetService("CollectionService")
local Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")
local Units = require(Folder.Units)
local Config = require(Folder.Config)
local Car = require(Folder.Car)
local Crush = require(Folder.Crush)
local Tire = require(Folder.Tire)
local Rig = require(Folder.Rig)
local Drive = {}
local S = Units.Stud

export type Unit = { model: Model, root: BasePart, push: VectorForce, twist: Torque, spec: any, state: any, input: any, body: any, params: RaycastParams, sent: string, wait: number, leads: Unit? }
local broken: { [Instance]: number } = {}

function Drive.params(model: Model): RaycastParams
	local p = RaycastParams.new()
	p.FilterType = Enum.RaycastFilterType.Exclude
	p.FilterDescendantsInstances = { model }
	p.CollisionGroup = Rig.Groups.Feel
	p.RespectCanCollide = true
	return p
end

local function propOf(part: Instance?): Instance?
	while part and part ~= workspace do
		if CollectionService:HasTag(part, "SmithProp") then
			return part
		end
		part = part.Parent
	end
	return nil
end

local function ground(u: Unit): any
	return Car.feel(u.state, u.body, function(from, down)
		local hit = workspace:Raycast((from / S) :: any, (down / S) :: any, u.params)
		if not hit then
			return nil
		end
		local part = hit.Instance :: BasePart
		return hit.Distance * S, hit.Normal :: any, Tire.surface(hit.Material.Name), if part.Anchored then nil else (part:GetVelocityAtPosition(hit.Position) * S) :: any
	end)
end

local function facing(u: Unit, normal: vector): any
	local b, best, zone = u.body, -2, nil
	for _, q in u.state.crush.zones do
		local f = vector.dot(b.x * q.axis.x + b.y * q.axis.y + b.z * q.axis.z, normal)
		if f > best then
			best, zone = f, q
		end
	end
	return zone
end

local function zones(u: Unit, near: boolean, dt: number, all: { [Model]: Unit }, met: { [any]: any }): { any }?
	local b, hits = u.body, {}
	for i, q in u.state.crush.zones do
		local a = b.x * q.axis.x + b.y * q.axis.y + b.z * q.axis.z
		if vector.dot(b.v, a) < 0.4 and not near then
			continue
		end
		local far = q.depth + vector.magnitude(b.v) * dt * 1.5 + 0.05 + (if near then 1.2 else 0)
		for j, c in q.columns do
			local from = b.p + b.x * c.at.x + b.y * c.at.y + b.z * c.at.z
			local hit = workspace:Raycast((from / S) :: any, (a * far / S) :: any, u.params)
			-- Ramps and kerbs belong to the wheels.
			if not hit or hit.Normal.Y > 0.6 or vector.dot(hit.Normal :: any, a) > -0.2 then
				continue
			end
			local part = hit.Instance :: BasePart
			local model = part:FindFirstAncestorOfClass("Model")
			local other = model and all[model]
			local prop = if other then nil else propOf(part)
			if prop and broken[prop] then
				continue
			end
			local key: any = other or prop or part
			local o = met[key]
			if not o then
				local loose = not part.Anchored
				o = { id = key, velocity = if loose then (part:GetVelocityAtPosition(hit.Position) * S) :: any else vector.zero, mass = if loose then part.AssemblyMass * Units.Mass else math.huge, part = part, sum = vector.zero, count = 0 }
				if prop and not loose then
					o.prop = prop
					o.strength = (Config.Props[prop:GetAttribute("Kind") :: string] or Config.Props.Default)[1]
				end
				if other then
					local face = facing(other, hit.Normal :: any)
					o.car, o.depth, o.base, o.rate, o.mass = other, face.depth, face.base, face.rate, other.spec.mass
					o.velocity = other.body.v + vector.cross(other.body.w, (hit.Position * S) :: any - other.body.p)
				end
				met[key] = o
			end
			-- One of two cars that live here works out the crash for both.
			if other and other.leads == u then
				continue
			end
			local way = hit.Distance * S
			if not other and way > q.depth + vector.magnitude(b.v - o.velocity) * dt * 1.5 + 0.05 then
				continue
			end
			local point = (hit.Position * S) :: any
			o.sum += point
			o.count += 1
			table.insert(hits, { zone = i, column = j, point = point, normal = hit.Normal :: any, body = o })
		end
	end
	return if #hits > 0 then hits else nil
end

--- mine: the cars to move. all: every car, by model.
function Drive.step(mine: { Unit }, all: { [Model]: Unit }, dt: number, dents: RemoteEvent, topple: RemoteEvent)
	local water = Units.option("Water") :: number
	for _, u in all do
		u.body = Units.body(u.root)
		u.leads = nil
	end
	for i, u in mine do
		for j, other in mine do
			local gap = other.body.p - u.body.p
			local d = vector.magnitude(gap)
			if i ~= j and d < 9 and vector.dot(u.body.v, gap) / d > vector.dot(other.body.v, -gap) / d + (if i > j then 1e-6 else 0) then
				u.leads = other
			end
		end
	end
	for _, u in mine do
		if u.root.Anchored then
			continue
		end
		local near = false
		for _, other in all do
			if other ~= u and vector.magnitude(other.body.p - u.body.p) < 9 then
				near = true
				break
			end
		end
		local s, b, met = u.state, u.body, {} :: { [any]: any }
		s.water = water
		local worst = s.crush.worst
		local hits = zones(u, near, dt, all, met)
		local force, torque = Car.step(s, b, u.input, ground(u), hits, dt)
		-- The car was worked out with real gravity, Roblox adds its own.
		force += vector.create(0, u.spec.mass * (workspace.Gravity * S - Units.Gravity), 0)
		u.push.Force = (force / Units.Force) :: any
		-- Turn the way the real car would, whatever inertia the box in Roblox has.
		local I, w = u.spec.inertia, b.w
		local wl = vector.create(vector.dot(w, b.x), vector.dot(w, b.y), vector.dot(w, b.z))
		local tl = vector.create(vector.dot(torque, b.x), vector.dot(torque, b.y), vector.dot(torque, b.z)) - vector.cross(wl, vector.create(wl.x * I.x, wl.y * I.y, wl.z * I.z))
		local turn = b.x * (tl.x / I.x) + b.y * (tl.y / I.y) + b.z * (tl.z / I.z)
		u.twist.Torque = u.root:AngularAccelerationToTorque(turn :: any, w :: any)
		for _, o in met do
			if o.broken and o.prop then
				broken[o.prop] = os.clock()
				topple:FireServer(o.prop)
			elseif o.impulse and o.count > 0 then
				local at = o.sum / o.count
				if o.car then
					local arm = at - o.car.body.p
					local was = o.car.state.outside
					local f = o.impulse / dt
					o.car.state.outside = { force = (if was then was.force else vector.zero) + f, torque = (if was then was.torque else vector.zero) + vector.cross(arm, f) }
					local ob = o.car.body
					for _, h in hits or {} do
						if h.body == o and (h.theirs or 0) > 0 then
							local l, n = h.point - ob.p, -h.normal
							Crush.dent(o.car.state.crush, vector.create(vector.dot(l, ob.x), vector.dot(l, ob.y), vector.dot(l, ob.z)), vector.create(vector.dot(n, ob.x), vector.dot(n, ob.y), vector.dot(n, ob.z)), h.theirs)
						end
					end
				elseif not o.part.Anchored then
					o.part:ApplyImpulseAtPosition((o.impulse / (Units.Mass * S)) :: any, (at / S) :: any)
				end
			end
		end
		-- Tell the server once the metal has stopped moving, or every tenth of a second.
		u.wait -= dt
		if (s.crush.worst > worst or u.sent == "") and u.wait <= 0 or (u.wait < -0.1 and u.wait > -1) then
			local text = Crush.write(s.crush)
			if text ~= u.sent then
				if s.crush.worst > 0.01 then
					dents:FireServer(u.model, text)
				end
				u.sent = text
				u.wait = 0.1
			end
		end
	end
	for prop, t in broken do
		if os.clock() - t > 3 then
			broken[prop] = nil
		end
	end
end
return Drive
