--!strict
-- Foam Arena Blast — Procedural 3D Foam Blaster Models (8 Distinct Silhouettes)
-- Used for first-person viewmodels, pickup items, and bot/character held weapons.

local Weapons = require(script.Parent:WaitForChild("Weapons"))
local MonetizationConfig = require(script.Parent:WaitForChild("MonetizationConfig"))

local BlasterModel = {}

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function makePart(
	parent: Instance,
	name: string,
	size: Vector3,
	offset: CFrame,
	color: Color3,
	material: Enum.Material,
	shape: Enum.PartType?
): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = offset
	p.Color = color
	p.Material = material
	if shape then
		p.Shape = shape
	end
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

-- Build a distinct foam-blaster Model centered on its grip/root (`PrimaryPart`).
-- Forward barrel points along -Z (standard Roblox LookVector).
function BlasterModel.build(weaponId: string, skin: string?): Model
	local def = Weapons.get(weaponId)
	local model = Instance.new("Model")
	model.Name = "Blaster_" .. def.id

	local bodyCol = rgb(def.bodyColor)
	local accentCol = rgb(def.accentColor)
	local glowCol = rgb(def.color)
	local bodyMat = Enum.Material.SmoothPlastic
	local accentMat = Enum.Material.SmoothPlastic

	if skin == "gold" then
		bodyCol = Color3.fromRGB(255, 200, 48)
		accentCol = Color3.fromRGB(255, 244, 178)
		glowCol = Color3.fromRGB(255, 224, 72)
		bodyMat = Enum.Material.Metal
		accentMat = Enum.Material.Neon
	elseif skin == "silver" then
		bodyCol = Color3.fromRGB(210, 228, 248)
		accentCol = Color3.fromRGB(160, 222, 255)
		glowCol = Color3.fromRGB(205, 238, 255)
		bodyMat = Enum.Material.Metal
		accentMat = Enum.Material.Neon
	elseif skin and skin ~= "default" then
		local skDef = MonetizationConfig.SKIN_BY_ID[skin]
		if skDef then
			bodyCol = rgb(skDef.bodyColor)
			accentCol = rgb(skDef.accentColor)
			glowCol = rgb(skDef.trailColor)
			bodyMat = if skDef.metal then Enum.Material.Metal else Enum.Material.SmoothPlastic
			accentMat = Enum.Material.Neon
		end
	end

	-- Invisible root anchor for clean CFrame positioning
	local root = makePart(model, "Root", Vector3.new(0.2, 0.2, 0.2), CFrame.new(), bodyCol, Enum.Material.SmoothPlastic)
	root.Transparency = 1
	model.PrimaryPart = root

	local muzzleZ = -1.6
	local muzzleY = 0.14

	if def.id == "blaster" then
		-- Compact orange arcade pistol
		makePart(model, "Body", Vector3.new(0.36, 0.44, 1.45), CFrame.new(0, 0.12, -0.35), bodyCol, bodyMat)
		makePart(model, "TopRail", Vector3.new(0.26, 0.12, 1.25), CFrame.new(0, 0.36, -0.35), accentCol, accentMat)
		makePart(model, "Grip", Vector3.new(0.28, 0.65, 0.34), CFrame.new(0, -0.28, 0.12) * CFrame.Angles(math.rad(-14), 0, 0), accentCol, accentMat)
		makePart(model, "Barrel", Vector3.new(0.22, 0.22, 0.55), CFrame.new(0, 0.16, -1.2), glowCol, Enum.Material.Neon)
		makePart(model, "EnergyStrip", Vector3.new(0.4, 0.08, 0.9), CFrame.new(0, 0.14, -0.38), glowCol, Enum.Material.Neon)
		muzzleZ = -1.55
		muzzleY = 0.16
	elseif def.id == "scatter" then
		-- Chunky twin-barrel foam shotgun with pump handle
		makePart(model, "Body", Vector3.new(0.48, 0.48, 1.8), CFrame.new(0, 0.1, -0.45), bodyCol, bodyMat)
		makePart(model, "Pump", Vector3.new(0.54, 0.28, 0.68), CFrame.new(0, -0.14, -0.82), accentCol, accentMat)
		makePart(model, "Stock", Vector3.new(0.34, 0.42, 0.72), CFrame.new(0, 0.0, 0.62), accentCol, accentMat)
		for _, ox in ipairs({ -0.14, 0.14 }) do
			makePart(model, "Barrel", Vector3.new(0.18, 0.18, 0.95), CFrame.new(ox, 0.2, -1.45), accentCol, Enum.Material.Metal)
			makePart(model, "Tip", Vector3.new(0.2, 0.2, 0.16), CFrame.new(ox, 0.2, -1.96), glowCol, Enum.Material.Neon)
		end
		makePart(model, "EnergyStrip", Vector3.new(0.52, 0.1, 1.1), CFrame.new(0, 0.18, -0.48), glowCol, Enum.Material.Neon)
		muzzleZ = -2.1
		muzzleY = 0.2
	elseif def.id == "pulsar" then
		-- Rapid-fire SMG with rotary drum magazine
		makePart(model, "Body", Vector3.new(0.42, 0.44, 1.75), CFrame.new(0, 0.12, -0.45), bodyCol, bodyMat)
		makePart(model, "Drum", Vector3.new(0.74, 0.74, 0.34), CFrame.new(0, -0.26, -0.55) * CFrame.Angles(0, math.rad(90), 0), accentCol, accentMat, Enum.PartType.Cylinder)
		makePart(model, "DrumGlow", Vector3.new(0.42, 0.42, 0.38), CFrame.new(0, -0.26, -0.55) * CFrame.Angles(0, math.rad(90), 0), glowCol, Enum.Material.Neon, Enum.PartType.Cylinder)
		makePart(model, "Shroud", Vector3.new(0.32, 0.32, 0.7), CFrame.new(0, 0.16, -1.55), glowCol, Enum.Material.Neon)
		muzzleZ = -1.95
		muzzleY = 0.16
	elseif def.id == "sidewinder" then
		-- Flat green disc launcher with horizontal emitter slot
		makePart(model, "Body", Vector3.new(0.86, 0.32, 1.75), CFrame.new(0, 0.1, -0.5), bodyCol, bodyMat)
		makePart(model, "TopCore", Vector3.new(0.58, 0.18, 1.1), CFrame.new(0, 0.3, -0.35), accentCol, accentMat)
		makePart(model, "DiscSlot", Vector3.new(0.92, 0.1, 0.72), CFrame.new(0, 0.1, -1.25), glowCol, Enum.Material.Neon)
		makePart(model, "Grip", Vector3.new(0.28, 0.56, 0.36), CFrame.new(0, -0.24, 0.1), accentCol, accentMat)
		muzzleZ = -1.75
		muzzleY = 0.1
	elseif def.id == "zooka" or def.id == "loophole" then
		-- Oversized yellow foam ball bazooka tube
		makePart(model, "Tube", Vector3.new(2.65, 0.76, 0.76), CFrame.new(0, 0.18, -0.55) * CFrame.Angles(0, math.rad(90), 0), bodyCol, bodyMat, Enum.PartType.Cylinder)
		makePart(model, "Bell", Vector3.new(0.36, 0.96, 0.96), CFrame.new(0, 0.18, -1.85) * CFrame.Angles(0, math.rad(90), 0), accentCol, accentMat, Enum.PartType.Cylinder)
		makePart(model, "RingGlow", Vector3.new(0.18, 0.92, 0.92), CFrame.new(0, 0.18, -1.65) * CFrame.Angles(0, math.rad(90), 0), glowCol, Enum.Material.Neon, Enum.PartType.Cylinder)
		makePart(model, "Grip", Vector3.new(0.28, 0.58, 0.34), CFrame.new(0, -0.36, -0.15), accentCol, accentMat)
		muzzleZ = -2.1
		muzzleY = 0.18
	elseif def.id == "hyper" then
		-- Long crimson rail-sniper blaster with optic scope
		makePart(model, "Body", Vector3.new(0.34, 0.4, 1.85), CFrame.new(0, 0.1, -0.4), bodyCol, bodyMat)
		makePart(model, "LongBarrel", Vector3.new(0.18, 0.18, 1.65), CFrame.new(0, 0.18, -1.95), accentCol, Enum.Material.Metal)
		makePart(model, "RailGlow", Vector3.new(0.24, 0.08, 1.55), CFrame.new(0, 0.18, -1.9), glowCol, Enum.Material.Neon)
		makePart(model, "Scope", Vector3.new(0.95, 0.22, 0.22), CFrame.new(0, 0.46, -0.55) * CFrame.Angles(0, math.rad(90), 0), accentCol, Enum.Material.Metal, Enum.PartType.Cylinder)
		makePart(model, "ScopeLens", Vector3.new(0.08, 0.18, 0.18), CFrame.new(0, 0.46, -1.04) * CFrame.Angles(0, math.rad(90), 0), glowCol, Enum.Material.Neon, Enum.PartType.Cylinder)
		muzzleZ = -2.85
		muzzleY = 0.18
	elseif def.id == "parasite" then
		-- Futuristic teal split-prong bio-dart rifle
		makePart(model, "Body", Vector3.new(0.46, 0.44, 1.85), CFrame.new(0, 0.12, -0.45), bodyCol, bodyMat)
		makePart(model, "CorePod", Vector3.new(0.54, 0.54, 0.54), CFrame.new(0, 0.24, -0.65), glowCol, Enum.Material.Neon, Enum.PartType.Ball)
		for _, ox in ipairs({ -0.22, 0.22 }) do
			makePart(model, "Prong", Vector3.new(0.12, 0.24, 0.95), CFrame.new(ox, 0.14, -1.65), accentCol, accentMat)
		end
		muzzleZ = -2.2
		muzzleY = 0.14
	elseif def.id == "refractor" or def.id == "thunderbolt" then
		makePart(model, "Housing", Vector3.new(0.39, 0.4, 1.65), CFrame.new(0, 0.1, -0.4), bodyCol, bodyMat)
		makePart(model, "Emitter", Vector3.new(0.34, 0.34, 0.52), CFrame.new(0, 0.18, -1.52), glowCol, Enum.Material.Neon)
		for _, side in ipairs({ -1, 1 }) do
			makePart(model, "Fork", Vector3.new(0.11, 0.16, 1.14),
				CFrame.new(side * 0.24, 0.19, -1.64) * CFrame.Angles(0, side * 0.14, 0),
				accentCol, Enum.Material.Metal)
		end
		makePart(model, "Grip", Vector3.new(0.28, 0.57, 0.36), CFrame.new(0, -0.24, 0.1), accentCol, accentMat)
		muzzleZ, muzzleY = -2.15, 0.18
	else
		-- WHOMPER: colossal magenta-and-gold mega foam cannon with glowing charge core
		makePart(model, "Chassis", Vector3.new(0.82, 0.78, 2.2), CFrame.new(0, 0.18, -0.55), bodyCol, bodyMat)
		makePart(model, "OuterFrame", Vector3.new(0.94, 0.24, 1.8), CFrame.new(0, 0.54, -0.65), accentCol, accentMat)
		local core = makePart(model, "ChargeCore", Vector3.new(0.68, 0.68, 0.68), CFrame.new(0, 0.22, -1.68), glowCol, Enum.Material.Neon, Enum.PartType.Ball)
		core.Transparency = 0.1
		makePart(model, "EmitterRing", Vector3.new(0.22, 1.02, 1.02), CFrame.new(0, 0.22, -1.78) * CFrame.Angles(0, math.rad(90), 0), accentCol, accentMat, Enum.PartType.Cylinder)
		muzzleZ = -2.15
		muzzleY = 0.22
	end

	-- Muzzle marker for tracers & muzzle flash
	local muzzle = makePart(model, "Muzzle", Vector3.new(0.18, 0.18, 0.18), CFrame.new(0, muzzleY, muzzleZ), glowCol, Enum.Material.Neon)
	muzzle.Transparency = 1

	return model
end

return BlasterModel
