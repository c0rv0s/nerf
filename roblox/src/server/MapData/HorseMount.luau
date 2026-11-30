--!strict

local Horse = {}
local coat = Color3.fromRGB(166, 83, 43)
local dark = Color3.fromRGB(47, 30, 23)
local rise = 4.1

local function piece(model: Model, root: BasePart, label: string, size: Vector3, frame: CFrame, color: Color3, shape: Enum.PartType): Motor6D
	local part = Instance.new("Part")
	part.Name = label
	part.Size = size
	part.Shape = shape
	part.Color = color
	part.CFrame = root.CFrame * frame
	part.Massless = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.Parent = model
	local joint = Instance.new("Motor6D")
	joint.Part0, joint.Part1, joint.C0 = root, part, frame
	joint.Parent = part
	return joint
end

function Horse.attach(root: BasePart, humanoid: Humanoid)
	if humanoid:GetAttribute("ArenaMountHipHeight") == nil then
		humanoid:SetAttribute("ArenaMountHipHeight", humanoid.HipHeight)
		humanoid.HipHeight += rise
	end
	local model = Instance.new("Model")
	model.Name = "ArenaMount"
	local foot = -(root.Size.Y / 2 + humanoid.HipHeight)
	local body = foot + 4.1
	piece(model, root, "Body", Vector3.new(2.8, 3, 7.2),
		CFrame.new(0, body, -0.15), coat, Enum.PartType.Ball)
	piece(model, root, "Neck", Vector3.new(1.6, 3.6, 1.65),
		CFrame.new(0, body + 1.22, -2.45) * CFrame.Angles(-0.38, 0, 0), coat, Enum.PartType.Ball)
	piece(model, root, "Head", Vector3.new(1.36, 1.45, 2.55),
		CFrame.new(0, body + 2.15, -4.03) * CFrame.Angles(0.14, 0, 0), coat, Enum.PartType.Block)
	piece(model, root, "Muzzle", Vector3.new(1.24, 1.08, 1),
		CFrame.new(0, body + 2.07, -5.1), dark, Enum.PartType.Ball)
	piece(model, root, "Saddle", Vector3.new(2.7, 0.42, 2.52),
		CFrame.new(0, body + 1.21, 0.15), dark, Enum.PartType.Block)
	piece(model, root, "Tail", Vector3.new(0.48, 2.85, 0.58),
		CFrame.new(0, body - 0.35, 3.14) * CFrame.Angles(-0.57, 0, 0), dark, Enum.PartType.Ball)
	local legs = {}
	for _, side in ipairs({-1, 1}) do
		piece(model, root, "Ear", Vector3.new(0.36, 0.99, 0.42),
			CFrame.new(side * 0.42, body + 3.26, -3.86), coat, Enum.PartType.Ball)
		piece(model, root, "Eye", Vector3.new(0.18, 0.25, 0.3),
			CFrame.new(side * 0.67, body + 2.36, -4.0), dark, Enum.PartType.Ball)
		for _, endSign in ipairs({-1, 1}) do
			local cf = CFrame.new(side * 1.05, foot + 2.06, endSign * 1.7)
			local motor = piece(model, root, "Leg", Vector3.new(4.15, 0.66, 0.66),
				cf * CFrame.Angles(0, 0, math.pi / 2), coat, Enum.PartType.Cylinder)
			table.insert(legs, { motor = motor, rest = cf, phase = if side == endSign then 0 else math.pi })
		end
	end
	model.Parent = root.Parent
	return legs
end

function Horse.animate(legs: { any }, time: number, pace: number)
	for _, leg in ipairs(legs) do
		local stride = math.sin(time * 12 + leg.phase) * math.clamp(pace / 60, 0, 0.75)
		leg.motor.C0 = leg.rest * CFrame.Angles(stride, 0, math.pi / 2)
	end
end

function Horse.remove(char: Model)
	local mount = char:FindFirstChild("ArenaMount")
	if mount then mount:Destroy() end
	local hum = char:FindFirstChildOfClass("Humanoid")
	local base = hum and hum:GetAttribute("ArenaMountHipHeight")
	if hum and typeof(base) == "number" then
		hum.HipHeight = base
		hum:SetAttribute("ArenaMountHipHeight", nil)
	end
end

return Horse
