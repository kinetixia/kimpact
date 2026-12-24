--!strict
--!native
-- A person in a seat while the car around them stops. Chest and head are two masses; belt,
-- airbag, seat, door and windscreen are springs with a limit. The head's acceleration gives HIC15.
local Occupant = {}

export type State = {
	belted: boolean,
	airbag: boolean,
	-- +1 when the nearest door is on the right, -1 on the left.
	door: number,
	chest: vector,
	chestSpeed: vector,
	head: vector,
	headSpeed: vector,
	awake: number,
	fired: number,
	hic: number,
	chestG: number,
	headG: number,
	trace: { number },
	ejected: vector?,
	glass: boolean,
}

local CHEST, HEAD, G = 38, 4.6, 9.81
local STEP = 1 / 1920

function Occupant.new(o: { belted: boolean?, airbag: boolean?, door: number? }?): State
	local k = o or {}
	return {
		belted = k.belted ~= false,
		airbag = k.airbag ~= false,
		door = k.door or -1,
		chest = vector.zero,
		chestSpeed = vector.zero,
		head = vector.zero,
		headSpeed = vector.zero,
		awake = 0,
		fired = -1,
		hic = 0,
		chestG = 0,
		headG = 0,
		trace = {},
		ejected = nil,
		glass = false,
	}
end

-- A padded surface: pushes back only, up to a limit, and swallows most of the energy.
local function pad(way: number, speed: number, stiff: number, limit: number): number
	if way <= 0 then
		return 0
	end
	local f = math.min(stiff * way, limit)
	return if speed > 0 then f else f * 0.15
end
Occupant.pad = pad

local WINDOW = 28
local function track(s: State, g: number)
	local list = s.trace
	table.insert(list, g)
	if #list > WINDOW + 1 then
		table.remove(list, 1)
	end
	local n, sum = #list, 0
	if g < 20 and s.headG < 20 then
		return
	end
	for i = n - 1, 1, -1 do
		sum += (list[i] + list[i + 1]) / 2 * STEP
		local t = (n - i) * STEP
		s.hic = math.max(s.hic, t * (sum / t) ^ 2.5)
	end
end

--- `a`: what an accelerometer in the car reads, in the car's axes, without gravity, m/s².
--- `dent`: how far the door on this person's side has come in, metres.
function Occupant.step(s: State, a: vector, dt: number, dent: number?)
	local hard = vector.magnitude(a)
	if hard > 3 * G then
		s.awake = 0.25
	end
	if s.awake <= 0 or s.ejected then
		return
	end
	s.awake -= dt
	if s.airbag and s.fired < 0 and a.z > 12 * G then
		s.fired = 0
	end
	local steps = math.max(1, math.round(dt / STEP))
	local h = dt / steps
	for _ = 1, steps do
		if s.fired >= 0 then
			s.fired += h
		end
		local bag = s.fired > 0.02
		-- Forward is -z.
		local way, speed = -s.chest.z, -s.chestSpeed.z
		local side, sideSpeed = s.chest.x * s.door, s.chestSpeed.x * s.door
		local fz, fx = 0, 0
		if s.belted then
			fz += pad(way - 0.01, speed, 110e3, 10.5e3)
			fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3))
			if bag then
				fz += pad(way - 0.12, speed, 60e3, 6e3)
			end
		else
			-- Knees and cushion hold back little. Then come airbag and steering wheel.
			fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, if bag then 95e3 else 160e3, if bag then 19e3 else 17e3)
		end
		fz -= pad(-way, -speed, 80e3, 25e3)
		local gap = math.max(0.02, 0.13 - (dent or 0))
		fx -= s.door * pad(side - gap, sideSpeed, 150e3, 20e3)
		fx += s.door * pad(-side - 0.6, -sideSpeed, 100e3, 15e3)
		local fy = -s.chest.y * 40e3 - s.chestSpeed.y * 900

		-- The neck: loose at first, stiff at its end.
		local rel = s.head - s.chest
		local len = vector.magnitude(rel)
		local neck = rel * -(900 + math.max(0, len - 0.12) * 14e3) - (s.headSpeed - s.chestSpeed) * 28
		local hz, hx = 0, 0
		local headWay, headSpeed = -s.head.z, -s.headSpeed.z
		if bag then
			hz += pad(headWay - 0.12, headSpeed, 12e3, if s.belted then 2.3e3 else 1.6e3)
		end
		if headWay > 0.52 then
			-- Windscreen or wheel rim.
			if not s.belted and headSpeed > 11 and not s.glass then
				s.glass = true
			end
			hz += pad(headWay - 0.52, headSpeed, 260e3, 9e3)
			if s.glass and headWay > 0.6 and speed > 5 then
				s.ejected = s.chestSpeed
			end
		end
		hz -= pad(-headWay - 0.05, -headSpeed, 40e3, 12e3)
		local headSide = s.head.x * s.door
		hx -= s.door * pad(headSide - (gap + 0.06), s.headSpeed.x * s.door, 220e3, 14e3)

		local push = vector.create(fx, fy, fz) - neck
		local pull = vector.create(hx, 0, hz) + neck
		s.chestSpeed += (push / CHEST - a) * h
		s.headSpeed += (pull / HEAD - a) * h
		s.chest += s.chestSpeed * h
		s.head += s.headSpeed * h
		s.chestG = math.max(s.chestG, vector.magnitude(push) / CHEST / G)
		local g = vector.magnitude(pull) / HEAD / G
		s.headG = math.max(s.headG, g)
		track(s, g)
	end
	if s.awake <= 0 then
		s.chest, s.chestSpeed, s.head, s.headSpeed = vector.zero, vector.zero, vector.zero, vector.zero
		table.clear(s.trace)
		s.fired = -1
		s.airbag = false
	end
end

--- Feed a whole crash at once: the change of speed in the car's axes and how long it took.
--- The shape is a half sine, the usual first guess for a crash pulse.
function Occupant.crash(s: State, change: vector, time: number, dent: number?)
	local dt = 1 / 480
	local t = math.clamp(time, 0.01, 0.3)
	local n = math.ceil(t / dt)
	for i = 1, n do
		Occupant.step(s, change * (math.pi / 2 / t * math.sin(math.pi * (i - 0.5) / n)), dt, dent)
	end
	for _ = 1, 120 do
		Occupant.step(s, vector.zero, dt, dent)
	end
end

return Occupant
