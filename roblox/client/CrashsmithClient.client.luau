--!strict
-- One loop for everything crashsmith does on a player's computer.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local CollectionService = game:GetService("CollectionService")
local Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")
local Units = require(Folder:WaitForChild("Units"))
local Spec = require(Folder:WaitForChild("Spec"))
local Car = require(Folder:WaitForChild("Car"))
local Crush = require(Folder:WaitForChild("Crush"))
local Body = require(Folder:WaitForChild("Body"))
local Rig = require(Folder:WaitForChild("Rig"))
local Tire = require(Folder:WaitForChild("Tire"))
local Drive = require(script.Parent:WaitForChild("Drive"))
local Shape = require(script.Parent:WaitForChild("Shape"))
local Dents = Folder:WaitForChild("Dents") :: RemoteEvent
local Topple = Folder:WaitForChild("Topple") :: RemoteEvent
local me = Players.LocalPlayer
local S = Units.Stud

local units: { [Model]: any } = {}
local mine: { any } = {}

local function add(model: Instance)
	if not model:IsA("Model") or units[model] or not model:IsDescendantOf(workspace) then
		return
	end
	local name = model:GetAttribute("Car") :: string
	local card = Rig.card(name)
	local root = model:WaitForChild("Root", 20) :: BasePart?
	if not card or not root or units[model] then
		return
	end
	local spec = Spec.derive(card)
	local state = Car.new(spec)
	local paint = model:GetAttribute("Color") :: Color3
	local u: any = { model = model, root = root, push = root:WaitForChild("Push"), twist = root:WaitForChild("Twist"), seat = model:WaitForChild("Seat"), spec = spec, state = state, input = { throttle = 0, brake = 0, steer = 0, handbrake = 1 }, body = Units.body(root), params = Drive.params(model), sent = "", wait = 0, paint = paint }
	units[model] = u
	local function read()
		local text = model:GetAttribute("Dents")
		if type(text) == "string" and text ~= "" then
			Crush.read(state.crush, text)
		end
	end
	read()
	model:GetAttributeChangedSignal("Dents"):Connect(read)
	u.view = Shape.new(model, name, spec, paint)
end
CollectionService:GetInstanceAddedSignal("CrashsmithCar"):Connect(add)
CollectionService:GetInstanceRemovedSignal("CrashsmithCar"):Connect(function(model)
	local u = units[model :: Model]
	units[model :: Model] = nil
	if u and u.view then
		Shape.destroy(u.view)
	end
end)
for _, model in CollectionService:GetTagged("CrashsmithCar") do
	task.spawn(add, model)
end

local function controls(u: any, dt: number)
	local seat, i = u.seat :: VehicleSeat, u.input
	local character = me.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not humanoid or seat.Occupant ~= humanoid then
		i.throttle, i.brake, i.steer, i.handbrake = 0, 0, 0, 1
		return
	end
	local go, side = seat.ThrottleFloat, seat.SteerFloat
	-- Fingers are switches, feet are not.
	i.steer += math.clamp(side - i.steer, -dt * 4.5, dt * 4.5)
	i.throttle += math.clamp(math.max(go, 0) - i.throttle, -dt * 9, dt * 5)
	i.brake += math.clamp(math.max(-go, 0) - i.brake, -dt * 12, dt * 7)
	i.handbrake = if UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) or UserInputService:IsGamepadButtonDown(Enum.UserInputType.Gamepad1, Enum.KeyCode.ButtonX) then 1 else 0
end

RunService.PreSimulation:Connect(function(dt)
	table.clear(mine)
	for model, u in units do
		if model:GetAttribute("Keeper") == me.UserId then
			if not u.kept then
				-- Just taken over: the wheels have to turn as fast as the car already goes.
				u.kept = true
				Car.setSpeed(u.state, math.max(0, -vector.dot(u.root.AssemblyLinearVelocity * S :: any, u.root.CFrame.ZVector :: any)))
			end
			controls(u, dt)
			table.insert(mine, u)
		else
			u.kept = false
		end
	end
	if #mine > 0 then
		Drive.step(mine, units, math.min(dt, 1 / 15), Dents, Topple)
	end
end)

-- Cars that others drive: wheels follow from how the car moves, no message needed.
local function guess(u: any, dt: number)
	local b = Units.body(u.root)
	local forward = -vector.dot(b.v, b.z)
	local yaw = -vector.dot(b.w, b.y)
	local steer = if math.abs(forward) > 1 then math.clamp(math.atan(u.spec.wheelbase * yaw / forward), -0.6, 0.6) else 0
	local close = vector.magnitude((workspace.CurrentCamera.CFrame.Position - u.root.Position) :: any) * S < 45
	for _, w in u.state.wheels do
		w.turn = (w.turn + forward / u.spec.tire.radius * dt) % (2 * math.pi)
		w.angle = if w.front then steer else 0
		local rest = w.mount.y + u.spec.comHeight - u.spec.tire.radius
		local want = rest
		if close then
			local top = b.p + b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z
			local hit = workspace:Raycast((top / S) :: any, (b.y * -(rest + 0.12 + u.spec.tire.radius) / S) :: any, u.params)
			want = if hit then math.max(hit.Distance * S - u.spec.tire.radius, rest - 0.12) else rest + 0.1
		end
		w.reach += (want - w.reach) * math.min(1, dt * 18)
	end
end

RunService.PreRender:Connect(function(dt)
	Shape.begin()
	for _, u in units do
		if u.view then
			if not u.kept then
				guess(u, dt)
			end
			Shape.dent(u.view, u.state.crush, u.paint)
			Shape.place(u.view, u.root.CFrame, u.state.wheels)
		end
	end
	Shape.finish()
end)

-- Walking with weight: the stick says where to, the legs need a moment. The wish comes straight
-- from Roblox's own control script; a game with different controls keeps its normal walking.
local pad: any = nil
task.spawn(function()
	local module = me:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule", 10)
	if module then
		local fine, found = pcall(function()
			return (require(module) :: any):GetControls()
		end)
		pad = if fine then found else nil
	end
end)
local gait = Body.gait()
RunService:BindToRenderStep("CrashsmithWalk", Enum.RenderPriority.Character.Value + 1, function(dt)
	local character = me.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not character or not humanoid or not pad or not Units.option("Walking") or humanoid.SeatPart or character:GetAttribute("CrashsmithDown") or humanoid.WalkSpeed <= 0 then
		gait = Body.gait()
		return
	end
	local top = humanoid.WalkSpeed * S
	local _, yaw = workspace.CurrentCamera.CFrame:ToEulerAnglesYXZ()
	local want = CFrame.Angles(0, yaw, 0):VectorToWorldSpace(pad:GetMoveVector())
	if want.Magnitude > 1 then
		want = want.Unit
	end
	local grip = math.min(1, Tire.surface(humanoid.FloorMaterial.Name).grip)
	-- Roblox characters run at 4.5 m/s from the first step, so the legs here are stronger than real ones.
	local v = Body.walk(gait, (want * top) :: any, dt * 2.2, grip, character:GetAttribute("CrashsmithLegs") :: number?)
	humanoid:Move((v / top) :: any, false)
end)

-- The server lets a body fall, but only its own computer can change the state of its humanoid.
local function follow(character: Model)
	local humanoid = character:WaitForChild("Humanoid") :: Humanoid
	character:GetAttributeChangedSignal("CrashsmithDown"):Connect(function()
		if humanoid.Health > 0 then
			humanoid:ChangeState(if character:GetAttribute("CrashsmithDown") then Enum.HumanoidStateType.Physics else Enum.HumanoidStateType.GettingUp)
		end
	end)
end
me.CharacterAdded:Connect(follow)
if me.Character then
	task.spawn(follow, me.Character)
end
