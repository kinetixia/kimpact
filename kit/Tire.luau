--!strict
--!native
-- Tyre forces: Pacejka's magic formula with combined slip, load sensitivity and a relaxation
-- length. The slip is a state in metres, so a parked car holds on a slope instead of creeping.
local Tire = {}

-- Grip as a share of dry asphalt, from the peak and sliding values in Wong, Theory of Ground
-- Vehicles. `rolling` is the rolling resistance, `soft` how much later the peak comes on loose
-- ground, `rough` the height of the bumps in metres.
export type Surface = { grip: number, slide: number, rolling: number, soft: number, rough: number, wet: number }
local function surface(grip: number, slide: number, rolling: number, soft: number, rough: number, wet: number): Surface
	return { grip = grip, slide = slide, rolling = rolling, soft = soft, rough = rough, wet = wet }
end
local asphalt = surface(1, 0.82, 0.013, 1, 0, 0.72)
local slab = surface(0.97, 0.82, 0.013, 1, 0.001, 0.75)
local cobble = surface(0.8, 0.85, 0.017, 1.1, 0.008, 0.6)
local gravel = surface(0.7, 0.92, 0.03, 2, 0.01, 0.9)
local earth = surface(0.75, 0.93, 0.05, 1.8, 0.012, 0.65)
local grass = surface(0.55, 0.9, 0.07, 2, 0.012, 0.55)
local sand = surface(0.5, 0.97, 0.2, 3, 0.012, 1.1)
local snow = surface(0.24, 0.8, 0.025, 1.8, 0.004, 0.8)
local ice = surface(0.12, 0.7, 0.014, 1, 0, 0.6)
local smooth = surface(0.75, 0.8, 0.013, 1, 0, 0.5)
Tire.Surfaces = {
	Asphalt = asphalt,
	Concrete = slab,
	Pavement = slab,
	Limestone = slab,
	Slate = slab,
	Granite = slab,
	Sandstone = slab,
	Basalt = slab,
	Rock = cobble,
	Cobblestone = cobble,
	Brick = cobble,
	Pebble = gravel,
	Ground = earth,
	Mud = surface(0.4, 0.95, 0.15, 2.5, 0.015, 0.8),
	Grass = grass,
	LeafyGrass = grass,
	Sand = sand,
	Salt = sand,
	Snow = snow,
	Ice = ice,
	Glacier = ice,
	Metal = smooth,
	DiamondPlate = smooth,
	CorrodedMetal = smooth,
	Wood = smooth,
	WoodPlanks = smooth,
	Glass = surface(0.6, 0.8, 0.013, 1, 0, 0.3),
} :: { [string]: Surface }

--- Unknown materials, plastic above all, behave like asphalt so that plain test maps work.
function Tire.surface(name: string?): Surface
	return if name and Tire.Surfaces[name] then Tire.Surfaces[name] else asphalt
end

export type Curve = { b: number, c: number, e: number }
-- A curve that peaks at slip 1 with value 1, starts with slope `rise` and ends at `slide`.
local function curve(rise: number, slide: number): Curve
	local c = 2 - 2 / math.pi * math.asin(math.clamp(slide, 0.05, 0.999))
	local b = rise / c
	local y = math.tan(math.pi / (2 * c))
	return { b = b, c = c, e = (b - y) / (b - math.atan(b)) }
end
local curves: { [number]: Curve } = {}
local function curveOf(slide: number): Curve
	local known = curves[slide]
	if not known then
		known = curve(2.3, slide)
		curves[slide] = known
	end
	return known
end
local function shape(k: Curve, s: number): number
	local x = k.b * s
	return math.sin(k.c * math.atan(x - k.e * (x - math.atan(x))))
end
Tire.shape = function(slide: number, s: number): number
	return shape(curveOf(slide), s)
end

export type Spec = {
	radius: number,
	grip: number,
	slipX: number,
	slipY: number,
	sense: number,
	side: number,
	load: number,
	stiffness: number,
	mass: number,
	inertia: number,
}
export type State = { ux: number, uy: number, slip: number, fx: number, fy: number, peakX: number }

function Tire.new(): State
	return { ux = 0, uy = 0, slip = 0, fx = 0, fy = 0, peakX = 0 }
end

--- Water makes a tyre float above Horne's speed, 6.36 √p km/h, when it is deep enough.
function Tire.wetness(s: Surface, water: number, speed: number, pressure: number): number
	if water <= 0 then
		return 1
	end
	local wet = 1 + (s.wet - 1) * math.min(water / 0.5, 1)
	local float = 6.36 * math.sqrt(pressure) / 3.6
	local depth = math.clamp((water - 2) / 3, 0, 1)
	return wet * (1 - depth * 0.85 * math.clamp((speed - float * 0.75) / (float * 0.4), 0, 1))
end

local RELAX_X, RELAX_Y = 0.15, 0.35
--- vx: speed of the hub along the wheel. vy: sideways to its right. spin: tread speed. fz: load.
--- Leaves the forces in `t.fx` (forward) and `t.fy` (right).
function Tire.step(t: State, k: Spec, s: Surface, mu: number, vx: number, vy: number, tread: number, fz: number, camber: number, dt: number)
	if fz <= 0 then
		t.ux, t.uy, t.slip, t.fx, t.fy = 0, 0, 0, 0, 0
		return
	end
	local roll = math.abs(vx)
	local load = fz / k.load
	local px = k.slipX * s.soft
	local py = k.slipY * s.soft * (0.8 + 0.2 * math.min(load, 2.5))
	local vsx = vx - tread
	-- Both slips follow the road over a short way. Solved implicitly, so any speed is stable.
	t.ux = (t.ux - vsx * dt) / (1 + roll * dt / RELAX_X)
	t.uy = (t.uy - vy * dt) / (1 + roll * dt / RELAX_Y)
	local x, y = t.ux / RELAX_X / px, t.uy / RELAX_Y / py
	local slip = math.sqrt(x * x + y * y)
	if slip > 5 then
		t.ux *= 5 / slip
		t.uy *= 5 / slip
		x *= 5 / slip
		y *= 5 / slip
		slip = 5
	end
	-- Damping while almost standing, where the tyre is a spring.
	local slow = math.max(0, 1 - roll / 3)
	if slow > 0 then
		x -= 0.012 * slow * vsx / px
		y -= 0.012 * slow * vy / py
		slip = math.sqrt(x * x + y * y)
	end
	local most = mu * math.clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz
	t.slip = slip
	t.peakX = px
	if slip < 1e-6 then
		t.fx, t.fy = 0, 0
	else
		local f = most * shape(curveOf(s.slide), slip) / slip
		t.fx, t.fy = f * x, f * y * k.side
	end
	t.fy += camber * fz * math.min(mu, 1)
end

return Tire
