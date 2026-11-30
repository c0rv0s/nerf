--!strict

local HttpService = game:GetService("HttpService")
local Prim = require(script.Parent.MapPrimitives)
local Shared = game:GetService("ReplicatedStorage").Shared
local Catalog = require(Shared.MapCatalog)
local Physics = require(Shared.ArenaPhysics)
local dataRoot = script.Parent.Parent.WebMaps
local S = Prim.S
local Y = Vector3.yAxis

local Builder = {}

local function v(row: any, start: number?): Vector3
	local i = start or 1
	return Vector3.new(row[i], row[i + 1], row[i + 2])
end

local function makePart(
	parent: Instance, kind: string, frame: CFrame, size: Vector3,
	color: number, material: string, alpha: number, collide: boolean
): BasePart
	local p: BasePart
	if kind == "wedge" then
		p = Instance.new("WedgePart")
	else
		local shape = Instance.new("Part")
		shape.Shape = if kind == "ball" then Enum.PartType.Ball
			elseif kind == "cylinder" then Enum.PartType.Cylinder else Enum.PartType.Block
		p = shape
	end
	p.Name = if collide then "Structure" else "Finish"
	p.Size = Vector3.new(math.max(0.05, size.X), math.max(0.05, size.Y), math.max(0.05, size.Z))
	p.CFrame = frame
	p.Anchored = true
	p.CanTouch = false
	p.CanCollide = collide
	p.CanQuery = collide
	p.Transparency = alpha
	p.CastShadow = alpha < 0.2 and p.Size.Magnitude > 3
	p.Color = Prim.hex(color)
	p.Material = (Enum.Material :: any)[material] or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

-- Two right wedges form a triangle. The thin common depth gives the Roblox
-- physics solver a solid surface while preserving openings underneath it.
local function triangle(parent: Instance, row: any)
	local a, b, c = v(row, 2) * S, v(row, 5) * S, v(row, 8) * S
	if (b - a).Magnitude > (c - b).Magnitude then a, c = c, a end
	if (c - a).Magnitude > (c - b).Magnitude then a, b = b, a end
	local ab, ac, bc = b - a, c - a, c - b
	local normal = ac:Cross(ab)
	if normal.Magnitude < 0.005 or bc.Magnitude < 0.01 then return end
	local right, back = normal.Unit, bc.Unit
	local up = bc:Cross(right).Unit
	local height = math.abs(ab:Dot(up))
	if height < 0.035 then return end
	local depth = if row[14] == 1 then 0.16 else 0.055
	local function wedge(origin: Vector3, side: Vector3, rear: Vector3, length: number)
		if length < 0.03 then return end
		makePart(parent, "wedge", CFrame.fromMatrix(origin, side, up, rear), Vector3.new(depth, height, length),
			row[11], row[12], row[13], row[14] == 1)
	end
	wedge((a + b) / 2, right, back, math.abs(ab:Dot(back)))
	wedge((a + c) / 2, -right, -back, math.abs(ac:Dot(back)))
end

local function primitive(parent: Instance, row: any): BasePart?
	local frame = CFrame.fromMatrix(v(row, 2) * S, v(row, 8), v(row, 11), v(row, 14))
	local size = v(row, 5) * S
	local nx, ny, nz = math.ceil(size.X / 1850), math.ceil(size.Y / 1850), math.ceil(size.Z / 1850)
	if nx <= 1 and ny <= 1 and nz <= 1 then
		return makePart(parent, row[1], frame, size, row[17], row[18], row[19], row[20] == 1)
	end
	local piece = size / Vector3.new(nx, ny, nz)
	for i = 1, nx do
		for j = 1, ny do
			for k = 1, nz do
				local center = Vector3.new(i - 0.5, j - 0.5, k - 0.5) * piece - size / 2
				makePart(parent, row[1], frame * CFrame.new(center), piece, row[17], row[18], row[19], row[20] == 1)
			end
		end
	end
	return nil
end

local function trainFrame(pose: { number }): CFrame
	local forward = v(pose, 4).Unit
	local side = forward:Cross(Y).Unit
	return CFrame.fromMatrix(v(pose) * S, forward, side:Cross(forward), side)
end

local function sampleTrack(track: any, time: number, map: Prim.BuiltMap, frames: { any }, occupants: { Vector3 }, dt: number): CFrame
	if track.kind == "orrery" then
		local localTime = time % 72
		local quarter = math.floor(localTime / 18)
		local blend = math.clamp((localTime % 18 - 6) / 12, 0, 1)
		local ease = blend ^ 3 * (10 + blend * (-15 + 6 * blend))
		return CFrame.Angles(0, -(quarter + ease) * math.pi / 2, 0)
	elseif track.kind == "lift" then
		local t = (time + track.phase) % track.cycle
		local ascending = t >= track.dwell and t < track.dwell + track.travel
		local descending = t >= 2 * track.dwell + track.travel
		local u = if ascending then (t - track.dwell) / track.travel
			elseif descending then 1 - (t - 2 * track.dwell - track.travel) / track.travel
			elseif t < track.dwell then 0 else 1
		local height = (track.topY - track.bottomY) * u ^ 2 * (3 - 2 * u)
		return CFrame.new(0, height * S, 0)
	elseif track.kind == "train" then
		local index = (time % track.cycle) * 12
		local from = math.floor(index)
		local a, b = track.poses[from + 1], track.poses[from + 2]
		local t = index - from
		local absolute = trainFrame(a):Lerp(trainFrame(b), t)
		track.door = a[7] + (b[7] - a[7]) * t
		return absolute * trainFrame(track.start):Inverse()
	elseif track.kind == "trainDoor" then
		local train = (map.tracks :: { any })[track.parent]
		local slide = trainFrame(train.start).RightVector * (train.door * track.dir * 2.8 * S)
		return frames[track.parent] * CFrame.new(slide)
	elseif track.kind == "fauna" then
		local index = (time % 60) * 6
		local from = math.floor(index)
		local a, b = track.poses[from + 1], track.poses[from + 2]
		local function pose(row: { number }): CFrame
			return CFrame.fromMatrix(v(row) * S, v(row, 4), v(row, 7), v(row, 10))
		end
		local absolute = pose(a):Lerp(pose(b), index - from)
		if track.species == "shark" or track.species == "gator" then
			local current = track.position or absolute.Position
			local prey, nearest = nil, (if track.species == "gator" then 16 else 72) * S
			for _, actor in ipairs(occupants) do
				local pos = actor - Vector3.new(0, 3.2, 0)
				local water = Physics.water(map.layout, pos)
				local exposed = map.id ~= "reef" or Vector2.new(pos.X, pos.Z).Magnitude > 122 * S
				local distance = (pos - current).Magnitude
				if water and exposed and distance < nearest then prey, nearest = pos, distance end
			end
			if prey and nearest > 1.2 then
				local direction = (prey - current).Unit
				local nextPosition = current + direction * math.min(nearest - 1.1, (if track.species == "gator" then 7 else 16) * S * dt)
				local heading = Vector3.new(direction.X, 0, direction.Z)
				if heading.Magnitude > 0.01 then
					absolute = CFrame.lookAt(nextPosition, nextPosition + heading) * CFrame.Angles(0, math.pi / 2, 0)
				end
				track.chasing = true
			elseif track.chasing and (absolute.Position - current).Magnitude > 1.5 then
				local route = absolute.Position - current
				local nextPosition = current + route.Unit * math.min(route.Magnitude, 14 * S * dt)
				absolute = CFrame.new(nextPosition) * absolute.Rotation
			else
				track.chasing = false
			end
		end
		track.position = absolute.Position
		return absolute * pose(track.start):Inverse()
	elseif track.kind == "door" then
		local open = false
		local origin = v(track.at) * S
		for _, actor in ipairs(occupants) do
			local delta = actor - origin
			if delta.X ^ 2 + delta.Z ^ 2 < 46 * S ^ 2 and math.abs(delta.Y) < 5 * S then
				open = true
				break
			end
		end
		local target = if open then track.travel * S else 0
		local offset = track.offset or 0
		offset += math.clamp(target - offset, -9 * S * dt, 9 * S * dt)
		track.offset = offset
		return if track.along then CFrame.new(offset, 0, 0) else CFrame.new(0, 0, offset)
	elseif track.kind == "hatch" then
		local timer = (map.hatchUntil or 0) - os.clock()
		local blend = math.clamp(math.min((6.6 - timer) * 0.9, timer * 0.72), 0, 1)
		return CFrame.new(16.5 * S * blend ^ 2 * (3 - 2 * blend), 0, 0)
	end
	return CFrame.identity
end

local function addMapSign(map, gate)
	local id = gate.target
	local x, y, z = gate.x, gate.y or 0, gate.z
	local info = Catalog.get(id)
	local tint = Color3.fromRGB(info.accent[1], info.accent[2], info.accent[3])
	local color = math.round(tint.R * 255) * 65536 + math.round(tint.G * 255) * 256 + math.round(tint.B * 255)
	if id == "mode" then
		local _, label = Prim.sign(map, x, 3.6, z - 1.2, 8.8, 1.1, math.pi, 0x203843, 0x75e7ff, "MODE: FREE-FOR-ALL")
		map.modeSignLabel = label
		return
	end
	local name = gate.name or (if id == "multiplayer" then "MULTIPLAYER"
		elseif id == "atrium" then "BACK TO ATRIUM" else info.name)
	local onSide = math.abs(x) > 24 or y > 400 and math.abs(x) > 15
	local yaw = if onSide then (if x < 0 then -math.pi / 2 else math.pi / 2)
		elseif z < 0 then math.pi else 0
	local height = if map.id == "atrium" and y == 0 then 17.5
		elseif map.id == "hall" then 7.5 else 10.35
	local offset = if y == 0 and map.id == "atrium" then 2.4 else 0.35
	local sx = x - (if onSide then math.sign(x) * offset else 0)
	local sz = z - (if not onSide then math.sign(z) * offset else 0)
	Prim.sign(map, sx, y + height, sz, if y == 0 then 17 else 14, 2.9, yaw,
		0x172139, color, name)
end

function Builder.build(id: string, parent: Instance): Prim.BuiltMap
	local directory = dataRoot:FindFirstChild(id)
	assert(directory, "Unknown map " .. id)
	local layout = HttpService:JSONDecode(require(directory.Layout))
	local map = Prim.newMap(id, parent, layout.gravity, layout.gravity * S)
	map.layout = layout
	if layout.gravityRegions then
		layout.gravityGrid = {}
		for _, span in ipairs(layout.gravityRegions.inside) do
			local key = span[2] / 2 * 1000 + span[3] / 2
			local row = layout.gravityGrid[key] or {}
			layout.gravityGrid[key] = row
			table.insert(row, { span[1], span[4] })
		end
	end
	map.tracks = layout.tracks
	map.started = os.clock()
	local tracks = {}
	for i, track in ipairs(layout.tracks) do
		if track.path then
			track.poses = HttpService:JSONDecode(require(directory[track.path]))
		end
		local model = Instance.new("Model")
		model.Name = track.kind
		model.WorldPivot = CFrame.identity
		model.Parent = map.folder
		tracks[i] = model
		track.model = model
		if track.species == "toad" then
			track.effect = ({ "normal", "poison", "hallucinogenic" })[(i - 1) % 3 + 1]
		end
	end
	local toads = {}
	for _, track in ipairs(layout.tracks) do
		if track.species == "toad" then table.insert(toads, track) end
	end
	for i = #toads, 2, -1 do
		local j = math.random(1, i)
		toads[i].effect, toads[j].effect = toads[j].effect, toads[i].effect
	end
	for _, module in ipairs(directory:GetChildren()) do
		if not module.Name:match("^p%d+$") then continue end
		for _, row in ipairs(HttpService:JSONDecode(require(module))) do
			local kind = row[1]
			if kind == "tri" then
				triangle(tracks[row[15]] or map.folder, row)
			elseif kind == "light" then
				local anchor = makePart(tracks[row[8]] or map.folder, "box", CFrame.new(v(row, 2) * S),
					Vector3.one * 0.15, 0xffffff, "SmoothPlastic", 1, false)
				Prim.light(anchor, row[5], row[6], row[7] * S)
			else
				primitive(tracks[row[21]] or map.folder, row)
			end
		end
	end
	for _, model in pairs(tracks) do
		model.WorldPivot = CFrame.identity
	end
	for team, positions in pairs(layout.spawns) do
		for _, pos in ipairs(positions) do
			table.insert((map.spawns :: any)[team], v(pos) * S)
		end
	end
	for _, pickup in ipairs(layout.pickups) do
		table.insert(map.pickups, { kind = pickup.kind, pos = v(pickup.pos) * S, weapon = pickup.weapon,
			amount = pickup.amount, hidden = pickup.hidden, noRespawn = pickup.noRespawn, carrier = tracks[pickup.track] })
	end
	for _, jump in ipairs(layout.pads) do
		if jump.disabled then continue end
		local pos = if jump.pos then v(jump.pos) else Vector3.new(jump.x, jump.y, jump.z)
		local vel = if jump.vel then v(jump.vel) else Vector3.new(jump.vx or 0, jump.contactVy or jump.vy, jump.vz or 0)
		table.insert(map.jumpPads, {
			pos = pos * S, radius = jump.r * S, vel = vel * S, playersOnly = jump.playersOnly == true,
			minY = if jump.contactMinY then jump.contactMinY * S else nil,
			maxY = if jump.contactMaxY then jump.contactMaxY * S else nil,
			part = nil,
		})
	end
	for _, waypoint in ipairs(layout.waypoints) do
		table.insert(map.waypoints, v(waypoint) * S)
	end
	for _, link in ipairs(layout.links) do
		table.insert(map.manualLinks, { a = v(link) * S, b = v(link, 4) * S, jumpPad = link[7] == true })
	end
	for _, gate in ipairs(layout.portals) do
		table.insert(map.portals, { target = gate.target, label = gate.name or gate.target,
			pos = Prim.v(gate.x, gate.y or 0, gate.z), radius = (gate.radius or 2.65) * S,
			height = if gate.heightRadius then gate.heightRadius * S else nil })
		addMapSign(map, gate)
	end
	for _, target in ipairs(layout.targets or {}) do
		local pos, normal = v(target.pos) * S, v(target.normal)
		local frame = CFrame.lookAt(pos + normal * 0.08, pos + normal)
		local plate = makePart(map.folder, "box", frame, Vector3.new(target.halfWidth * 2 * S, target.halfHeight * 2 * S, 0.11),
			0x253347, "SmoothPlastic", 0, false)
		plate.CanQuery = true
		plate:SetAttribute("PracticeTarget", true)
		plate:SetAttribute("TargetPoints", target.points)
		plate:SetAttribute("CooldownDuration", target.cooldownDuration)
		local rings = { 0xffc962, 0xcf5063, 0x182d4c, 0x8bdbe6 }
		for i, color in ipairs(rings) do
			local width = math.min(plate.Size.X, plate.Size.Y) * (0.83 - (i - 1) * 0.21)
			makePart(map.folder, "cylinder", frame * CFrame.new(0, 0, -i * 0.04) * CFrame.Angles(0, math.pi / 2, 0),
				Vector3.new(0.055, width, width), color, "SmoothPlastic", 0, false)
		end
	end

	for _, water in ipairs(layout.water or {}) do
		if not water.openOcean and not water.underwaterArena then continue end
		local hue = if water.underwaterArena then 0x2e9aa7 else 0x214960
		local width = (water.maxX - water.minX) / 3
		local depth = (water.maxZ - water.minZ) / 3
		for x = 0, 2 do for z = 0, 2 do
			local center = Prim.v(water.minX + (x + 0.5) * width, water.surfaceY, water.minZ + (z + 0.5) * depth)
			local deck = makePart(map.folder, "box", CFrame.new(center),
				Prim.v(width, 0.03, depth), hue, "Glass", if water.underwaterArena then 0.64 else 0.31, false)
			deck.Name = "OceanSurface"
		end end
	end
	if id == "solar" then
		local sun = (layout.killSpheres or {})[1]
		if sun then
			local viewScale = math.min(1, 1980 / (sun.radius * 2 * S))
			local star = makePart(map.folder, "ball", CFrame.new(v(sun.center) * S * viewScale),
				Vector3.one * sun.radius * S * viewScale * 2, 0xff7d2a, "Neon", 0, false)
			star.Name = "SolarDisc"
			star.CastShadow = false
		end
	end

	map.podiumAnchor = CFrame.new(if layout.podium then v(layout.podium) * S else map.spawns.ffa[1])
	if id == "atrium" then
		Prim.sign(map, 0, 25.2, -44.9, 29, 5.2, math.pi, 0x18213b, 0xffc660, "FOAM ARENA BLAST")
		Prim.sign(map, -11.6, 4.3, 39.2, 7.8, 3.1, math.pi + math.pi / 2.6,
			0x172139, 0x7cddf6, "CONTROLS", "WASD · SPACE · CLICK · 1–9")
	elseif id == "hall" then
		map.hallBoardPart = Prim.sign(map, 0, 8.5, -89, 20, 12, math.pi, 0x191e38, 0xffd45a, "")
	end
	return map
end

function Builder.flood(map: Prim.BuiltMap, now: number)
	local zone = map.layout.water[2]
	local elapsed = now - (map.started or now)
	local t = elapsed % 82
	local ground = zone.ground
	if not ground then
		ground = { zone.minX, zone.maxX, zone.minZ, zone.maxZ }
		zone.ground = ground
	end
	zone.minX, zone.maxX, zone.minZ, zone.maxZ = table.unpack(ground)
	local cycle = math.floor(elapsed / 82)
	if zone.cycle ~= cycle then
		local roll = math.random(1, 3)
		zone.side = ((zone.side or 1) + roll - 1) % 4 + 1
		zone.cycle = cycle
	end
	local phase = "calm"
	local level = -4.8
	if t >= 26 and t < 34 then
		phase = "warning"
	elseif t >= 34 and t < 42 then
		phase = "surge"
		local p = (t - 34) / 8
		local reach = if zone.side <= 2 then 76 else 47
		local front = -reach + 2 * reach * p ^ 2 * (3 - 2 * p) - 2.2
		zone.front = front
		zone.dx = if zone.side == 1 then 1 elseif zone.side == 2 then -1 else 0
		zone.dz = if zone.side == 3 then 1 elseif zone.side == 4 then -1 else 0
		level = 0.55 + 1.4 * math.clamp((t - 34.2) / 2.6, 0, 1)
		if zone.side == 1 then zone.maxX = math.min(zone.maxX, front)
		elseif zone.side == 2 then zone.minX = math.max(zone.minX, -front)
		elseif zone.side == 3 then zone.maxZ = math.min(zone.maxZ, front)
		else zone.minZ = math.max(zone.minZ, -front) end
	elseif t >= 42 and t < 61.2 then
		phase = "draining"
		level = 1.95 + (0.02 - 1.95) * (t - 42) / 19.2
	end
	zone.surfaceY = level
	if zone.phase ~= phase then
		zone.phase = phase
		map.folder:SetAttribute("TidePhase", phase)
	end
	local pool = map.folder:FindFirstChild("BreakerWater") :: BasePart?
	if not pool then
		pool = makePart(map.folder, "box", CFrame.identity, Vector3.one, 0x4487a1, "Glass", 1, false)
		pool.Name = "BreakerWater"
	end
	local width = zone.maxX - zone.minX
	local depth = zone.maxZ - zone.minZ
	local wet = level > 0.02 and width > 0.02 and depth > 0.02
	pool.Transparency = if wet then math.clamp(0.54 - level * 0.1, 0.24, 0.75) else 1
	if wet then
		pool.Size = Vector3.new(width * S, 0.12, depth * S)
		pool.Position = Prim.v((zone.minX + zone.maxX) / 2, level, (zone.minZ + zone.maxZ) / 2)
	end
end

function Builder.move(map: Prim.BuiltMap, now: number, occupants: { Vector3 }, dt: number): { any }
	local moves, frames = {}, {}
	if map.id == "tidebreaker" then
		Builder.flood(map, now)
	end
	for _, track in ipairs(map.tracks or {}) do
		local base = track.model:GetPivot()
		local nextFrame = sampleTrack(track, now - (map.started or now), map, frames, occupants, dt)
		table.insert(frames, nextFrame)
		if base ~= nextFrame then
			track.model:PivotTo(nextFrame)
			if track.kind == "orrery" or track.kind == "lift" or track.kind == "train" then
				table.insert(moves, { model = track.model, delta = nextFrame * base:Inverse() })
			end
		end
	end
	return moves
end

return Builder
