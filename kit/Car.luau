--!strict
--!native
-- A whole car. The game's engine moves one solid box; this module works out every force on it in
-- small steps of its own, so a car drives the same at 30 and at 240 frames per second.
-- Metres, kilograms, seconds, newtons. Axes as in Roblox: x right, y up, z back.
local Tire = require(script.Parent.Tire)
local Crush = require(script.Parent.Crush)
local Occupant = require(script.Parent.Occupant)

local Car = {}
local G = 9.81
local STEP = 1 / 480
Car.Step = STEP

export type Body = { p: vector, v: vector, w: vector, x: vector, y: vector, z: vector }
export type Input = { throttle: number, brake: number, steer: number, handbrake: number, gear: number?, clutch: number? }
export type Ground = { point: vector, normal: vector, surface: Tire.Surface, velocity: vector? }
export type Wheel = {
	mount: vector,
	front: boolean,
	left: number,
	reach: number,
	speed: number,
	spin: number,
	turn: number,
	angle: number,
	tire: Tire.State,
	load: number,
	abs: boolean,
	heat: number,
	flat: boolean,
	bent: number,
	jam: number,
	drive: number,
	grounded: boolean,
	bump: number,
	along: number,
}
export type State = {
	spec: any,
	wheels: { Wheel },
	crush: Crush.State,
	rpm: number,
	gear: number,
	shifting: number,
	since: number,
	wait: number,
	throttle: number,
	boost: number,
	steer: number,
	fuel: boolean,
	coolant: number,
	temp: number,
	alive: boolean,
	esc: { number },
	water: number,
	gravity: vector,
	accel: vector,
	travelled: number,
	occupants: { [any]: Occupant.State },
	skid: number,
	-- Force and torque from outside, such as another car. Used once, for one frame.
	outside: { vector }?,
}

local RAYS = { 0, 0.6, -0.6 }

function Car.new(spec: any): State
	local wheels = {}
	for i = 1, 4 do
		local front, left = i <= 2, if i % 2 == 1 then -1 else 1
		local axle = if front then spec.axles.front else spec.axles.rear
		wheels[i] = {
			mount = vector.create(left * axle.track / 2, axle.mount, axle.z),
			front = front,
			left = left,
			reach = axle.rest,
			speed = 0,
			spin = 0,
			turn = 0,
			angle = 0,
			tire = Tire.new(),
			load = axle.load,
			abs = false,
			heat = 40,
			flat = false,
			bent = 0,
			jam = 0,
			drive = spec.driven[i],
			grounded = false,
			bump = 0,
			along = 0,
		}
	end
	return {
		spec = spec,
		wheels = wheels,
		crush = Crush.new(spec.crush),
		rpm = spec.engine.idle,
		gear = 1,
		shifting = 0,
		since = 1,
		wait = 0,
		throttle = 0,
		boost = 0,
		steer = 0,
		fuel = true,
		coolant = 1,
		temp = 90,
		alive = true,
		esc = { 0, 0, 0, 0 },
		water = 0,
		gravity = vector.create(0, -G, 0),
		accel = vector.zero,
		travelled = 0,
		occupants = {},
		skid = 0,
	}
end

--- Start at `speed` m/s with turning wheels and a fitting gear.
function Car.setSpeed(s: State, speed: number)
	local box, engine = s.spec.gears, s.spec.engine
	local turn = speed / s.spec.tire.radius
	for _, w in s.wheels do
		w.spin, w.along = turn, speed
	end
	if speed <= 0 then
		return
	end
	local function at(g: number): number
		return turn * box[g] * box.final * 9.5493
	end
	s.gear = 1
	while s.gear < #box and at(s.gear) > engine.redline * 0.45 do
		s.gear += 1
	end
	s.rpm = math.max(engine.idle, at(s.gear))
end

--- Three rays per wheel, so that a kerb lifts the tyre bit by bit and not in one jump.
--- Calls `cast(origin, direction)` and expects a distance, a normal and a surface back.
function Car.feel(s: State, b: Body, cast: (vector, vector) -> (number?, vector?, Tire.Surface?, vector?)): { Ground | false }
	local out: { Ground | false } = {}
	for i, w in s.wheels do
		local axle = if w.front then s.spec.axles.front else s.spec.axles.rear
		local r = s.spec.tire.radius
		local top = b.p + b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z
		local length = axle.longest + r + 0.15 + math.max(0, -vector.dot(b.v, b.y)) / 30
		local best, normal, surface, moving = math.huge, nil :: vector?, nil :: Tire.Surface?, nil :: vector?
		for _, part in RAYS do
			local ahead = part * r
			local t, n, k, v = cast(top - b.z * ahead, b.y * -length)
			if t and n and vector.dot(n, b.y) > 0.3 then
				local bottom = t - math.sqrt(r * r - ahead * ahead) + r
				if bottom < best then
					best, normal, surface, moving = bottom, n, k, v
				end
			end
		end
		out[i] = if normal then { point = top - b.y * best, normal = normal, surface = surface or Tire.surface(nil), velocity = moving } else false
	end
	return out
end

local function torqueAt(curve: { { number } }, rpm: number): number
	if rpm <= curve[1][1] then
		return curve[1][2] * math.max(0, rpm / curve[1][1])
	end
	for i = 2, #curve do
		if rpm <= curve[i][1] then
			local a, b = curve[i - 1], curve[i]
			return a[2] + (b[2] - a[2]) * (rpm - a[1]) / (b[1] - a[1])
		end
	end
	return 0
end
Car.torqueAt = torqueAt

local function ratio(s: State): number
	local g = s.gear
	local box = s.spec.gears
	return if g == 0 then 0 elseif g < 0 then -box.reverse * box.final else box[g] * box.final
end

-- Which gear a calm or a hurried driver would take.
local function choose(s: State, speed: number, want: number, dt: number)
	local e, box = s.spec.engine, s.spec.gears
	s.since += dt
	if s.shifting > 0 then
		s.shifting -= dt
		return
	end
	if s.gear < 1 or #box < 2 or s.since < 0.35 then
		return
	end
	local r = s.spec.tire.radius
	local function at(g: number): number
		return math.abs(speed) / r * box[g] * box.final * 9.5493
	end
	local calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ^ 1.3
	local g = s.gear
	if g < #box and at(g) > calm then
		-- Under full power only shift when the next gear pulls at least as hard or the engine is out of breath.
		g += 1
	elseif g > 1 then
		local low = e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ^ 2.2
		local below = at(g - 1)
		if at(g) < low and below < math.min(calm * 0.94, e.redline * 0.93) then
			g -= 1
		end
	end
	if g ~= s.gear then
		s.gear = g
		s.shifting = box.shift
		s.since = 0
	end
end

--- Steering that a keyboard can handle: the lock shrinks with speed to what the tyres can use,
--- and a free wheel turns into the slide on its own, as caster makes it do in a real car.
local function steering(s: State, b: Body, i: Input, speed: number, dt: number)
	local k = s.spec.steer
	local v = math.max(math.abs(speed), 1)
	local useful = s.spec.wheelbase * s.spec.tire.grip * G / (v * v) + s.spec.tire.slipY * 1.15
	local most = math.min(k.lock, math.max(useful, 0.035))
	local want = math.clamp(i.steer, -1, 1) * most
	if speed > 4 then
		local side = vector.dot(b.v, b.x) + -vector.dot(b.w, b.y) * s.spec.axles.front.z * -1
		local slide = math.atan2(side, speed)
		if math.abs(slide) > 0.05 then
			want += slide * k.assist
		end
	end
	want = math.clamp(want, -k.lock, k.lock)
	local rate = k.rate * dt
	s.steer += math.clamp(want - s.steer, -rate, rate)
end

--- Moves everything on by one frame. `ground` comes from Car.feel, `hits` from the crumple zones.
--- Returns the mean force and torque (world axes, about the centre of mass, without gravity).
function Car.step(s: State, start: Body, input: Input, ground: { Ground | false }, hits: { Crush.Hit }?, time: number): (vector, vector, Body)
	local k = s.spec
	local n = math.max(1, math.ceil(time / STEP - 0.01))
	local dt = time / n
	local b: Body = table.clone(start)
	local total, twist = vector.zero, vector.zero
	local e, box = k.engine, k.gears
	local fwd = -vector.dot(b.v, b.z)
	local r = k.tire.radius
	local wheels = s.wheels

	-- Pedals. Pressing back while rolling forward brakes; at a standstill it reverses.
	local gas, stop = math.clamp(input.throttle, 0, 1), math.clamp(input.brake, 0, 1)
	local hold = math.clamp(input.handbrake, 0, 1)
	if input.gear then
		if input.gear ~= s.gear and s.shifting <= 0 then
			s.gear = math.clamp(math.round(input.gear), -1, #box)
			s.shifting = box.shift
		end
	else
		s.wait = if stop > 0 and gas == 0 and math.abs(fwd) < 0.4 and hold == 0 then s.wait + time else 0
		if s.wait > 0.35 and s.gear > 0 then
			s.gear = -1
		elseif gas > 0 and fwd > -0.6 and s.gear < 1 then
			s.gear = 1
		end
		if s.gear == -1 then
			gas, stop = stop, gas
		end
		choose(s, fwd, gas, time)
	end
	if not s.alive then
		gas = 0
	end
	local still = gas == 0 and stop == 0 and math.abs(fwd) < 0.3
	if still and not input.gear then
		stop = 0.4 -- a driver keeps a foot on the brake
	end
	steering(s, b, input, fwd, time)

	local gear = ratio(s)
	local inertia = k.inertia
	local iw = k.tire.inertia
	local axle0 = k.wheelbase
	s.skid = 0
	

	for _ = 1, n do
		local force, torque = vector.zero, vector.zero
		local speed = -vector.dot(b.v, b.z)
		local lateral = vector.dot(b.v, b.x)
		local yaw = vector.dot(b.w, b.y)

		local locked = e.idle == 0 or math.abs(wheels[1].drive * (wheels[1].spin + wheels[2].spin) + wheels[3].drive * (wheels[3].spin + wheels[4].spin)) * math.abs(gear) * 9.5493 >= e.idle * 1.6
		-- Traction control: no more torque than the driven tyres can turn into thrust.
		local cap = math.huge
		if k.aids.tc and gear ~= 0 then
			cap = 0
			-- The engine's flywheel turns along with the wheels.
			local heavy = iw + e.inertia * gear * gear / 2
			for _, w in wheels do
				if w.drive > 0 then
					local along = w.along * math.sign(gear)
					local goal = (math.max(along, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r
					cap += math.max(0, w.tire.fx * math.sign(gear) * r + heavy * (goal - w.spin * math.sign(gear)) / 0.05)
				end
			end
			cap /= math.abs(gear) * box.efficiency
		end

		-- Engine.
		s.throttle += (gas - s.throttle) * math.min(1, dt / 0.06)
		s.boost += (s.throttle - s.boost) * math.min(1, dt / (if s.throttle > s.boost then e.lag else 0.1))
		local rpm = s.rpm
		local gasNow = s.throttle
		if s.shifting > 0 or rpm > e.redline then
			gasNow = 0
		end
		local pull = torqueAt(e.torque, rpm) * (if e.lag > 0 then 0.55 + 0.45 * s.boost else 1) * e.scale
		local te = 0
		if s.alive then
			te = math.min(pull * gasNow, if locked then cap else math.huge) - (e.drag[1] + e.drag[2] * rpm) * (1 - gasNow)
			if e.idle > 0 and rpm < e.idle * 1.1 then
				te += (e.idle * 1.1 - rpm) * 0.35
			end
		else
			te = -(e.drag[1] + e.drag[2] * rpm) - (if rpm > 1 then 20 else 0)
		end

		-- Stability control: brake one wheel when the car turns more or less than the driver asks.
		local esc = s.esc
		esc[1], esc[2], esc[3], esc[4] = 0, 0, 0, 0
		if k.aids.esc and speed > 6 and hold == 0 then
			local ask = -speed * s.steer / (axle0 * (1 + (speed / k.steer.calm) ^ 2))
			local most = 0.95 * k.tire.grip * G / speed
			ask = math.clamp(ask, -most, most)
			local off = yaw - ask
			if math.abs(off) > 0.09 then
				local over = off * (if math.abs(ask) > 0.02 then math.sign(ask) else math.sign(yaw)) > 0
				local press = math.min((math.abs(off) - 0.09) * 9000, 2600)
				if over then
					-- yaw > 0 turns left: brake the front wheel on the outside.
					esc[if yaw > 0 then 2 else 1] = press
				else
					esc[if ask > 0 then 3 else 4] = press * 0.6
				end
			end
		end

		local roll: { number } = { 0, 0 }
		roll[1] = (wheels[2].reach - wheels[1].reach) * k.axles.front.bar
		roll[2] = (wheels[4].reach - wheels[3].reach) * k.axles.rear.bar

		for i, w in wheels do
			local axle = if w.front then k.axles.front else k.axles.rear
			local arm = b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z
			local top = b.p + arm
			local g = ground[i]
			-- Ackermann: the inner wheel turns more.
			local angle = w.bent
			if w.front and s.steer ~= 0 then
				local t = math.tan(s.steer)
				angle += math.atan(axle0 * t / (axle0 + k.steer.ackermann * w.left * -t * axle.track / 2))
			end
			w.angle = angle
			local tire = w.tire
			local away = math.huge
			local up = 1
			local moving = vector.zero
			local radius = if w.flat then r * 0.75 else r
			if g then
				up = vector.dot(b.y, g.normal)
				moving = g.velocity or vector.zero
				if up > 0.2 then
					away = vector.dot(top - g.point, g.normal) / up - radius
				end
			end
			-- Rough ground shakes the wheel by the distance covered.
			if g and g.surface.rough > 0 then
				w.bump = g.surface.rough * (math.sin(s.travelled * 9.7 + i * 2.1) + 0.6 * math.sin(s.travelled * 23.3 + i * 4.3)) * 0.5
				away -= w.bump
			end
			local squeeze = w.reach - away
			local fz = 0
			local closing = 0
			if g and squeeze > 0 then
				closing = w.speed - vector.dot(b.v + vector.cross(b.w, arm) - moving, g.normal) / up
				fz = math.max(0, k.tire.stiffness * squeeze + 350 * closing)
			end
			-- Spring, damper, anti-roll bar, bump stop.
			local x = axle.free - w.reach
			-- Dampers let go at high speed, so a kerb is a thump and not a hammer.
			local damp = (if w.speed < 0 then axle.bump else axle.rebound) / (1 + math.abs(w.speed) * 0.35)
			local fs = math.max(0, axle.spring * x) + (if w.front then roll[1] else roll[2]) * -w.left
			local short = axle.shortest + 0.02 - w.reach
			if short > 0 then
				-- Rubber: hard on the way in, tired on the way out.
				fs += (short * 90e3 + short * short * 1.5e6) * (if w.speed > 0 then 0.3 else 1)
			end
			local m = k.tire.mass
			w.speed += (fs + m * G - fz * up) / m * dt
			w.speed /= 1 + damp * dt / m
			fs -= damp * w.speed
			w.reach += w.speed * dt
			if w.reach > axle.longest then
				w.reach, w.speed = axle.longest, math.min(0, w.speed)
				if fz == 0 then
					fs = 0
				end
			elseif w.reach < axle.shortest - 0.03 then
				w.reach, w.speed = axle.shortest - 0.03, math.max(0, w.speed)
			end
			local push = fs + (if fz > 0 then m * G else 0)
			force += b.y * push
			torque += vector.cross(arm, b.y * push)

			w.load = fz
			w.grounded = fz > 0
			local vx, vy = 0, 0
			local rolling = r - math.clamp(squeeze, 0, 0.05) / 3
			if g and fz > 0 then
				local c, d = math.cos(angle), math.sin(angle)
				local ahead = b.z * -c + b.x * d
				ahead = vector.normalize(ahead - g.normal * vector.dot(ahead, g.normal))
				local right = vector.cross(ahead, g.normal)
				local foot = arm - b.y * (w.reach + radius)
				local v = b.v + vector.cross(b.w, foot) - moving
				vx, vy = vector.dot(v, ahead), vector.dot(v, right)
				local surface = g.surface
				local mu = k.tire.grip * surface.grip * Tire.wetness(surface, s.water, math.abs(vx), k.tire.pressure)
				if w.flat then
					mu *= 0.45
				end
				Tire.step(tire, k.tire, surface, mu, vx, vy, w.spin * rolling, fz, -w.left * axle.camber, dt)
				local f = ahead * tire.fx + right * tire.fy
				force += f
				-- Suspension links carry part of the load past the springs.
				torque += vector.cross(arm - b.y * (w.reach + radius - axle.link), f)
				if tire.slip > 1.6 and math.abs(vx) + math.abs(w.spin * r) > 2 then
					s.skid = math.max(s.skid, math.min(1, (tire.slip - 1.6) / 2))
				end
			else
				Tire.step(tire, k.tire, Tire.surface(nil), 0, 0, 0, 0, 0, 0, dt)
			end

			w.spin -= tire.fx * rolling / iw * dt
			w.along = vx
			-- Brakes: heat, fade, ABS. Friction may stop a wheel, never turn it back.
			local fade = 1 - 0.5 * math.clamp((w.heat - 450) / 400, 0, 1)
			local want = stop * axle.brake * fade
			w.abs = false
			if k.aids.abs and math.abs(vx) > 1.5 and fz > 0 then
				-- ABS keeps the wheel just short of its best slip.
				local way = math.sign(vx)
				local goal = vx * (1 - 0.95 * math.max(tire.peakX, 0.05)) / r
				local most = math.max(0, -tire.fx * way * r + iw * (w.spin - goal) * way / 0.012)
				w.abs = want > most
				want = math.min(want, most)
			end
			want += esc[i]
			if not w.front then
				want += hold * k.brakes.hand
			end
			want += w.jam
			local drag = want + (if g and fz > 0 then (g.surface.rolling * (if w.flat then 6 else 1)) * fz * r else 0.4)
			w.heat += (want * math.abs(w.spin) / 4200 - (w.heat - 25) * (0.004 + math.abs(speed) * 0.0006)) * dt
			local slow = drag / iw * dt
			w.spin = if math.abs(w.spin) <= slow then 0 else w.spin - math.sign(w.spin) * slow
		end

		-- Clutch and gearbox. Solved as one impulse, so a stiff driveline can't blow up.
		local we = rpm / 9.5493 + te / e.inertia * dt
		if gear ~= 0 then
			local wg, inv = 0, 0
			for _, w in wheels do
				wg += w.drive * w.spin * gear
				inv += w.drive * w.drive * gear * gear / iw
			end
			local grab = e.peak * 1.6
			if s.shifting > 0 then
				grab = 0
			elseif not locked then
				-- Pulling away: the clutch slips and holds the engine where it pulls.
				local bite = e.idle * 1.05 + (e.launch - e.idle) * s.throttle
				grab = math.clamp((we * 9.5493 - bite) * 1.1, if gas > 0 then 12 else 0, e.peak * 1.6)
				if gas == 0 and not input.gear then
					grab = 0
				end
			end
			if not locked then
				grab = math.min(grab, math.max(12, cap))
			end
			for _, w in wheels do
				if w.abs and w.drive > 0 then
					grab = 0 -- the gearbox lets go while ABS works
				end
			end
			if input.clutch then
				grab *= 1 - math.clamp(input.clutch, 0, 1)
			end
			local pass = math.clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab)
			we -= pass / e.inertia * dt
			local out = pass * gear * (if pass > 0 then box.efficiency else 1)
			for _, w in wheels do
				w.spin += out * w.drive / iw * dt
			end
			-- Limited slip: friction between two sides of an axle, or between the axles.
			for _, pair in k.locks do
				local a, c = wheels[pair[1]], wheels[pair[2]]
				local most = pair[3] + pair[4] * math.abs(out)
				local t = math.clamp((a.spin - c.spin) * iw / 2 / dt, -most, most)
				a.spin -= t / iw * dt
				c.spin += t / iw * dt
			end
		end
		s.rpm = math.clamp(we * 9.5493, 0, e.redline * 1.15)

		-- Air.
		local flow = vector.magnitude(b.v)
		if flow > 1 then
			force -= b.v * (0.6125 * k.aero.drag * flow)
			local lift = -0.6125 * speed * speed
			force += b.y * (lift * (k.aero.front + k.aero.rear))
			torque += vector.cross(b.z * k.axles.front.z, b.y * (lift * k.aero.front)) + vector.cross(b.z * k.axles.rear.z, b.y * (lift * k.aero.rear))
		end

		if hits and #hits > 0 then
			local f, t = Crush.step(s.crush, hits, b.p, b.x, b.y, b.z, b.v, b.w, dt)
			force += f
			torque += t
		end

		if s.outside then
			force += s.outside[1]
			torque += s.outside[2]
		end

		-- Move the copy, so that the next small step sees the result of this one.
		total += force
		twist += torque
		local a = force / k.mass
		b.v += (a + s.gravity) * dt
		b.p += b.v * dt
		local turn = vector.create(vector.dot(torque, b.x), vector.dot(torque, b.y), vector.dot(torque, b.z))
		local wb = vector.create(vector.dot(b.w, b.x), vector.dot(b.w, b.y), vector.dot(b.w, b.z))
		turn -= vector.cross(wb, vector.create(wb.x * inertia.x, wb.y * inertia.y, wb.z * inertia.z))
		wb += vector.create(turn.x / inertia.x, turn.y / inertia.y, turn.z / inertia.z) * dt
		b.w = b.x * wb.x + b.y * wb.y + b.z * wb.z
		b.x = vector.normalize(b.x + vector.cross(b.w, b.x) * dt)
		local y = b.y + vector.cross(b.w, b.y) * dt
		b.y = vector.normalize(y - b.x * vector.dot(y, b.x))
		b.z = vector.cross(b.x, b.y)
		s.travelled += math.abs(speed) * dt
		s.accel = vector.create(vector.dot(a, b.x), vector.dot(a, b.y) - G, vector.dot(a, b.z))
		if (hits and #hits > 0) or vector.magnitude(s.accel) > 25 then
			local flat = vector.create(s.accel.x, 0, s.accel.z)
			for _, o in s.occupants do
				local dent = 0
				if (hits and #hits > 0) then
					local _, deep = Crush.depth(s.crush, if o.door > 0 then "right" else "left")
					dent = deep
				end
				Occupant.step(o, flat, dt, dent)
			end
		else
			for _, o in s.occupants do
				if o.awake > 0 then
					Occupant.step(o, vector.zero, dt)
				end
			end
		end
	end
	for _, w in wheels do
		w.turn = (w.turn + w.spin * time) % (2 * math.pi)
	end
	s.outside = nil
	Car.wear(s, time)
	return total / n, twist / n, b
end

--- What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres.
function Car.wear(s: State, dt: number)
	local c = s.crush
	if c.worst > 0.02 then
		local mean = Crush.depth(c, "front")
		if mean > 0.18 then
			s.coolant = math.max(0, s.coolant - dt * mean / 25)
		end
		if mean > 0.62 then
			s.alive = false
		end
		local front = c.zones[1].columns
		-- The two outer columns sit in front of the wheels.
		for i = 1, 2 do
			local deep = (if i == 1 then front[1] else front[9]).bent
			local w = s.wheels[i]
			w.bent = math.max(math.abs(w.bent), math.clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left
			if deep > 0.5 then
				w.jam = 1500 * math.min(1, (deep - 0.5) * 8)
				w.flat = true
			end
		end
	end
	local run = s.rpm / 6000
	s.temp += ((90 + (1 - s.coolant) * 160) - s.temp) * dt * (0.01 + 0.03 * run)
	if s.temp > 135 then
		s.alive = false
	end
end

return Car
