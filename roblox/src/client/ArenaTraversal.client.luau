--!strict

local Players = game:GetService("Players")
local ContextActionService = game:GetService("ContextActionService")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ClientState = require(script.Parent:WaitForChild("ClientState"))

local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Traverse") :: RemoteEvent
local controls = require(player.PlayerScripts:WaitForChild("PlayerModule")):GetControls()
local held: { [string]: boolean } = {}
local lastHum: Humanoid? = nil
local lastDrive: string? = nil
local jumpUsed = false

local function action(name: string, state: Enum.UserInputState)
	local down = state == Enum.UserInputState.Begin
	if not down and state ~= Enum.UserInputState.End and state ~= Enum.UserInputState.Cancel then
		return Enum.ContextActionResult.Pass
	end
	if down and ClientState.menuOpen then return Enum.ContextActionResult.Pass end
	held[name] = down
	if name == "Grapple" then
		local camera = workspace.CurrentCamera
		if down and camera then remote:FireServer(name, camera.CFrame.LookVector) end
		return Enum.ContextActionResult.Sink
	end
	remote:FireServer(name, down)
	return Enum.ContextActionResult.Pass
end

ContextActionService:BindAction("Ascend", action, false, Enum.KeyCode.Space, Enum.KeyCode.ButtonA)
ContextActionService:BindAction("Descend", action, false, Enum.KeyCode.C, Enum.KeyCode.ButtonB)
ContextActionService:BindAction("Gallop", action, false, Enum.KeyCode.LeftShift, Enum.KeyCode.ButtonL3)

local function refreshButtons()
	ContextActionService:UnbindAction("Grapple")
	ContextActionService:UnbindAction("GallopTouch")
	ContextActionService:UnbindAction("DescendTouch")
	local id = workspace:GetAttribute("ArenaId")
	if id == "canopy" then
		ContextActionService:BindAction("Grapple", action, true, Enum.KeyCode.G, Enum.KeyCode.ButtonL2, Enum.UserInputType.MouseButton2)
		ContextActionService:SetTitle("Grapple", "Grapple")
	elseif id == "oldwest" then
		ContextActionService:BindAction("GallopTouch", function(_, input)
			return action("Gallop", input)
		end, true)
		ContextActionService:SetTitle("GallopTouch", "Gallop")
	end
	if id == "reef" or id == "tidebreaker" or id == "atrium" or id == "fortress" or id == "canopy" or id == "mycelium" then
		ContextActionService:BindAction("DescendTouch", function(_, input)
			return action("Descend", input)
		end, true)
		ContextActionService:SetTitle("DescendTouch", "Dive")
	end
end
workspace:GetAttributeChangedSignal("ArenaId"):Connect(refreshButtons)
refreshButtons()

local status = Instance.new("ScreenGui")
status.Name = "TraversalStatus"
status.ResetOnSpawn = false
status.Parent = player:WaitForChild("PlayerGui")
local readout = Instance.new("TextLabel")
readout.AnchorPoint = Vector2.new(0.5, 0)
readout.Size = UDim2.fromOffset(220, 28)
readout.Position = UDim2.new(0.5, 0, 0.64, 0)
readout.BackgroundColor3 = Color3.fromRGB(19, 29, 54)
readout.BackgroundTransparency = 0.28
readout.TextColor3 = Color3.fromRGB(211, 240, 255)
readout.Font = Enum.Font.GothamBold
readout.TextSize = 15
readout.Visible = false
readout.Parent = status

ContextActionService:BindAction("SwimUpTouch", function(_, input)
	return action("Ascend", input)
end, UserInputService.TouchEnabled)
if UserInputService.TouchEnabled then
	ContextActionService:SetTitle("SwimUpTouch", "Rise")
	ContextActionService:SetPosition("SwimUpTouch", UDim2.new(1, -154, 1, -112))
end

local effect = Instance.new("ColorCorrectionEffect")
effect.Name = "TraversalColor"
effect.Parent = Lighting

RunService.RenderStepped:Connect(function()
	local char = player.Character
	local breath = char and char:GetAttribute("ArenaBreath")
	local fuel = char and char:GetAttribute("JetpackFuel")
	local tint = char and char:GetAttribute("ArenaHallucination") or 0
	readout.Visible = typeof(breath) == "number" or typeof(fuel) == "number"
	if readout.Visible then
		readout.Text = if typeof(breath) == "number" then ("AIR  %ds"):format(math.ceil(breath))
			else ("JETPACK  %d%%"):format(math.floor(fuel / 8 * 100))
	end
	local button = ContextActionService:GetButton("SwimUpTouch")
	if button then
		button.Visible = fuel ~= nil or char ~= nil and char:GetAttribute("ArenaDrive") == "swim"
		ContextActionService:SetTitle("SwimUpTouch", if fuel ~= nil then "Thrust" else "Rise")
	end
	effect.Enabled = breath ~= nil or tint > 0
	effect.TintColor = if tint > 0 then Color3.fromRGB(211, 128, 255):Lerp(Color3.new(1,1,1), 1 - tint)
		else Color3.fromRGB(133, 223, 235)
	effect.Saturation = if tint > 0 then tint * 0.9 else -0.12
end)

RunService.PreSimulation:Connect(function()
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local drive = char and char:GetAttribute("ArenaDrive")
	local camera = workspace.CurrentCamera
	if not hum or not root or not camera then return end
	if lastHum ~= hum or drive ~= lastDrive then
		if lastHum and lastDrive then
			lastHum.AutoRotate = true
			lastHum:ChangeState(Enum.HumanoidStateType.Freefall)
		end
		lastHum, lastDrive = hum, drive
	end
	if not drive then return end
	hum:ChangeState(Enum.HumanoidStateType.Physics)
	hum.AutoRotate = false
	local up = char:GetAttribute("ArenaUp") or Vector3.yAxis
	local aim = camera.CFrame.LookVector
	local forward = aim - up * aim:Dot(up)
	if forward.Magnitude < 0.03 then
		forward = camera.CFrame.UpVector - up * camera.CFrame.UpVector:Dot(up)
	end
	forward = forward.Unit
	local right = forward:Cross(up).Unit
	local input = if ClientState.menuOpen then Vector3.zero else controls:GetMoveVector()
	local movement = (right * input.X - forward * input.Z) * hum.WalkSpeed
	local vel = root.AssemblyLinearVelocity
	local rising = held.Ascend or hum.Jump
	local vertical = if rising then 1 elseif held.Descend then -1 else 0

	if drive == "wall" then
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { char }
		params.RespectCanCollide = true
		local floor = workspace:Raycast(root.Position, -up * (hum.HipHeight + 1.5), params)
		local speed = vel:Dot(up)
		if floor and rising and not jumpUsed then
			speed = hum.JumpPower
			jumpUsed = true
		end
		if not rising then jumpUsed = false end
		root.AssemblyLinearVelocity = movement + up * speed
	elseif drive == "swim" then
		local motion = (right * input.X - aim * input.Z) * hum.WalkSpeed
		root.AssemblyLinearVelocity = motion + up * vertical * 13.5
	else
		root.AssemblyLinearVelocity = movement * 0.2 + up * 17 * (if vertical == 0 then 1 else vertical)
	end
	root.CFrame = CFrame.lookAt(root.Position, root.Position + forward, up)
end)
