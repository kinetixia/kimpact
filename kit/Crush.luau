--!strict
--!native
-- Crumple zones as real forces. The solver of a game stops a car within one step, which is why
-- crashes there feel like hitting a wall with a brick. Here only the passenger cell is solid. In
-- front of it, columns measure how deep an obstacle has come in and push back like folding steel.
local Crush = {}

export type Column = { at: vector, across: number, up: number, share: number, peak: number, bent: number, force: number }
export type Zone = { name: string, axis: vector, side: vector, face: number, depth: number, base: number, rate: number, columns: { Column } }
export type State = { zones: { Zone }, cell: vector, middle: vector, hardest: number, worst: number }
-- What a column looks at: a flat piece of an obstacle.
export type Hit = { zone: number, column: number, point: vector, normal: vector, body: Obstacle, theirs: number? }
export type Obstacle = {
	id: any,
	velocity: vector,
	mass: number,
	-- Force it can take before it breaks off, for posts and fences.
	strength: number?,
	-- Another car: its own zone shares the way.
	depth: number?,
	base: number?,
	rate: number?,
	moved: vector?,
	impulse: vector?,
	broken: boolean?,
	force: number?,
}

local function zone(name: string, axis: vector, side: vector, face: number, depth: number, width: number, base: number, rate: number, spots: { vector }): Zone
	local columns: { Column } = {}
	local sum = 0
	for _, s in spots do
		sum += s.z
	end
	for _, s in spots do
		local at = axis * face + side * (s.x * width) + vector.create(0, s.y, 0)
		table.insert(columns, { at = at, across = s.x * width, up = s.y, share = s.z / sum, peak = 0, bent = 0, force = 0 })
	end
	return { name = name, axis = axis, side = side, face = face, depth = depth, base = base, rate = rate, columns = columns }
end

--- low, high: heights of bumper and bonnet over the centre of mass.
--- front, rear, side: { depth, at56 or work }. See Spec.luau for the numbers.
function Crush.new(k: any): State
	local x, y, z = vector.create(1, 0, 0), vector.create(0, 1, 0), vector.create(0, 0, 1)
	local function face(low: number, high: number): { vector }
		local out = {}
		for _, across in { -0.42, -0.21, 0, 0.21, 0.42 } do
			table.insert(out, vector.create(across, low, 0.75))
			table.insert(out, vector.create(across, high, 0.25))
		end
		return out
	end
	local flank = {}
	for _, along in { -0.4, -0.13, 0.13, 0.4 } do
		table.insert(flank, vector.create(along, k.low, 0.6))
		table.insert(flank, vector.create(along, k.high, 0.4))
	end
	local half = k.width / 2 - k.side.depth
	local front, rear = k.nose - k.front.depth, k.tail - k.rear.depth
	local zones = {
		zone("front", z * -1, x, front, k.front.depth, k.width, k.front.base, k.front.rate, face(k.low, k.high)),
		zone("rear", z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face(k.low, k.high)),
		zone("right", x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),
		zone("left", x * -1, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),
	}
	-- The middle of the passenger cell is not the centre of mass.
	local mid = z * ((rear - front) / 2)
	for i = 3, 4 do
		for _, c in zones[i].columns do
			c.at += mid
		end
	end
	return { zones = zones, cell = vector.create(half * 2, k.height * 0.62, front + rear), middle = mid + y * k.cellUp, hardest = 0, worst = 0 }
end

-- Folded steel springs back only a little: the force is gone after eight millimetres.
local BACK = 0.008
--- The force of one column that is pushed in by `deep` metres.
local function column(z: Zone, c: Column, deep: number): number
	c.peak = math.max(c.peak, deep)
	local d = c.peak
	-- Past 85 % nothing is left to fold: engine against firewall.
	local most = z.base * math.min(1, d / 0.02) + z.rate * d + math.max(0, d - z.depth * 0.85) * z.rate * 10
	c.bent = math.clamp(d - BACK, c.bent, z.depth)
	return c.share * most * math.max(0, 1 - (d - deep) / BACK)
end

--- How the way two cars push into each other is split, so that both feel the same force.
local function mine(z: Zone, o: Obstacle, way: number): number
	if not o.depth then
		return way
	end
	local kb, fb = o.rate or z.rate, o.base or z.base
	return math.clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way)
end

local SPREAD = 1.1
--- Adds up force and torque about the centre of mass. `p` and the axes describe the car now.
function Crush.step(s: State, hits: { Hit }, p: vector, x: vector, y: vector, z: vector, v: vector, w: vector, dt: number): (vector, vector)
	local force, torque = vector.zero, vector.zero
	local way: { { [number]: { deep: number, hit: Hit } } } = {}
	for _, h in hits do
		local o = h.body
		if o.broken then
			continue
		end
		local q = s.zones[h.zone]
		local a = x * q.axis.x + y * q.axis.y + z * q.axis.z
		local l = q.columns[h.column].at
		local from = p + x * l.x + y * l.y + z * l.z
		local facing = vector.dot(a, h.normal)
		if facing > -0.2 then
			continue
		end
		local free = vector.dot(h.point + (o.moved or vector.zero) - from, h.normal) / facing
		local deep = q.depth + (o.depth or 0) - free
		if deep > 0 then
			way[h.zone] = way[h.zone] or {}
			local own = mine(q, o, deep)
			h.theirs = math.max(h.theirs or 0, deep - own)
			way[h.zone][h.column] = { deep = own, hit = h }
		end
	end
	s.hardest = 0
	for i, list in way do
		local q = s.zones[i]
		local a = x * q.axis.x + y * q.axis.y + z * q.axis.z
		for j, c in q.columns do
			-- The bumper beam drags its neighbours along, so a post bends more than its own width.
			local deep, hit = 0, nil :: Hit?
			for n, other in list do
				local d = other.deep - SPREAD * (math.abs(q.columns[n].across - c.across) + 0.6 * math.abs(q.columns[n].up - c.up))
				if d > deep then
					deep, hit = d, other.hit
				end
			end
			c.force = 0
			if not hit then
				continue
			end
			local o = hit.body
			local f = column(q, c, deep)
			if f <= 0 then
				continue
			end
			c.force = f
			s.hardest += f
			o.force = (o.force or 0) + f
			local arm = x * c.at.x + y * c.at.y + z * c.at.z + a * (q.depth - deep)
			local slide = v + vector.cross(w, arm) - o.velocity
			slide -= hit.normal * vector.dot(slide, hit.normal)
			local push = hit.normal * (f * math.max(0.3, -vector.dot(a, hit.normal))) - slide * (0.35 * f / (vector.magnitude(slide) + 0.4))
			force += push
			torque += vector.cross(arm, push)
			o.impulse = (o.impulse or vector.zero) - push * dt
			if o.mass < math.huge then
				o.velocity -= push * (dt / o.mass)
			end
		end
	end
	local seen = {}
	for _, h in hits do
		local o = h.body
		if not seen[o] then
			seen[o] = true
			o.moved = (o.moved or vector.zero) + o.velocity * dt
			if o.strength and (o.force or 0) > o.strength then
				o.broken = true
			end
			o.force = 0
		end
	end
	for _, q in s.zones do
		for _, c in q.columns do
			s.worst = math.max(s.worst, c.bent)
		end
	end
	return force, torque
end

--- The other half of a crash between two cars: a point on this car, in its own axes, was pushed
--- in along `inward` by `deep` metres.
function Crush.dent(s: State, at: vector, inward: vector, deep: number)
	local best, zone = 0.3, nil :: Zone?
	for _, q in s.zones do
		local facing = -vector.dot(q.axis, inward)
		if facing > best then
			best, zone = facing, q
		end
	end
	if not zone then
		return
	end
	local across, up = vector.dot(at, zone.side), at.y
	for _, c in zone.columns do
		local middle = vector.dot(c.at, zone.side)
		local d = math.min(deep - SPREAD * (math.max(0, math.abs(across - middle) - 0.15) + 0.6 * math.max(0, math.abs(up - c.up) - 0.15)), zone.depth)
		if d > c.peak then
			c.peak = d
			c.bent = math.max(c.bent, d - BACK)
			s.worst = math.max(s.worst, c.bent)
		end
	end
end

--- Mean and deepest lasting crush of a zone, in metres.
function Crush.depth(s: State, name: string): (number, number)
	local sum, most = 0, 0
	for _, q in s.zones do
		if q.name == name then
			for _, c in q.columns do
				sum += c.bent * c.share
				most = math.max(most, c.bent)
			end
		end
	end
	return sum, most
end

--- The dents as one short text for an attribute: two hex digits per column, in centimetres.
function Crush.write(s: State): string
	local out = {}
	for _, q in s.zones do
		for _, c in q.columns do
			table.insert(out, string.format("%02x", math.clamp(math.round(c.bent * 100), 0, 255)))
		end
	end
	return table.concat(out)
end
function Crush.count(s: State): number
	local n = 0
	for _, q in s.zones do
		n += #q.columns
	end
	return n
end
--- Reads such a text. Dents never heal and never get deeper than the zone or `most`.
function Crush.read(s: State, text: string, most: number?): boolean
	if #text ~= Crush.count(s) * 2 or string.find(text, "[^0-9a-f]") then
		return false
	end
	local i = 1
	for _, q in s.zones do
		for _, c in q.columns do
			local d = (tonumber(string.sub(text, i, i + 1), 16) :: number) / 100
			c.bent = math.max(c.bent, math.min(d, q.depth, most or math.huge))
			c.peak = math.max(c.peak, c.bent)
			s.worst = math.max(s.worst, c.bent)
			i += 2
		end
	end
	return true
end

local function noise(p: vector): number
	return math.sin(p.x * 17.3 + p.y * 9.1) * math.cos(p.z * 14.7 + p.y * 21.9)
end
--- Where a point of the bodywork ends up. `q` is relative to the centre of mass, in metres.
function Crush.bend(s: State, q: vector): vector
	local move = vector.zero
	for _, k in s.zones do
		local out = vector.dot(q, k.axis) - k.face
		if out <= 0 then
			continue
		end
		local across, up = vector.dot(q, k.side), q.y
		if k.name == "left" or k.name == "right" then
			across -= s.middle.z
		end
		local sum, weight = 0, 0
		for _, c in k.columns do
			if c.bent > 0 or weight >= 0 then
				local dx, dy = (across - c.across) * 2.4, (up - c.up) * 1.6
				local near = 1 / (0.03 + dx * dx + dy * dy)
				near *= near
				sum += c.bent * near
				weight += near
			end
		end
		local dent = sum / weight
		if dent < 0.005 then
			continue
		end
		local part = math.min(out / k.depth, 1)
		local fold = math.sin(part * math.pi)
		local crease = noise(q) * math.min(dent * 0.14, 0.05)
		move -= k.axis * (dent * part)
		if k.name == "front" or k.name == "rear" then
			-- Bonnet and boot lid rise into a ridge, the wings bulge out.
			move += vector.create(math.sign(across) * dent * 0.1 * fold * math.min(1, math.abs(across)), math.max(0, up - 0.05) * dent * 1.1 * fold, 0)
		end
		move += vector.create(crease, crease, crease)
	end
	return move
end

return Crush
