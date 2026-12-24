--!strict
-- The human body: how heavy each part is, how far each joint bends, how strong the muscles are,
-- and when a person keeps their balance.
local Injury = require(script.Parent.Injury)

local Body = {}
local G = 9.81

-- Share of body weight, men, de Leva 1996. Hands and feet are in the table too.
Body.Mass = {
	Head = 0.0694,
	UpperTorso = 0.3229,
	LowerTorso = 0.1117,
	UpperArm = 0.0271,
	LowerArm = 0.0162,
	Hand = 0.0061,
	UpperLeg = 0.1416,
	LowerLeg = 0.0433,
	Foot = 0.0137,
}
-- Parts of both Roblox rigs.
Body.Parts = {
	Head = Body.Mass.Head,
	UpperTorso = Body.Mass.UpperTorso,
	LowerTorso = Body.Mass.LowerTorso,
	Torso = Body.Mass.UpperTorso + Body.Mass.LowerTorso,
	["Left Arm"] = 0.0494,
	["Right Arm"] = 0.0494,
	["Left Leg"] = 0.1986,
	["Right Leg"] = 0.1986,
} :: { [string]: number }
for _, side in { "Left", "Right" } do
	for _, name in { "UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot" } do
		Body.Parts[side .. name] = (Body.Mass :: any)[name]
	end
end

-- Degrees. `bend`: a hinge, from straight to fully bent, + is forward. Otherwise a cone around
-- `tilt` (forward, outward) with a half angle and a twist. `strong`: what trained muscles hold, Nm.
export type Joint = { bend: { number }?, tilt: { number }?, cone: number?, twist: number?, strong: number, slack: number }
Body.Joints = {
	Neck = { tilt = { 0, 0 }, cone = 50, twist = 60, strong = 25, slack = 1.5 },
	Waist = { tilt = { 12, 0 }, cone = 32, twist = 30, strong = 160, slack = 8 },
	Shoulder = { tilt = { 55, 40 }, cone = 92, twist = 70, strong = 60, slack = 1.5 },
	Elbow = { bend = { 0, 145 }, strong = 55, slack = 0.8 },
	Wrist = { tilt = { 0, 0 }, cone = 60, twist = 5, strong = 10, slack = 0.3 },
	Hip = { tilt = { 48, 8 }, cone = 64, twist = 35, strong = 180, slack = 3 },
	Knee = { bend = { -140, 0 }, strong = 170, slack = 1.5 },
	Ankle = { tilt = { -12, 0 }, cone = 32, twist = 12, strong = 90, slack = 1 },
} :: { [string]: Joint }

--- "LeftKnee", "Left Hip" and "Knee" all mean the knee.
function Body.joint(name: string): Joint?
	local plain = string.gsub(string.gsub(name, "^Left ?", ""), "^Right ?", "")
	return Body.Joints[plain]
end

--- Muscle tone after a blow, 0 limp to 1 braced. A stunned body is loose, then it protects itself.
function Body.tone(since: number, stunned: number): number
	if since < 0.12 then
		return 0.05 -- faster than any reflex
	elseif since < stunned then
		return 0.03
	end
	return math.min(0.35, 0.03 + (since - stunned) * 0.25)
end

--- Stand, stagger or fall after a push that changed the speed by `push` m/s. The body is an
--- inverted pendulum: a step has to land beyond the point it would tip over.
function Body.balance(push: number, height: number?, weak: number?): (string, number)
	local h = (height or 1.75) * 0.55
	local tip = push / math.sqrt(G / h)
	local reach = 0.36 * (height or 1.75) * (1 - 0.6 * math.clamp(weak or 0, 0, 1))
	if tip < 0.1 then
		return "stand", 0
	elseif tip < reach * 1.6 then
		return "stagger", math.ceil((tip - 0.1) / (reach * 0.55))
	end
	return "fall", 0
end

export type Harm = { damage: number, legs: number, stunned: number, down: boolean, death: number }
--- Landing on the feet at `speed` m/s.
function Body.landing(speed: number): Harm
	-- Bent knees take a drop of 1.3 m (5 m/s) without harm.
	local over = math.max(0, speed - 5)
	local death = if over > 0 then Injury.fall(speed) else 0
	local legs = math.clamp(over / 7, 0, 1)
	return { damage = Injury.damage(death, legs * 0.8), legs = legs, stunned = legs * 2.5, down = speed > 6.5, death = death }
end
--- Hit by a vehicle at `speed` m/s.
function Body.struck(speed: number): Harm
	local kmh = speed * 3.6
	local death, severe = Injury.pedestrian(kmh), Injury.pedestrianSevere(kmh)
	return {
		damage = Injury.damage(death, severe),
		legs = math.clamp((kmh - 12) / 40, 0, 1),
		stunned = math.clamp(severe * 6, 0, 6),
		down = kmh > 7,
		death = death,
	}
end
--- What happened to a person in a seat, from an Occupant.
function Body.seated(o: any): Harm
	local head, chest = Injury.head(o.hic), Injury.chest(o.chestG)
	local serious = Injury.any(head, chest)
	-- Of the seriously hurt only a part die, but almost everybody once the head takes a multiple.
	local death = Injury.any(Injury.head(o.hic * 0.45), math.max(0, Injury.chest(o.chestG * 0.7) - 0.12))
	if o.ejected then
		death = Injury.any(death, 0.35)
	end
	return { damage = if o.headG < 25 and o.chestG < 22 then 0 else Injury.damage(death, serious), legs = 0, stunned = math.min(6, o.hic / 250), down = false, death = death }
end

export type Gait = { velocity: vector, lean: vector }
function Body.gait(): Gait
	return { velocity = vector.zero, lean = vector.zero }
end
--- Walking with weight. Takes the speed the player asks for and gives the one legs can deliver,
--- plus how far the body leans into it, in radians. `grip` 1 is dry ground, 0.12 ice.
function Body.walk(g: Gait, want: vector, dt: number, grip: number?, hurt: number?): (vector, vector)
	local limp = 1 - 0.65 * math.clamp(hurt or 0, 0, 1)
	want *= limp
	local gap = want - g.velocity
	local need = vector.magnitude(gap)
	local slowing = vector.dot(want, g.velocity) < vector.dot(g.velocity, g.velocity) * 0.98
	-- About 6 m/s² to push off, 8 to stop or turn, never more than the shoe's grip.
	local most = math.min(if slowing then 8 else 6, 0.85 * G * (grip or 1)) * limp
	local change = vector.zero
	if need > 1e-4 then
		change = gap * (math.min(need, most * dt) / need)
	end
	g.velocity += change
	local lean = change / math.max(dt, 1e-4) / G * 0.55
	local size = vector.magnitude(lean)
	if size > 0.35 then
		lean *= 0.35 / size
	end
	g.lean += (lean - g.lean) * math.min(1, dt * 9)
	return g.velocity, g.lean
end

return Body
