--!strict
-- PickupService — Spinning/Bobbing Pickups, Respawn Timers & Temporary Death Drops
-- Supports weapons, ammo, health kits, shield orbs, speed boosts, double-jump,
-- Gold/Silver Damage Medals, Hidden ★ Stars, and PointBlast Rank-Scaled Point Orbs!

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Constants = require(ReplicatedStorage.Shared.Constants)
local Weapons = require(ReplicatedStorage.Shared.Weapons)
local BlasterModel = require(ReplicatedStorage.Shared.BlasterModel)
local MapPrimitives = require(script.Parent.MapData.MapPrimitives)

export type ActivePickup = {
	id: string,
	kind: string, -- "weapon"|"ammo"|"health"|"shield"|"speed"|"djump"|"gold"|"silver"|"star"|"points"|"drop"
	pos: Vector3,
	weapon: string?,
	amount: number?,
	timeLeft: number?,
	hidden: boolean?,
	temporary: boolean,
	noRespawn: boolean?,
	carrier: Model?,
	carrierOffset: Vector3?,
	expiresAt: number?,
	respawnAt: number?,
	active: boolean,
	phase: number,
	model: Model?,
}

local PickupService = {}

local pickupsFolder: Folder? = nil
local activePickups: { ActivePickup } = {}
local nextId = 0

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function makePart(
	parent: Instance,
	size: Vector3,
	cf: CFrame,
	color: Color3,
	mat: Enum.Material,
	shape: Enum.PartType?,
	transparency: number?
): Part
	local p = Instance.new("Part")
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = mat
	if shape then
		p.Shape = shape
	end
	p.Transparency = transparency or 0
	p.Anchored = true
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function addLabel(parent: BasePart, text: string, color: Color3, sizeStuds: number, yOffset: number)
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(110, 44)
	bb.StudsOffset = Vector3.new(0, yOffset, 0)
	bb.AlwaysOnTop = false
	bb.MaxDistance = 140
	bb.Parent = parent

	local lbl = Instance.new("TextLabel")
	lbl.Size = UDim2.fromScale(1, 1)
	lbl.BackgroundTransparency = 1
	lbl.Font = Enum.Font.GothamBlack
	lbl.TextScaled = true
	lbl.TextColor3 = color
	lbl.TextStrokeTransparency = 0.15
	lbl.TextStrokeColor3 = Color3.fromRGB(10, 12, 24)
	lbl.Text = text
	lbl.Parent = bb
	local _ = sizeStuds
end

local function buildPickupVisual(pk: ActivePickup): Model
	local m = Instance.new("Model")
	m.Name = "Pickup_" .. pk.kind .. "_" .. pk.id

	local root = makePart(m, Vector3.new(0.4, 0.4, 0.4), CFrame.new(), Color3.new(1, 1, 1), Enum.Material.SmoothPlastic, nil, 1)
	root.Name = "Root"
	m.PrimaryPart = root

	if pk.kind == "weapon" or pk.kind == "drop" or pk.kind == "dual-blaster" then
		local wid = if pk.kind == "dual-blaster" then "blaster" else pk.weapon or "scatter"
		local def = Weapons.get(wid)
		local gun = BlasterModel.build(wid, nil)
		for _, child in ipairs(gun:GetChildren()) do
			if child:IsA("BasePart") then
				child.Size = child.Size * 1.65
				child.CFrame = CFrame.new(child.Position * 1.65) * (child.CFrame - child.CFrame.Position)
				child.Parent = m
			end
		end
		gun:Destroy()
		local ring = makePart(m, Vector3.new(0.18, 3.6, 3.6), CFrame.new(0, -1.2, 0) * CFrame.Angles(0, 0, math.rad(90)), rgb(def.color), Enum.Material.Neon, Enum.PartType.Cylinder, 0.35)
		local light = Instance.new("PointLight")
		light.Color = rgb(def.color)
		light.Brightness = 1.4
		light.Range = 18
		light.Parent = ring
		addLabel(root, if pk.kind == "dual-blaster" then "SECOND SECRET SHOT" else def.name, rgb(def.color), 3, 2.6)
	elseif pk.kind == "ammo" then
		local def = Weapons.get(pk.weapon or "scatter")
		local col = rgb(def.color)
		makePart(m, Vector3.new(2.2, 1.5, 1.4), CFrame.new(), Color3.fromRGB(36, 44, 62), Enum.Material.Metal)
		makePart(m, Vector3.new(2.35, 0.45, 1.5), CFrame.new(0, 0.15, 0), col, Enum.Material.Neon)
		addLabel(root, "AMMO", col, 2.2, 2.0)
	elseif pk.kind == "health" then
		makePart(m, Vector3.new(2.2, 2.2, 2.2), CFrame.new(), Color3.fromRGB(245, 248, 255), Enum.Material.SmoothPlastic)
		makePart(m, Vector3.new(1.7, 0.55, 2.38), CFrame.new(), Color3.fromRGB(235, 42, 54), Enum.Material.Neon)
		makePart(m, Vector3.new(0.55, 1.7, 2.38), CFrame.new(), Color3.fromRGB(235, 42, 54), Enum.Material.Neon)
		addLabel(root, "+30 HP", Color3.fromRGB(255, 100, 110), 2.2, 2.3)
	elseif pk.kind == "shield" then
		makePart(m, Vector3.new(3.2, 3.2, 3.2), CFrame.new(), Color3.fromRGB(92, 212, 255), Enum.Material.ForceField, Enum.PartType.Ball, 0.25)
		makePart(m, Vector3.new(1.3, 1.3, 1.3), CFrame.new(), Color3.fromRGB(140, 232, 255), Enum.Material.Neon, Enum.PartType.Ball)
		addLabel(root, "SHIELD", Color3.fromRGB(112, 224, 255), 2.4, 2.6)
	elseif pk.kind == "speed" then
		makePart(m, Vector3.new(0.6, 2.2, 2.2), CFrame.new(-0.6, 0, 0), Color3.fromRGB(100, 255, 120), Enum.Material.Neon)
		makePart(m, Vector3.new(0.6, 2.2, 2.2), CFrame.new(0.6, 0, 0), Color3.fromRGB(100, 255, 120), Enum.Material.Neon)
		addLabel(root, "SPEED", Color3.fromRGB(118, 255, 128), 2.4, 2.4)
	elseif pk.kind == "djump" then
		makePart(m, Vector3.new(2.0, 0.65, 2.0), CFrame.new(0, -0.55, 0) * CFrame.Angles(0, math.rad(45), 0), Color3.fromRGB(56, 226, 255), Enum.Material.Neon)
		makePart(m, Vector3.new(1.6, 0.65, 1.6), CFrame.new(0, 0.6, 0) * CFrame.Angles(0, math.rad(45), 0), Color3.fromRGB(148, 246, 255), Enum.Material.Neon)
		addLabel(root, "2x JUMP", Color3.fromRGB(80, 232, 255), 2.4, 2.5)
	elseif pk.kind == "jetpack" or pk.kind == "grapple" then
		local jetpack = pk.kind == "jetpack"
		local shade = if jetpack then Color3.fromRGB(255, 179, 67) else Color3.fromRGB(172, 249, 106)
		local body = Color3.fromRGB(37, 52, 62)
		for _, side in ipairs({ -1, 1 }) do
			makePart(m, Vector3.new(0.85, 2.4, 0.85), CFrame.new(side * 0.78, 0.1, 0),
				body, Enum.Material.Metal)
			makePart(m, Vector3.new(0.86, 0.4, 0.86), CFrame.new(side * 0.78, -1.12, 0),
				shade, Enum.Material.Neon)
		end
		makePart(m, Vector3.new(1.3, 1.7, 0.66), CFrame.new(), shade, Enum.Material.SmoothPlastic)
		addLabel(root, if jetpack then "JETPACK" else "GRAPPLE", shade, 2.6, 2.5)
	elseif pk.kind == "gold" or pk.kind == "silver" then
		local isGold = pk.kind == "gold"
		local col = if isGold then Color3.fromRGB(255, 210, 56) else Color3.fromRGB(215, 232, 255)
		local rim = makePart(m, Vector3.new(0.55, 3.8, 3.8), CFrame.Angles(0, math.rad(90), 0), col, Enum.Material.Metal, Enum.PartType.Cylinder)
		makePart(m, Vector3.new(0.7, 2.5, 2.5), CFrame.Angles(0, math.rad(90), 0), col, Enum.Material.Neon, Enum.PartType.Cylinder)
		local light = Instance.new("PointLight")
		light.Color = col
		light.Brightness = 2.6
		light.Range = 28
		light.Parent = rim
		addLabel(root, if isGold then "★ GOLD 3x ★" else "★ SILVER 2x ★", col, 3.2, 3.0)
	elseif pk.kind == "star" then
		local col = Color3.fromRGB(255, 224, 62)
		local s1 = makePart(m, Vector3.new(2.6, 2.6, 0.7), CFrame.Angles(0, 0, math.rad(45)), col, Enum.Material.Neon)
		makePart(m, Vector3.new(2.6, 2.6, 0.7), CFrame.new(), col, Enum.Material.Neon)
		local light = Instance.new("PointLight")
		light.Color = col
		light.Brightness = 2.2
		light.Range = 24
		light.Parent = s1
		addLabel(root, "★ +500 ★", col, 2.6, 2.6)
	elseif pk.kind == "points" then
		local amt = pk.amount or 250
		local colArr = Constants.POINT_COLORS[amt] or { 255, 255, 255 }
		local col = rgb(colArr)
		local orb = makePart(m, Vector3.new(3.2, 3.2, 3.2), CFrame.new(), col, Enum.Material.Neon, Enum.PartType.Ball, 0.15)
		local light = Instance.new("PointLight")
		light.Color = col
		light.Brightness = 2.5
		light.Range = 26
		light.Parent = orb

		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(120, 68)
		bb.StudsOffset = Vector3.new(0, 0.5, 0)
		bb.AlwaysOnTop = true
		bb.MaxDistance = 220
		bb.Parent = orb

		local lbl = Instance.new("TextLabel")
		lbl.Size = UDim2.fromScale(1, 1)
		lbl.BackgroundTransparency = 1
		lbl.Font = Enum.Font.GothamBlack
		lbl.TextScaled = true
		lbl.TextColor3 = col
		lbl.TextStrokeTransparency = 0.05
		lbl.TextStrokeColor3 = Color3.fromRGB(8, 10, 22)
		lbl.Text = "+" .. tostring(amt)
		lbl.Parent = bb
	end

	-- Store local offsets relative to root so spin/bob updates are O(parts) without PivotTo allocations
	for _, child in ipairs(m:GetChildren()) do
		if child:IsA("BasePart") and child ~= root then
			child:SetAttribute("LocalOffset", child.CFrame)
		end
	end

	return m
end

local function positionModel(pk: ActivePickup, t: number)
	local m = pk.model
	if not m or not m.PrimaryPart then
		return
	end
	local floatH = if pk.kind == "points" then 4.6 else 3.2
	local bob = math.sin(t * 2.4 + pk.phase) * 0.6
	local baseCF = CFrame.new(pk.pos + Vector3.new(0, floatH + bob, 0)) * CFrame.Angles(0, t * 1.9 + pk.phase, 0)
	m.PrimaryPart.CFrame = baseCF
	for _, child in ipairs(m:GetChildren()) do
		if child:IsA("BasePart") and child ~= m.PrimaryPart then
			local rel = child:GetAttribute("LocalOffset")
			if typeof(rel) == "CFrame" then
				child.CFrame = baseCF * rel
			end
		end
	end
end

function PickupService.clear()
	for _, pk in ipairs(activePickups) do
		if pk.model then
			pk.model:Destroy()
		end
	end
	table.clear(activePickups)
	if pickupsFolder then
		pickupsFolder:Destroy()
		pickupsFolder = nil
	end
end

function PickupService.initForMap(map: MapPrimitives.BuiltMap)
	PickupService.clear()
	local f = Instance.new("Folder")
	f.Name = "ArenaPickups"
	f.Parent = workspace
	pickupsFolder = f

	local now = os.clock()
	for i, spec in ipairs(map.pickups) do
		nextId += 1
		local pk: ActivePickup = {
			id = tostring(nextId),
			kind = spec.kind,
			pos = spec.pos,
			weapon = spec.weapon,
			hidden = spec.hidden,
			amount = spec.amount,
			noRespawn = spec.noRespawn,
			carrier = spec.carrier,
			carrierOffset = if spec.carrier then spec.carrier:GetPivot():PointToObjectSpace(spec.pos) else nil,
			temporary = false,
			active = true,
			phase = i * 0.73,
			model = nil,
		}
		local m = buildPickupVisual(pk)
		m.Parent = f
		pk.model = m
		positionModel(pk, now)
		table.insert(activePickups, pk)
	end
end

function PickupService.spawnDrop(
	kind: string,
	pos: Vector3,
	opts: { weapon: string?, amount: number?, timeLeft: number? }?
): ActivePickup?
	if not pickupsFolder then
		return nil
	end
	nextId += 1
	local now = os.clock()
	local pk: ActivePickup = {
		id = "drop_" .. tostring(nextId),
		kind = kind,
		pos = pos,
		weapon = opts and opts.weapon or nil,
		amount = opts and opts.amount or nil,
		timeLeft = opts and opts.timeLeft or nil,
		temporary = true,
		expiresAt = now + Constants.TEMP_DROP_LIFETIME,
		active = true,
		phase = nextId * 1.1,
		model = nil,
	}
	local m = buildPickupVisual(pk)
	m.Parent = pickupsFolder
	pk.model = m
	positionModel(pk, now)
	table.insert(activePickups, pk)
	return pk
end

function PickupService.update(now: number)
	for i = #activePickups, 1, -1 do
		local pk = activePickups[i]
		if pk.carrier and pk.carrierOffset then pk.pos = pk.carrier:GetPivot():PointToWorldSpace(pk.carrierOffset) end
		if pk.temporary and pk.expiresAt and now >= pk.expiresAt then
			if pk.model then
				pk.model:Destroy()
			end
			table.remove(activePickups, i)
		elseif not pk.active and pk.respawnAt and now >= pk.respawnAt then
			pk.active = true
			pk.respawnAt = nil
			if pk.model and pickupsFolder then
				pk.model.Parent = pickupsFolder
			end
			positionModel(pk, now)
		elseif pk.active then
			positionModel(pk, now)
		end
	end
end

function PickupService.collectNear(
	pos: Vector3,
	radius: number,
	tryApply: (ActivePickup) -> boolean
)
	local now = os.clock()
	local r2 = radius * radius
	for i = #activePickups, 1, -1 do
		local pk = activePickups[i]
		if pk.active then
			local delta = pk.pos - pos
			-- Forgiving vertical reach so jumping over orbs/weapons feels snappy
			if delta.X * delta.X + delta.Z * delta.Z <= r2 and math.abs(delta.Y) <= 8.5 then
				if tryApply(pk) then
					if pk.temporary or pk.noRespawn then
						if pk.model then
							pk.model:Destroy()
						end
						table.remove(activePickups, i)
					else
						pk.active = false
						local delaySec = Constants.PICKUP_RESPAWN[pk.kind] or 20
						pk.respawnAt = now + delaySec
						if pk.model then
							pk.model.Parent = nil
						end
					end
				end
			end
		end
	end
end

function PickupService.getAllActive(): { ActivePickup }
	return activePickups
end

return PickupService
