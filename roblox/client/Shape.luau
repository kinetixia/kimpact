--!strict
-- What a car looks like. The bodywork travels with the game as packed numbers and is built with
-- EditableMesh, so nothing has to be uploaded and every panel can bend. Without permission for
-- EditableMesh it falls back to your own imported meshes, or to plain parts.
local AssetService = game:GetService("AssetService")
local EncodingService = game:GetService("EncodingService")
local Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")
local Units = require(Folder.Units)
local Crush = require(Folder.Crush)
local Shape = {}
local S = Units.Stud

local C, M = Color3.fromRGB, Enum.Material
local LOOK: { [string]: any } = {
	paint = { nil, M.SmoothPlastic, 0.14 }, glass = { C(18, 24, 28), M.Glass, 0.12, 0.42 }, black = { C(12, 12, 14), M.SmoothPlastic, 0.05 }, gap = { C(5, 5, 5), M.SmoothPlastic }, trim = { C(26, 27, 29), M.Plastic },
	bowl = { C(38, 41, 44), M.Metal, 0.1 }, cover = { C(235, 240, 245), M.Glass, 0.1, 0.8 }, light = { C(245, 249, 255), M.Neon }, beam = { C(214, 222, 230), M.SmoothPlastic, 0.3 }, red = { C(92, 8, 12), M.Glass, 0.08 }, glow = { C(255, 40, 32), M.Neon },
	mesh = { C(10, 10, 11), M.DiamondPlate }, chrome = { C(205, 208, 214), M.Metal, 0.45 }, plate = { C(236, 236, 232), M.SmoothPlastic }, eu = { C(22, 58, 150), M.SmoothPlastic }, under = { C(12, 12, 13), M.Plastic }, cloth = { C(36, 37, 40), M.Fabric },
	rubber = { C(20, 20, 21), M.Rubber }, groove = { C(6, 6, 6), M.SmoothPlastic }, alloy = { C(176, 180, 186), M.Metal, 0.25 }, disc = { C(120, 123, 126), M.Metal, 0.1 },
}
export type Piece = { part: BasePart, at: CFrame, mesh: any?, raw: any? }
export type View = { model: Model, body: { Piece }, wheels: { { Piece } }, worst: number, spec: any, busy: boolean }

local function dress(part: BasePart, material: string, paint: Color3)
	local l = LOOK[material] or LOOK.trim
	part.Color, part.Material = l[1] or paint, l[2]
	part.Reflectance, part.Transparency = l[3] or 0, l[4] or 0
	part.CastShadow = material ~= "glass" and material ~= "cover"
end
local function still(part: BasePart, parent: Instance)
	part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery, part.Massless = true, false, false, false, true
	part.Parent = parent
end

local unpacked: { [string]: any } = {}
-- Layout: see src/pack.mjs.
local function unpack(name: string): any?
	if unpacked[name] ~= nil then
		return unpacked[name]
	end
	local folder = Folder.Shapes:FindFirstChild(name)
	if not folder then
		unpacked[name] = false
		return nil
	end
	local text = {}
	for i = 1, #folder:GetChildren() do
		text[i] = (folder:WaitForChild(tostring(i)) :: StringValue).Value
	end
	local data = EncodingService:Base64Decode(buffer.fromstring(table.concat(text)))
	local at, out = 0, {}
	local function u16(): number
		at += 2
		return buffer.readu16(data, at - 2)
	end
	local function f32(): number
		at += 4
		return buffer.readf32(data, at - 4)
	end
	for _ = 1, u16() do
		local wheel = u16() == 1
		local n = u16()
		local material = buffer.readstring(data, at, n)
		at += n
		local low, size = vector.create(f32(), f32(), f32()), vector.create(f32(), f32(), f32())
		local count, triangles = u16(), u16()
		local points, faces = table.create(count), table.create(triangles * 3)
		for i = 1, count do
			points[i] = low + size * vector.create(u16() / 65535, u16() / 65535, u16() / 65535)
		end
		for i = 1, triangles * 3 do
			faces[i] = u16() + 1
		end
		table.insert(out, { wheel = wheel, material = material, middle = low + size / 2, points = points, faces = faces })
	end
	unpacked[name] = out
	return out
end

local shared: { [any]: any } = {}
local function meshOf(raw: any): any
	local mesh = AssetService:CreateEditableMesh()
	local ids = table.create(#raw.points)
	for i, p in raw.points do
		ids[i] = mesh:AddVertex(((p - raw.middle) / S) :: any)
	end
	for i = 1, #raw.faces, 3 do
		mesh:AddTriangle(ids[raw.faces[i]], ids[raw.faces[i + 1]], ids[raw.faces[i + 2]])
	end
	return { mesh = mesh, ids = ids }
end
local function piece(raw: any, own: any?, paint: Color3, parent: Instance): Piece
	local made = own or shared[raw]
	if not made then
		made = meshOf(raw)
		shared[raw] = made
	end
	local part = AssetService:CreateMeshPartAsync(Content.fromObject(made.mesh), { CollisionFidelity = Enum.CollisionFidelity.Box })
	part.DoubleSided = raw.material == "paint" or raw.material == "under"
	dress(part, raw.material, paint)
	still(part, parent)
	return { part = part, at = CFrame.new((raw.middle / S) :: any), mesh = own, raw = raw }
end

-- Boxes and cylinders, for places where meshes may not be edited.
local function plain(spec: any, paint: Color3, view: View, parent: Instance)
	local k, up = spec.crush, spec.comHeight
	local function add(class: string, material: string, size: vector, at: vector, list: { Piece }, turn: CFrame?)
		local p = Instance.new(class) :: BasePart
		p.Size = (size / S) :: any
		if class == "Part" and turn then
			(p :: Part).Shape = Enum.PartType.Cylinder
		end
		dress(p, material, paint)
		still(p, parent)
		table.insert(list, { part = p, at = CFrame.new((at / S) :: any) * (turn or CFrame.identity) })
	end
	local waist, long, mid = k.height * 0.6, k.nose + k.tail, (k.tail - k.nose) / 2
	add("Part", "paint", vector.create(k.width, waist - 0.24, long), vector.create(0, (waist + 0.24) / 2 - up, mid), view.body)
	add("Part", "glass", vector.create(k.width * 0.86, k.height - waist, long * 0.5), vector.create(0, (k.height + waist) / 2 - up, mid + long * 0.08), view.body)
	add("Part", "paint", vector.create(k.width * 0.84, 0.05, long * 0.46), vector.create(0, k.height - up, mid + long * 0.08), view.body)
	add("Part", "light", vector.create(k.width * 0.9, 0.1, 0.04), vector.create(0, 0.66 - up, -k.nose), view.body)
	add("Part", "glow", vector.create(k.width * 0.9, 0.1, 0.04), vector.create(0, 0.8 - up, k.tail), view.body)
	local r = spec.tire.radius
	for i = 1, 4 do
		add("Part", "rubber", vector.create(spec.tire.width, r * 2, r * 2), vector.zero, view.wheels[i], CFrame.identity)
		add("Part", "alloy", vector.create(spec.tire.width * 1.04, r * 1.25, r * 1.25), vector.zero, view.wheels[i], CFrame.identity)
	end
end

--- Yields while meshes are made. The pieces are anchored; `place` moves them every frame.
function Shape.new(model: Model, name: string, spec: any, paint: Color3): View
	local view: View = { model = model, body = {}, wheels = { {}, {}, {}, {} }, worst = 0, spec = spec, busy = false }
	local own = Folder:FindFirstChild("Bodies") and Folder.Bodies:FindFirstChild(name)
	if own then
		-- Your imported model: its pivot is the middle of the car on the ground, its nose points to -z.
		local copy = own:Clone()
		copy:PivotTo(CFrame.new(0, -spec.comHeight / S, 0))
		for _, p in copy:GetDescendants() do
			if p:IsA("BasePart") then
				local wheel = tonumber(string.match(p.Name, "^Wheel(%d)$"))
				still(p, model)
				if string.lower(p.Name) == "paint" then
					p.Color = paint
				end
				if wheel and view.wheels[wheel] then
					table.insert(view.wheels[wheel], { part = p, at = p.CFrame.Rotation })
				else
					table.insert(view.body, { part = p, at = p.CFrame })
				end
			end
		end
		copy:Destroy()
		return view
	end
	local raws = unpack(name)
	local done, problem = pcall(function()
		assert(raws, "no bodywork for this car")
		for _, raw in raws :: any do
			if raw.wheel then
				for i = 1, 4 do
					table.insert(view.wheels[i], piece(raw, nil, paint, model))
				end
			else
				table.insert(view.body, piece(raw, nil, paint, model))
			end
		end
	end)
	if not done then
		warn(`crashsmith: {name} is drawn with plain parts. {problem}`)
		for _, list in { view.body, table.unpack(view.wheels) } :: any do
			for _, q in list do
				q.part:Destroy()
			end
			table.clear(list)
		end
		plain(spec, paint, view, model)
	end
	return view
end

local parts: { BasePart }, frames: { CFrame } = {}, {}
function Shape.begin()
	table.clear(parts)
	table.clear(frames)
end
function Shape.place(view: View, root: CFrame, wheels: { any })
	for _, q in view.body do
		table.insert(parts, q.part)
		table.insert(frames, root * q.at)
	end
	for i, w in wheels do
		local at = root * CFrame.new(w.mount.x / S, (w.mount.y - w.reach) / S, w.mount.z / S) * CFrame.Angles(0, (if w.left < 0 then math.pi else 0) - w.angle, 0) * CFrame.Angles((if w.left < 0 then 1 else -1) * w.turn, 0, 0)
		for _, q in view.wheels[i] do
			table.insert(parts, q.part)
			table.insert(frames, at * q.at)
		end
	end
end
function Shape.finish()
	workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
end

--- Bends the panels after a crash, a few thousand points per frame.
function Shape.dent(view: View, crush: any, paint: Color3)
	local sum = 0
	for _, q in crush.zones do
		for _, c in q.columns do
			sum += c.bent
		end
	end
	if view.busy or math.abs(sum - view.worst) < 0.01 then
		return
	end
	view.worst, view.busy = sum, true
	task.spawn(function()
		local budget = 0
		for i, q in view.body do
			local raw = q.raw
			if not raw then
				continue
			end
			-- A bent car needs panels of its own.
			if not q.mesh then
				local made, fresh = pcall(meshOf, raw)
				if not made then
					break
				end
				local new = piece(raw, fresh, paint, view.model)
				new.part.CFrame = q.part.CFrame
				q.part:Destroy()
				view.body[i] = new
				q = new
			end
			for n, p in raw.points do
				q.mesh.mesh:SetPosition(q.mesh.ids[n], ((p + Crush.bend(crush, p) - raw.middle) / S) :: any)
				budget += 1
				if budget % 2500 == 0 then
					task.wait()
				end
			end
		end
		view.busy = false
	end)
end
function Shape.destroy(view: View)
	for _, list in { view.body, table.unpack(view.wheels) } :: any do
		for _, q in list do
			q.part:Destroy()
			if q.mesh then
				q.mesh.mesh:Destroy()
			end
		end
	end
end
return Shape
