--!strict

local Debris = game:GetService("Debris")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local PickupService = require(script.Parent.PickupService)
local ProjectileService = require(script.Parent.ProjectileService)
local Remotes = require(script.Parent.Remotes)
local Prim = require(script.Parent.MapData.MapPrimitives)
local S = Prim.S
local UP = Vector3.yAxis

local Events = {}
local rng = Random.new()

local function range(a: number, b: number): number
	return rng:NextNumber(a, b)
end

local function visual(parent: Instance, name: string, pos: Vector3, size: Vector3, color: Color3): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.Position = pos
	part.Color = color
	part.Material = Enum.Material.Neon
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.CastShadow = false
	part.Parent = parent
	return part
end

type EventDamage = (string, string, number) -> ()
type Target = ProjectileService.CombatTarget

local function impact(map: Prim.BuiltMap, pos: Vector3, actors: { Target }, damage: EventDamage, label: string, color: { number })
	for _, actor in ipairs(actors) do
		local distance = (actor.pos - pos).Magnitude
		if actor.alive and distance < 10 * S then
			damage(actor.id, label, 50 * (1 - distance / (10 * S)))
		end
	end
	local available = map.layout.available
	if available and #available > 1 and rng:NextNumber() < 0.56 then
		PickupService.spawnDrop("weapon", pos + UP, { weapon = available[rng:NextInteger(2, #available)] })
	else
		local powerups = { "health", "shield", "speed", "jetpack", "silver", "gold" }
		PickupService.spawnDrop(powerups[rng:NextInteger(1, #powerups)], pos + UP, nil)
	end
	Remotes.ImpactFx:FireAllClients({ pos = pos, radius = 10 * S, color = color, isSplash = true })
end

local function rock(map: Prim.BuiltMap, label: string, pos: Vector3, radius: number, color: Color3): Part
	local p = visual(map.folder, label, pos, Vector3.one * radius * 2 * S, color)
	p.Shape = Enum.PartType.Ball
	local a = Instance.new("Attachment")
	a.Position = Vector3.new(-radius * S, 0, 0)
	a.Parent = p
	local b = Instance.new("Attachment")
	b.Position = -a.Position
	b.Parent = p
	local trail = Instance.new("Trail")
	trail.Attachment0, trail.Attachment1 = a, b
	trail.Color = ColorSequence.new(color)
	trail.LightEmission = 1
	trail.Transparency = NumberSequence.new(0.2, 1)
	trail.Lifetime = 0.65
	trail.FaceCamera = true
	trail.Parent = p
	return p
end

function Events.step(map: Prim.BuiltMap, now: number, dt: number, actors: { Target }, damage: EventDamage)
	local comet, meteor = map.layout.cometField, map.layout.meteorShower
	if not comet and not meteor and map.id ~= "tidebreaker" then return end
	local state = map.layout.eventState
	if not state then
		state = { active = {} }
		state.nextAt = now + (if comet then range(comet.minInterval, comet.maxInterval)
			elseif meteor then range(meteor.minInterval, meteor.maxInterval) else range(3, 9))
		map.layout.eventState = state
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { map.folder }
	params.RespectCanCollide = true
	for index = #state.active, 1, -1 do
		local event = state.active[index]
		local p = event.part
		local age = now - event.started
		if event.target then
			local t = math.clamp(age / event.life, 0, 1)
			p.Position = event.origin:Lerp(event.target, t * t)
			if t >= 1 then
				impact(map, event.target, actors, damage, "Meteor", { 255, 125, 58 })
				event.warning:Destroy()
				p:Destroy()
				table.remove(state.active, index)
			end
		else
			local delta = event.velocity * dt
			local hit = workspace:Spherecast(p.Position, p.Size.X / 2, delta, params)
			local nextPos = p.Position + delta
			local collision = hit and hit.Position
			if not collision then
				for _, actor in ipairs(actors) do
					if actor.alive and (actor.pos - nextPos).Magnitude < p.Size.X * 0.5 + 1.3 then
						collision = nextPos
						break
					end
				end
			end
			if collision or (p:GetAttribute("CometHealth") or 0) <= 0 then
				impact(map, collision or p.Position, actors, damage, "Comet", { 159, 220, 255 })
				p:Destroy()
				table.remove(state.active, index)
			elseif age >= event.life then
				p:Destroy()
				table.remove(state.active, index)
			else
				p.CFrame = CFrame.lookAt(nextPos, nextPos + event.velocity)
			end
		end
	end

	if now < state.nextAt then return end
	local awake = {}
	for _, actor in ipairs(actors) do if actor.alive then table.insert(awake, actor) end end
	local center = if #awake > 0 then awake[rng:NextInteger(1, #awake)].pos else map.spawns.ffa[1]

	if comet then
		state.nextAt = now + range(comet.minInterval, comet.maxInterval)
		if #state.active >= comet.maxActive then return end
		local bearing = range(0, 2 * math.pi)
		local direction = Vector3.new(math.cos(bearing), math.tan(math.rad(range(-comet.maxElevation, comet.maxElevation))), math.sin(bearing)).Unit
		local crossing = center + Prim.v(range(-comet.laneSpread, comet.laneSpread), range(-7, 7), range(-comet.laneSpread, comet.laneSpread))
		local p = rock(map, "Comet", crossing - direction * comet.spawnRadius * S, comet.radius, Color3.fromRGB(145, 209, 249))
		p.CanQuery = true
		p:SetAttribute("CometHealth", comet.health)
		table.insert(state.active, { part = p, started = now, life = comet.flightLife, velocity = direction * range(comet.minSpeed, comet.maxSpeed) * S })
	elseif meteor then
		state.nextAt = now + range(meteor.minInterval, meteor.maxInterval)
		local extent = if rng:NextNumber() < meteor.mesaChance then meteor.mesaHalfExtent else meteor.mapHalfExtent
		local sample = Prim.v(range(-extent, extent), 165, range(-extent, extent))
		local hit = workspace:Raycast(sample, -UP * 200 * S, params)
		if not hit then return end
		local target = hit.Position
		local height = range(meteor.startHeightMin, meteor.startHeightMax)
		local angle = range(0, 2 * math.pi)
		local distance = height / math.tan(math.rad(range(meteor.startElevationMin, meteor.startElevationMax)))
		local origin = target + Prim.v(math.cos(angle) * distance, height, math.sin(angle) * distance)
		local p = rock(map, "Meteor", origin, 1.5, Color3.fromRGB(255, 130, 62))
		local ring = visual(map.folder, "Meteor Landing", target + UP * 0.08,
			Prim.v(0.035, 20, 20), Color3.fromRGB(255, 84, 41))
		ring.Shape = Enum.PartType.Cylinder
		ring.Orientation = Vector3.new(0, 0, 90)
		ring.Transparency = 0.8
		table.insert(state.active, { part = p, origin = origin, target = target, started = now,
			life = range(meteor.durationMin, meteor.durationMax), warning = ring })
	else
		state.nextAt = now + range(7, 15)
		local sample = center + Prim.v(range(-8, 8), 40, range(-8, 8))
		local hit = workspace:Raycast(sample, -UP * 100 * S, params)
		if not hit then return end
		local bolt = visual(map.folder, "Lightning", hit.Position + UP * 65,
			Vector3.new(0.85, 130, 0.85), Color3.fromRGB(198, 231, 255))
		Debris:AddItem(bolt, 0.16)
		for _, actor in ipairs(awake) do
			if (actor.pos - hit.Position).Magnitude <= 3.4 * S then damage(actor.id, "Lightning", 50) end
		end
		Remotes.ImpactFx:FireAllClients({ pos = hit.Position, radius = 5 * S, color = { 198, 231, 255 }, isSplash = true })
	end
end

return Events
