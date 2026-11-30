--!strict
-- Foam Arena Blast — Shared Roblox Geometry & Landmark Primitives
-- Automatically converts web-game meters into Roblox studs (`SCALE = 3.0`)
-- and computes exact ballistic jump-pad launch velocities for each map's gravity.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Constants = require(ReplicatedStorage.Shared.Constants)

local S = Constants.SCALE

export type JumpPadDef = {
	pos: Vector3,
	radius: number,
	minY: number?,
	maxY: number?,
	vel: Vector3,
	playersOnly: boolean,
	part: BasePart?,
}

export type HazardDef = {
	min: Vector3,
	max: Vector3,
	kind: string, -- "lava" | "water"
	dps: number,
}

export type PortalDef = {
	pos: Vector3,
	radius: number,
	height: number?,
	target: string, -- mapId | "mode" | "hall"
	label: string,
}

export type DynamicMover = {
	part: BasePart,
	update: (t: number) -> (),
}

export type TargetDef = {
	part: BasePart,
	baseCF: CFrame,
	ampX: number,
	speed: number,
	phase: number,
	points: number,
}

export type PickupSpec = {
	kind: string,
	pos: Vector3,
	weapon: string?,
	hidden: boolean?,
	amount: number?,
	noRespawn: boolean?,
	carrier: Model?,
}

export type BuiltMap = {
	id: string,
	folder: Folder,
	spawns: {
		ffa: { Vector3 },
		blue: { Vector3 },
		red: { Vector3 },
	},
	pickups: { PickupSpec },
	jumpPads: { JumpPadDef },
	hazards: { HazardDef },
	portals: { PortalDef },
	waypoints: { Vector3 },
	manualLinks: { { a: Vector3, b: Vector3, jumpPad: boolean? } },
	movers: { DynamicMover },
	targets: { TargetDef },
	podiumAnchor: CFrame,
	hallBoardPart: BasePart?,
	modeSignLabel: TextLabel?,
	webGravity: number,
	robloxGravity: number,
	layout: any?,
	tracks: { any }?,
	started: number?,
	secretUntil: number?,
	hatchUntil: number?,
}

local Prim = {}
Prim.S = S

function Prim.hex(hexInt: number): Color3
	local r = math.floor(hexInt / 65536) % 256
	local g = math.floor(hexInt / 256) % 256
	local b = hexInt % 256
	return Color3.fromRGB(r, g, b)
end

function Prim.v(x: number, y: number, z: number): Vector3
	return Vector3.new(x * S, y * S, z * S)
end

function Prim.newMap(id: string, parent: Instance, webGravity: number, robloxGravity: number): BuiltMap
	local folder = Instance.new("Folder")
	folder.Name = "Map_" .. id
	folder.Parent = parent
	return {
		id = id,
		folder = folder,
		spawns = { ffa = {}, blue = {}, red = {} },
		pickups = {},
		jumpPads = {},
		hazards = {},
		portals = {},
		waypoints = {},
		manualLinks = {},
		movers = {},
		targets = {},
		podiumAnchor = CFrame.new(0, 6, 0),
		hallBoardPart = nil,
		modeSignLabel = nil,
		webGravity = webGravity,
		robloxGravity = robloxGravity,
	}
end

function Prim.box(
	map: BuiltMap,
	cx: number,
	cy: number,
	cz: number,
	w: number,
	h: number,
	d: number,
	colorHex: number,
	material: Enum.Material?,
	opts: { collide: boolean?, transparency: number?, shadow: boolean?, name: string?, rotY: number? }?
): Part
	local p = Instance.new("Part")
	p.Name = (opts and opts.name) or "Block"
	p.Size = Vector3.new(math.max(0.2, w * S), math.max(0.2, h * S), math.max(0.2, d * S))
	local cf = CFrame.new(cx * S, cy * S, cz * S)
	if opts and opts.rotY then
		cf = cf * CFrame.Angles(0, opts.rotY, 0)
	end
	p.CFrame = cf
	p.Color = Prim.hex(colorHex)
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = if opts and opts.collide ~= nil then opts.collide else true
	p.CanQuery = p.CanCollide
	p.Transparency = (opts and opts.transparency) or 0
	p.CastShadow = if opts and opts.shadow ~= nil then opts.shadow else true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = map.folder
	return p
end

-- Exact walkable slope from h0 (min end) to h1 (max end) along "x" or "z"
function Prim.ramp(
	map: BuiltMap,
	axis: string,
	minX: number,
	maxX: number,
	minZ: number,
	maxZ: number,
	h0: number,
	h1: number,
	colorHex: number,
	material: Enum.Material?
): Part
	local len = if axis == "x" then (maxX - minX) else (maxZ - minZ)
	local width = if axis == "x" then (maxZ - minZ) else (maxX - minX)
	local dh = h1 - h0
	local slopeLen = math.sqrt(len * len + dh * dh)
	local ang = math.atan2(dh, len)
	local thick = 0.45 * S
	local halfT = thick * 0.5

	local p = Instance.new("Part")
	p.Name = "Ramp"
	p.Anchored = true
	p.CanCollide = true
	p.Color = Prim.hex(colorHex)
	p.Material = material or Enum.Material.Metal
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth

	local cx = ((minX + maxX) * 0.5) * S
	local cy = ((h0 + h1) * 0.5) * S
	local cz = ((minZ + maxZ) * 0.5) * S

	if axis == "x" then
		p.Size = Vector3.new(slopeLen * S, thick, width * S)
		p.CFrame = CFrame.new(cx + halfT * math.sin(ang), cy - halfT * math.cos(ang), cz) * CFrame.Angles(0, 0, ang)
	else
		p.Size = Vector3.new(width * S, thick, slopeLen * S)
		p.CFrame = CFrame.new(cx, cy - halfT * math.cos(ang), cz + halfT * math.sin(ang)) * CFrame.Angles(-ang, 0, 0)
	end

	p.Parent = map.folder
	return p
end

function Prim.cylinder(
	map: BuiltMap,
	cx: number,
	cy: number,
	cz: number,
	radius: number,
	height: number,
	colorHex: number,
	material: Enum.Material?,
	collide: boolean?
): Part
	local p = Instance.new("Part")
	p.Name = "Cylinder"
	p.Shape = Enum.PartType.Cylinder
	-- Roblox Cylinder axis is X; rotate 90 deg around Z to stand upright along Y
	p.Size = Vector3.new(height * S, radius * 2 * S, radius * 2 * S)
	p.CFrame = CFrame.new(cx * S, cy * S, cz * S) * CFrame.Angles(0, 0, math.rad(90))
	p.Color = Prim.hex(colorHex)
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = if collide ~= nil then collide else true
	p.CanQuery = p.CanCollide
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = map.folder
	return p
end

function Prim.sphere(
	map: BuiltMap,
	cx: number,
	cy: number,
	cz: number,
	radius: number,
	colorHex: number,
	material: Enum.Material?,
	collide: boolean?,
	transparency: number?
): Part
	local p = Instance.new("Part")
	p.Name = "Sphere"
	p.Shape = Enum.PartType.Ball
	local d = radius * 2 * S
	p.Size = Vector3.new(d, d, d)
	p.CFrame = CFrame.new(cx * S, cy * S, cz * S)
	p.Color = Prim.hex(colorHex)
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = if collide ~= nil then collide else true
	p.CanQuery = p.CanCollide
	p.Transparency = transparency or 0
	p.Parent = map.folder
	return p
end

function Prim.light(parent: BasePart, colorHex: number, brightness: number, rangeStuds: number): PointLight
	local l = Instance.new("PointLight")
	l.Color = Prim.hex(colorHex)
	l.Brightness = brightness
	l.Range = math.min(60, rangeStuds)
	l.Parent = parent
	return l
end

-- Glowing jump pad with exact gravity-scaled velocity so players hit intended landing arcs!
function Prim.jumpPad(
	map: BuiltMap,
	x: number,
	y: number,
	z: number,
	vy: number,
	vx: number?,
	vz: number?,
	colorHex: number?,
	playersOnly: boolean?
)
	local col = colorHex or 0x30e0ff
	local base = Prim.cylinder(map, x, y + 0.14, z, 2.0, 0.28, 0x222c44, Enum.Material.Metal, true)
	base.Name = "JumpPadBase"
	local ring = Prim.cylinder(map, x, y + 0.30, z, 1.55, 0.14, col, Enum.Material.Neon, false)
	ring.Name = "JumpPadGlow"
	Prim.light(ring, col, 1.8, 28)

	-- Floating animated upward pulse ring
	local halo = Prim.cylinder(map, x, y + 0.7, z, 1.35, 0.08, col, Enum.Material.Neon, false)
	halo.Transparency = 0.45
	local baseY = (y + 0.35) * S
	table.insert(map.movers, {
		part = halo,
		update = function(t: number)
			local phase = (t * 1.4) % 1
			halo.CFrame = CFrame.new(x * S, baseY + phase * 4.5, z * S) * CFrame.Angles(0, 0, math.rad(90))
			halo.Transparency = 0.2 + phase * 0.75
		end,
	})

	-- Exact ballistic scaling from web gravity to Roblox gravity
	local k = math.sqrt(S * map.robloxGravity / math.max(1, map.webGravity))
	local launchVel = Vector3.new((vx or 0) * k, vy * k, (vz or 0) * k)

	table.insert(map.jumpPads, {
		pos = Prim.v(x, y + 0.5, z),
		radius = 2.4 * S,
		vel = launchVel,
		playersOnly = playersOnly == true,
		part = base,
	})
end

function Prim.lava(map: BuiltMap, cx: number, cz: number, w: number, d: number, topY: number)
	local p = Prim.box(map, cx, topY - 0.3, cz, w, 0.6, d, 0xff5418, Enum.Material.CrackedLava, {
		collide = false,
		shadow = false,
		name = "LavaPool",
	})
	Prim.light(p, 0xff5a20, 2.2, 42)
	table.insert(map.hazards, {
		min = Prim.v(cx - w * 0.5, topY - 2.5, cz - d * 0.5),
		max = Prim.v(cx + w * 0.5, topY + 0.9, cz + d * 0.5),
		kind = "lava",
		dps = 120,
	})
end

function Prim.water(map: BuiltMap, cx: number, topY: number, cz: number, w: number, d: number, depth: number?)
	local dp = depth or 3.0
	local p = Prim.box(map, cx, topY - dp * 0.5, cz, w, dp, d, 0x26b4e8, Enum.Material.Glass, {
		collide = false,
		transparency = 0.32,
		shadow = false,
		name = "WaterVolume",
	})
	local top = Prim.box(map, cx, topY, cz, w, 0.08, d, 0x70ecff, Enum.Material.Neon, {
		collide = false,
		transparency = 0.72,
		shadow = false,
		name = "WaterSurface",
	})
	return p, top
end

function Prim.sign(
	map: BuiltMap,
	cx: number,
	cy: number,
	cz: number,
	w: number,
	h: number,
	rotY: number,
	bgHex: number,
	accentHex: number,
	text: string,
	subtext: string?
): (Part, TextLabel)
	local board = Prim.box(map, cx, cy, cz, w, h, 0.35, bgHex, Enum.Material.SmoothPlastic, {
		collide = false,
		shadow = false,
		rotY = rotY,
		name = "Sign_" .. text,
	})
	-- Neon border frame
	Prim.box(map, cx, cy + h * 0.5, cz, w + 0.2, 0.16, 0.42, accentHex, Enum.Material.Neon, {
		collide = false,
		shadow = false,
		rotY = rotY,
	})
	Prim.box(map, cx, cy - h * 0.5, cz, w + 0.2, 0.16, 0.42, accentHex, Enum.Material.Neon, {
		collide = false,
		shadow = false,
		rotY = rotY,
	})

	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 36
	gui.AlwaysOnTop = false
	gui.Parent = board

	local bg = Instance.new("Frame")
	bg.Size = UDim2.fromScale(1, 1)
	bg.BackgroundColor3 = Prim.hex(bgHex)
	bg.BackgroundTransparency = 0.15
	bg.BorderSizePixel = 0
	bg.Parent = gui

	local lbl = Instance.new("TextLabel")
	lbl.Size = if subtext then UDim2.fromScale(0.94, 0.62) else UDim2.fromScale(0.94, 0.88)
	lbl.Position = UDim2.fromScale(0.03, 0.06)
	lbl.BackgroundTransparency = 1
	lbl.Font = Enum.Font.GothamBlack
	lbl.TextScaled = true
	lbl.TextColor3 = Prim.hex(accentHex)
	lbl.TextStrokeTransparency = 0.2
	lbl.TextStrokeColor3 = Color3.fromRGB(10, 12, 24)
	lbl.Text = text
	lbl.Parent = bg

	if subtext then
		local sub = Instance.new("TextLabel")
		sub.Size = UDim2.fromScale(0.92, 0.28)
		sub.Position = UDim2.fromScale(0.04, 0.68)
		sub.BackgroundTransparency = 1
		sub.Font = Enum.Font.GothamBold
		sub.TextScaled = true
		sub.TextColor3 = Color3.fromRGB(235, 242, 255)
		sub.Text = subtext
		sub.Parent = bg
	end

	return board, lbl
end

function Prim.spawn(map: BuiltMap, team: string, x: number, y: number, z: number)
	local p = Prim.v(x, y + 1.1, z)
	if team == "blue" then
		table.insert(map.spawns.blue, p)
	elseif team == "red" then
		table.insert(map.spawns.red, p)
	else
		table.insert(map.spawns.ffa, p)
	end
end

function Prim.pk(map: BuiltMap, kind: string, x: number, y: number, z: number, weapon: string?, hidden: boolean?)
	table.insert(map.pickups, {
		kind = kind,
		pos = Prim.v(x, y, z),
		weapon = weapon,
		hidden = hidden,
	})
end

function Prim.wp(map: BuiltMap, x: number, y: number, z: number)
	table.insert(map.waypoints, Prim.v(x, y + 1.0, z))
end

function Prim.link(map: BuiltMap, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, jumpPad: boolean?)
	table.insert(map.manualLinks, {
		a = Prim.v(x1, y1 + 1.0, z1),
		b = Prim.v(x2, y2 + 1.0, z2),
		jumpPad = jumpPad,
	})
end

return Prim
