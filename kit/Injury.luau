--!strict
-- What a blow does to a person. The curves come from crash research and give the risk for an
-- average adult. They make a game believable. They are no tool for judging real accidents.
local Injury = {}

local function logistic(a: number, b: number, x: number): number
	return 1 / (1 + math.exp(a - b * x))
end
local function normal(z: number): number
	local t = 1 / (1 + 0.2316419 * math.abs(z))
	local tail = 0.3989423 * math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
	return if z > 0 then 1 - tail else tail
end

--- Serious head injury (AIS 3+) from HIC15. NCAP risk curve, 73 FR 40016.
function Injury.head(hic: number): number
	return if hic <= 1 then 0 else normal((math.log(hic) - 7.45231) / 0.73998)
end
--- Serious chest injury (AIS 3+) from the chest's peak acceleration in g.
function Injury.chest(g: number): number
	return math.max(0, logistic(3.1493, 0.063, g) - logistic(3.1493, 0.063, 0))
end
--- Death of a pedestrian hit by the front of a car, km/h. Fitted to Tefft 2011: 10 % at 37,
--- 25 % at 51, 50 % at 68, 75 % at 80, 90 % at 93 km/h.
function Injury.pedestrian(kmh: number): number
	return math.max(0, logistic(5.06, 0.0759, kmh) - logistic(5.06, 0.0759, 0)) / (1 - logistic(5.06, 0.0759, 0))
end
--- Severe injury (AIS 4+) of a pedestrian, same source: 10 % at 26, 50 % at 50, 90 % at 74 km/h.
function Injury.pedestrianSevere(kmh: number): number
	return math.max(0, logistic(4.55, 0.0915, kmh) - logistic(4.55, 0.0915, 0)) / (1 - logistic(4.55, 0.0915, 0))
end
--- Death from landing at a speed in m/s. Half of adults die from about 15 m (17 m/s).
function Injury.fall(speed: number): number
	return math.max(0, logistic(7.5, 0.444, speed) - logistic(7.5, 0.444, 0))
end

--- Both can happen independently.
function Injury.any(a: number, b: number): number
	return 1 - (1 - a) * (1 - b)
end
--- Health points out of 100. The game takes a life when a real one is more likely lost than not.
function Injury.damage(death: number, serious: number): number
	return math.min(100, death * 200 + serious * 25)
end

return Injury
