--!strict
-- Turns a short card of a car, the numbers a data sheet has, into everything the physics needs.
local Spec = {}
local G = 9.81

local function tyre(size: string): (number, number)
	local w, a, rim = string.match(size, "^(%d+)/(%d+)%s*[ZR]+%s*(%d+)$")
	if not w then
		error(`Write the tyre size like 225/45 R17, not "{size}".`)
	end
	local width = tonumber(w) :: number / 1000
	return (tonumber(rim) :: number) * 0.0127 + width * (tonumber(a) :: number) / 100, width
end

--- A usual torque curve through the peak torque and the peak power.
local function curve(k: any): { { number } }
	if k.torqueCurve then
		return k.torqueCurve
	end
	local red, watts = k.redline, k.kw * 1000
	local full = watts / k.nm * 9.5493
	if k.electric then
		local out = { { 1, k.nm }, { full, k.nm } }
		for i = 1, 6 do
			local n = full + (red - full) * i / 6
			table.insert(out, { n, watts * (1 - 0.1 * i / 6) / n * 9.5493 })
		end
		return out
	end
	local at = k.powerAt or red * 0.88
	if k.turbo then
		local from = math.max(k.idle * 1.8, 1500)
		return {
			{ k.idle, k.nm * 0.5 },
			{ from, k.nm },
			{ math.max(from + 200, math.min(full, at)), k.nm },
			{ math.max(at, full + 100), watts / math.max(at, full + 100) * 9.5493 },
			{ red, watts / red * 9.5493 * 0.92 },
		}
	end
	local peak = k.torqueAt or red * 0.62
	return { { k.idle, k.nm * 0.66 }, { peak * 0.55, k.nm * 0.88 }, { peak, k.nm }, { at, watts / at * 9.5493 }, { red, watts / red * 9.5493 * 0.9 } }
end

local kinds = {
	mass = "number",
	wheelbase = "number",
	track = "number",
	length = "number",
	width = "number",
	height = "number",
	tyre = "string",
	kw = "number",
	nm = "number",
	redline = "number",
	gears = "table",
	final = "number",
}
local limits = { mass = { 300, 40000 }, wheelbase = { 1.4, 7 }, track = { 0.9, 2.6 }, length = { 2, 13 }, width = { 1.1, 2.6 }, height = { 0.9, 4 }, kw = { 5, 1500 }, nm = { 20, 3000 }, redline = { 1500, 25000 }, final = { 0.5, 20 } }

--- What is wrong with a card, or nil.
function Spec.check(k: any): string?
	for name, kind in kinds do
		if type(k[name]) ~= kind then
			return `{name} is missing or not a {kind}.`
		end
	end
	for name, l in limits do
		if not (k[name] >= l[1] and k[name] <= l[2]) then
			return `{name} is {k[name]}. It has to lie between {l[1]} and {l[2]}. Lengths are in metres, mass in kilograms.`
		end
	end
	if k.wheelbase >= k.length then
		return "The wheelbase has to be shorter than the car."
	end
	if not (k.drive == nil or k.drive == "fwd" or k.drive == "rwd" or k.drive == "awd") then
		return "drive is fwd, rwd or awd."
	end
	if #k.gears < 1 then
		return "A car needs at least one gear."
	end
	return nil
end

function Spec.derive(k: any): any
	local problem = Spec.check(k)
	if problem then
		error(`{k.name or "Car"}: {problem}`, 2)
	end
	local radius, width = tyre(k.tyre)
	local share = k.front or 0.55
	local L = k.wheelbase
	local up = k.comHeight or math.clamp(k.height * 0.37, 0.4, 1.4)
	local zf, zr = -L * (1 - share), L * share
	local m = k.mass
	local hub = 32 + 20 * radius -- wheel, brake and half of the links
	local grip = k.grip or 1.02
	local travel = k.travel or 0.09
	local electric = k.electric == true

	local function axle(front: boolean): any
		local load = m * G * (if front then share else 1 - share) / 2
		local hz = (k.ride or 1.35) * (if front then 1 else 1.12)
		local sprung = load / G - hub
		local spring = sprung * (2 * math.pi * hz) ^ 2
		local critical = 2 * math.sqrt(spring * sprung)
		local rest = 0.45
		-- Heights are over the centre of mass. The wheel's middle rests one radius over the road.
		local squash = load / (k.tyreStiffness or 230e3)
		return {
			track = k.track,
			z = if front then zf else zr,
			mount = radius - squash - up + rest,
			rest = rest,
			free = rest + sprung * G / spring,
			longest = rest + travel,
			shortest = rest - travel,
			spring = spring,
			bump = critical * 0.24,
			rebound = critical * 0.42,
			bar = spring * (if front then (k.barFront or 0.55) else (k.barRear or (if k.drive == "fwd" or k.drive == nil then 0.7 else 0.3))),
			load = load,
			camber = 0.012,
			link = 0.12 * up,
			brake = 0,
		}
	end
	local front, rear = axle(true), axle(false)
	-- Brakes that can lock every wheel, split the way the load moves under hard braking.
	local shift = m * G * 1.1 * up / L / 2
	front.brake = (front.load + shift) * grip * 1.35 * radius
	rear.brake = math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius

	local drive = k.drive or "fwd"
	local split = if drive == "fwd" then 1 elseif drive == "rwd" then 0 else (k.split or 0.4)
	local torque = curve(k)
	local peak = 0
	for _, t in torque do
		peak = math.max(peak, t[2])
	end
	local gears = table.clone(k.gears)
	gears.final = k.final
	gears.reverse = k.reverse or (k.gears[1] * 0.95)
	gears.shift = if #k.gears == 1 then 0 else (k.shift or 0.2)
	gears.efficiency = k.efficiency or (if drive == "awd" then 0.9 else 0.93)
	local locks = {}
	local lsd = k.lsd or 0
	if split > 0 then
		table.insert(locks, { 1, 2, 15, if drive == "fwd" then lsd else lsd * 0.5 })
	end
	if split < 1 then
		table.insert(locks, { 3, 4, 15, lsd })
	end
	if drive == "awd" then
		table.insert(locks, { 1, 3, 60, 0.12 })
		table.insert(locks, { 2, 4, 60, 0.12 })
	end

	-- Crumple zones. A front at 56 km/h into a rigid wall folds by `crush56` metres.
	local v56 = 56 / 3.6
	local function zone(depth: number, at: number, start: number): any
		local base = start * m * G
		return { depth = depth, base = base, rate = math.max(2e5, 2 * (0.5 * m * v56 * v56 - base * at) / (at * at)) }
	end
	local overhang = k.overhang or (k.length - L) * 0.47
	local nose, tail = -zf + overhang, k.length - L - overhang + zr
	local size = k.length / 4.3

	return {
		name = k.name or "Car",
		card = k,
		mass = m,
		wheelbase = L,
		comHeight = up,
		inertia = vector.create(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * (0.335 * k.width) ^ 2),
		size = vector.create(k.width, k.height, k.length),
		axles = { front = front, rear = rear },
		tire = {
			radius = radius,
			width = width,
			grip = grip,
			slipX = 0.1,
			slipY = 0.135,
			sense = 0.09,
			side = k.gripSide or 0.86,
			load = m * G / 4,
			stiffness = k.tyreStiffness or 230e3,
			pressure = 230,
			mass = hub,
			inertia = 0.75 * (hub * 0.5) * radius * radius,
		},
		engine = {
			torque = torque,
			peak = peak,
			idle = if electric then 0 else k.idle or 800,
			redline = k.redline,
			launch = k.launch or (if k.turbo then 2300 else k.redline * 0.42),
			inertia = if electric then 0.06 else 0.11 + 0.0002 * peak,
			drag = if electric then { peak * 0.12, 0 } else { 8 + peak * 0.03, 0.0045 * (peak / 200) },
			lag = if k.turbo then 0.35 else 0,
			scale = k.scale or 1,
		},
		gears = gears,
		locks = locks,
		driven = { split / 2, split / 2, (1 - split) / 2, (1 - split) / 2 },
		brakes = { hand = rear.load * 1.25 * grip * radius },
		steer = { lock = math.rad(k.lock or 35), rate = math.rad(k.steerRate or 80), assist = k.assist or 0.55, ackermann = 0.8, calm = 27 },
		aero = { drag = (k.cd or 0.31) * (k.area or 0.83 * k.width * k.height), front = k.liftFront or 0.05, rear = k.liftRear or 0.08 },
		aids = { abs = k.abs ~= false, tc = k.tc ~= false, esc = k.esc ~= false },
		crush = {
			width = k.width,
			height = k.height,
			nose = nose,
			tail = tail,
			low = 0.5 - up,
			high = 0.82 - up,
			cellUp = 0.18 + k.height * 0.31 - up + 0.05,
			front = zone((k.crushFront or 0.9) * math.min(size, 1.2), k.crush56 or 0.6, 7),
			rear = zone(0.75 * math.min(size, 1.2), 0.65, 5),
			side = { depth = 0.24, base = 9 * m * G, rate = 1.1e6 },
		},
	}
end

return Spec
