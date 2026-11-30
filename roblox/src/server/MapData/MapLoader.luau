--!strict
-- MapLoader — Builds the active map, swaps Lighting/Atmosphere/Gravity, and cleans up prior geometry.

local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local MapCatalog = require(ReplicatedStorage.Shared.MapCatalog)
local ArenaPhysics = require(ReplicatedStorage.Shared.ArenaPhysics)
local Prim = require(script.Parent.MapPrimitives)

local WebMapBuilder = require(script.Parent.WebMapBuilder)

local MapLoader = {}
local currentMap: Prim.BuiltMap? = nil

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function ensureEffects()
	local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
	bloom.Intensity = 0.45
	bloom.Size = 18
	bloom.Threshold = 1.05
	bloom.Parent = Lighting

	local cc = Lighting:FindFirstChildOfClass("ColorCorrectionEffect") or Instance.new("ColorCorrectionEffect")
	cc.Contrast = 0.08
	cc.Saturation = 0.14
	cc.Parent = Lighting
end

function MapLoader.applyEnvironment(mapId: string, map: Prim.BuiltMap)
	local info = MapCatalog.get(mapId)
	workspace.Gravity = map.robloxGravity
	workspace:SetAttribute("ArenaId", mapId)
	Lighting.ClockTime = info.clockTime
	Lighting.Brightness = info.brightness
	Lighting.Ambient = rgb(info.ambient)
	Lighting.OutdoorAmbient = rgb(info.outdoorAmbient)
	Lighting.FogColor = Prim.hex(map.layout.sky)
	local deepSpace = mapId == "asteroids" or mapId == "solar" or mapId == "prism"
	Lighting.FogStart = if deepSpace then 2100 else math.min(120, map.layout.fog * Prim.S / 3)
	Lighting.FogEnd = if deepSpace then 3700 else map.layout.fog * Prim.S
	ensureEffects()

	-- Clean sky/atmosphere per theme
	for _, child in ipairs(Lighting:GetChildren()) do
		if child:IsA("Sky") or child:IsA("Atmosphere") then
			child:Destroy()
		end
	end

	local sky = Instance.new("Sky")
	sky.CelestialBodiesShown = (mapId ~= "arena")
	sky.StarCount = if mapId == "asteroids" or mapId == "city" then 5000 else 1800
	sky.Parent = Lighting

	if not deepSpace then
		local atmo = Instance.new("Atmosphere")
		atmo.Density = if mapId == "arena" then 0.22 else 0.18
		atmo.Color = Lighting.FogColor
		atmo.Decay = rgb(info.ambient)
		atmo.Glare = if mapId == "atrium" or mapId == "city" then 0.35 else 0.15
		atmo.Haze = if mapId == "city" then 2.2 else 1.2
		atmo.Parent = Lighting
	end
end

local function makeSpawnsSafe(map: Prim.BuiltMap)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { map.folder }
	params.RespectCanCollide = true

	local lastSafe: Vector3? = nil
	local function landing(position: Vector3, reach: number): Vector3?
		local up = if map.id == "prism" then ArenaPhysics.prismUp(position) else Vector3.yAxis
		local hit = workspace:Raycast(position + up * 2, -up * reach, params)
		if hit and hit.Normal:Dot(up) >= 0.48 then
			return hit.Position + up * 0.26
		end
		return nil
	end
	for _, pos in ipairs(map.spawns.ffa) do
		if landing(pos, 8) or ArenaPhysics.water(map.layout, pos) then
			lastSafe = pos
			break
		end
	end
	for _, spawns in pairs(map.spawns) do
		for i, pos in ipairs(spawns) do
			if landing(pos, 8) or ArenaPhysics.water(map.layout, pos) then continue end
			local best, score = nil, math.huge
			for _, radius in ipairs({ 0, 4, 8, 13, 19, 27 }) do
				local count = if radius == 0 then 1 else 12
				for direction = 1, count do
					local angle = direction / count * 2 * math.pi
					local probe = pos + Vector3.new(math.cos(angle) * radius, 0, math.sin(angle) * radius)
					local near = landing(probe, 13)
					if near then
						local delta = near - pos
						local cost = Vector3.new(delta.X, delta.Y * 3, delta.Z).Magnitude
						if cost < score then best, score = near, cost end
					end
				end
			end
			spawns[i] = best or lastSafe or pos
		end
	end
end

function MapLoader.load(mapId: string): Prim.BuiltMap
	local root = Instance.new("Folder")
	root.Name = "ActiveArena"
	local success, built = pcall(WebMapBuilder.build, mapId, root)
	if not success then
		root:Destroy()
		error(built)
	end

	local previous = workspace:FindFirstChild("ActiveArena")
	if previous then previous:Destroy() end
	root.Parent = workspace
	makeSpawnsSafe(built)
	currentMap = built
	MapLoader.applyEnvironment(mapId, built)
	return built
end

function MapLoader.step(now: number, occupants: { Vector3 }, dt: number)
	return if currentMap then WebMapBuilder.move(currentMap, now, occupants, dt) else {}
end

function MapLoader.getCurrent(): Prim.BuiltMap?
	return currentMap
end

return MapLoader
