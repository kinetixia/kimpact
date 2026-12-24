--!strict
-- Everything you may want to change. Attributes on the Crashsmith folder with the same names win.
return {
	Damage = 1, -- How much of the computed injury reaches Humanoid.Health. 0 turns it off.
	Walking = true, -- People need a moment to get going and to stop.
	Ragdolls = true, -- People fall over, from cars, heights and hard pushes.
	Water = 0, -- Millimetres of water on the road, everywhere.
	StudMetres = 0.28, -- Roblox's own scale. Do not change it unless your map uses another one.
	-- Newtons a prop on the street takes before it breaks off, and its weight in kilograms.
	Props = {
		StreetLamp = { 60e3, 95 },
		TrafficLight = { 70e3, 120 },
		Sign = { 18e3, 22 },
		Bollard = { 22e3, 14 },
		Bin = { 5e3, 28 },
		Bench = { 9e3, 60 },
		Default = { 30e3, 60 },
	} :: { [string]: { number } },
}
