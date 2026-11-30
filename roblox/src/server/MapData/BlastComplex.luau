--!strict
-- Arena 1: BLAST COMPLEX — Classic Indoor Arcade Labyrinth
-- West Crate Maze + Mezzanine Balcony, Central Grand Atrium with 3-Tier Tower
-- & Floating Gold Platform (+15m), Inset Lava Pits, Sunken East Basement & Neon Subway!

local Prim = require(script.Parent.MapPrimitives)

local BlastComplex = {}

function BlastComplex.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("arena", parent, 25, 110)

	local C = {
		floor = 0x2e74bd,
		lowerFloor = 0x254b8c,
		shell = 0xd94b24,
		blue = 0x3277d5,
		purple = 0x7548c7,
		magenta = 0x9c473b,
		partition = 0x394764,
		ceiling = 0x152638,
		orange = 0xe86430,
		yellow = 0xefb447,
		cyan = 0x28d8ff,
		green = 0x247f81,
	}

	-- Main West + Center Floor (top Y = 0), leaving openings for lava pits & subway ramps
	Prim.box(map, -48, -0.5, 33, 62, 1, 56, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -48, -0.5, -41.5, 62, 1, 39, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -57, -0.5, -13.25, 44, 1, 17.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -22.75, -0.5, -13.25, 12.5, 1, 17.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -75.5, -0.5, 0, 7, 1, 9, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -37.25, -0.5, 0, 41.5, 1, 9, C.floor, Enum.Material.SmoothPlastic)

	-- Atrium Center Floor strips around the 4 lava basins
	Prim.box(map, 0.25, -0.5, -28.25, 15.5, 1, 65.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, 0.25, -0.5, 41.5, 15.5, 1, 39, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -2.75, -0.5, 13.25, 9.5, 1, 17.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -12, -0.5, 0, 9, 1, 54, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -12, -0.5, -36.25, 9, 1, 18.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -12, -0.5, 36.25, 9, 1, 18.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -12, -0.5, -57.75, 9, 1, 6.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, -12, -0.5, 57.75, 9, 1, 6.5, C.floor, Enum.Material.SmoothPlastic)

	Prim.box(map, 12, -0.5, 0, 8, 1, 122, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, 23, -0.5, 0, 14, 1, 63, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, 23, -0.5, -50.75, 14, 1, 19.5, C.floor, Enum.Material.SmoothPlastic)
	Prim.box(map, 23, -0.5, 50.75, 14, 1, 19.5, C.floor, Enum.Material.SmoothPlastic)

	-- Sunken East Basement Floor (top Y = -5)
	Prim.box(map, 55, -5.5, 0, 50, 1, 122, C.lowerFloor, Enum.Material.Concrete)
	-- East high perimeter ledge (Y = 0)
	Prim.box(map, 75, -2.5, 0, 10, 5, 122, C.partition, Enum.Material.Concrete)
	-- Central East Bridge across basement at Z = 0
	Prim.box(map, 50, -0.4, 0, 40, 0.8, 8, C.orange, Enum.Material.Metal)

	-- Retaining wall between Atrium (Y=0) and Basement (Y=-5), split at Z=0 for subway portal
	Prim.box(map, 30, -2.6, 33, 1.2, 4.8, 56, C.partition, Enum.Material.Concrete)
	Prim.box(map, 30, -2.6, -33, 1.2, 4.8, 56, C.partition, Enum.Material.Concrete)

	-- Outer Arena Shell Walls + Indoor Ceiling (lets Sidewinder discs ricochet!)
	Prim.box(map, 0, 9.5, -61, 160, 30, 2, C.shell, Enum.Material.SmoothPlastic)
	Prim.box(map, 0, 9.5, 61, 160, 30, 2, C.shell, Enum.Material.SmoothPlastic)
	Prim.box(map, -80, 9.5, 0, 2, 30, 124, C.blue, Enum.Material.SmoothPlastic)
	Prim.box(map, 80, 9.5, 0, 2, 30, 124, C.magenta, Enum.Material.SmoothPlastic)
	Prim.box(map, 0, 24.5, 0, 162, 1, 124, C.ceiling, Enum.Material.Metal)

	-- Neon Wall Accent Stripes + Overhead Arena Lamps
	for _, z in ipairs({ -59.8, 59.8 }) do
		Prim.box(map, 0, 7.5, z, 154, 0.65, 0.25, C.cyan, Enum.Material.Neon, { collide = false, shadow = false })
		Prim.box(map, 0, 15.5, z, 154, 0.5, 0.25, C.orange, Enum.Material.Neon, { collide = false, shadow = false })
	end
	for _, lx in ipairs({ -52, 0, 52 }) do
		for _, lz in ipairs({ -30, 30 }) do
			local lamp = Prim.box(map, lx, 23.6, lz, 8, 0.5, 8, 0xd8f4ff, Enum.Material.Neon, { collide = false, shadow = false })
			Prim.light(lamp, 0xcce8ff, 1.6, 60)
		end
	end

	-- West Divider (x = -25) with doorways at Z = +-26 & mezzanine upper pass
	Prim.box(map, -25, 4.5, 0, 1.4, 9, 44, C.partition, Enum.Material.SmoothPlastic)
	Prim.box(map, -25, 4.5, -44, 1.4, 9, 26, C.partition, Enum.Material.SmoothPlastic)
	Prim.box(map, -25, 4.5, 44, 1.4, 9, 26, C.partition, Enum.Material.SmoothPlastic)

	-- West Wing mid divider (Z = 0) separating NW Mezzanine & SW Crate Maze
	Prim.box(map, -67, 4.5, 0, 24, 9, 1.4, C.partition, Enum.Material.SmoothPlastic)
	Prim.box(map, -35.5, 4.5, 0, 20, 9, 1.4, C.partition, Enum.Material.SmoothPlastic)

	-- NW Room: Mezzanine Deck (top Y = 5) + Wide Ramp Up
	Prim.box(map, -53, 4.7, 42, 46, 0.6, 20, C.purple, Enum.Material.Metal)
	Prim.ramp(map, "z", -77, -71, 6, 32, 0, 5, C.orange, Enum.Material.Metal)

	-- West Atrium Balcony (top Y = 5) connecting Mezzanine to South Hall
	Prim.box(map, -21.5, 4.7, 10, 6.5, 0.6, 70, C.purple, Enum.Material.Metal)

	-- SW Room: Iconic Crate Maze!
	local crates = {
		{ -62, -16, 3.2 }, { -54, -18, 2.8 }, { -42, -16, 3.4 }, { -34, -22, 2.8 },
		{ -66, -32, 3.2 }, { -56, -34, 3.6 }, { -46, -30, 2.8 }, { -36, -36, 3.2 },
		{ -60, -45, 3.0 }, { -48, -46, 3.2 }, { -38, -48, 2.8 }, { -68, -48, 3.4 },
	}
	for _, cr in ipairs(crates) do
		local s = cr[3]
		Prim.box(map, cr[1], s * 0.5, cr[2], s, s, s, 0xc78038, Enum.Material.WoodPlanks)
	end

	-- Central Grand Atrium: 3-Tiered Tower + Floating Gold Platform!
	-- Base tier (Y = 4) + two opposing ramps
	Prim.box(map, 2, 2.0, 0, 18, 4, 18, C.blue, Enum.Material.SmoothPlastic)
	Prim.ramp(map, "x", -16, -7, -4, 4, 0, 4, C.yellow, Enum.Material.Metal)
	Prim.ramp(map, "x", 11, 20, -4, 4, 4, 0, C.yellow, Enum.Material.Metal)
	-- Mid tier (Y = 9)
	Prim.box(map, 2, 6.5, 0, 11, 5, 11, C.purple, Enum.Material.SmoothPlastic)
	Prim.box(map, 2, 9.15, 0, 11.4, 0.3, 11.4, C.cyan, Enum.Material.Neon, { collide = false, shadow = false })
	-- Floating Gold Medal Platform (top Y = 14.8)
	local goldPlat = Prim.box(map, 2, 14.4, -7, 8, 0.8, 8, 0xffc832, Enum.Material.Metal)
	Prim.box(map, 2, 14.85, -7, 8.3, 0.18, 8.3, 0xffe45e, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.light(goldPlat, 0xffd23c, 2.2, 42)

	-- Atrium Jump Pads: floor -> balcony, base -> mid, mid -> floating gold platform, basement -> upper deck
	Prim.jumpPad(map, -12, 0, -20, 19, -8, -2, C.cyan)
	Prim.jumpPad(map, -12, 0, 20, 19, -8, 2, C.cyan)
	Prim.jumpPad(map, 2, 4, 7, 19, 0, -4.5, 0xffd23c)
	Prim.jumpPad(map, 2, 9, 3, 19, 0, -7, 0xffd23c)
	Prim.jumpPad(map, 45, -5, 30, 28, 5, 0, 0xffd23c)
	-- Floating platform above east basement
	Prim.box(map, 56, 7.6, 30, 10, 0.8, 10, C.green, Enum.Material.Metal)

	-- East Wing Basement Ramps (Atrium -> Basement)
	Prim.ramp(map, "x", 30, 44, -26, -18, 0, -5, C.orange, Enum.Material.Metal)
	Prim.ramp(map, "x", 30, 44, 18, 26, 0, -5, C.orange, Enum.Material.Metal)
	Prim.ramp(map, "z", 47, 53, -51, -39, 0, -5, C.cyan, Enum.Material.Metal)
	Prim.ramp(map, "z", 59, 65, 42, 54, -5, 0, C.cyan, Enum.Material.Metal)
	-- Basement lane dividers
	Prim.box(map, 48, -2.5, -16, 16, 5, 1.4, C.partition, Enum.Material.Concrete)
	Prim.box(map, 48, -2.5, 16, 16, 5, 1.4, C.partition, Enum.Material.Concrete)

	-- Under-Map Neon Subway Tunnel (Y = -5) with 3 ramp exits!
	Prim.box(map, -14, -5.5, 0, 88, 1, 8, 0x262d3d, Enum.Material.Metal)
	Prim.box(map, -20, -2.85, 4.4, 78, 4.3, 0.8, 0x1e2433, Enum.Material.Concrete)
	Prim.box(map, -20, -2.85, -4.4, 78, 4.3, 0.8, 0x1e2433, Enum.Material.Concrete)
	Prim.box(map, -14, -4.75, 3.85, 86, 0.25, 0.25, C.cyan, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.box(map, -14, -4.75, -3.85, 86, 0.25, 0.25, C.cyan, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.ramp(map, "x", -72, -58, -4, 4, 0, -5, C.ceiling, Enum.Material.Metal)
	Prim.ramp(map, "z", 2, 8, 4.5, 22, -5, 0, C.ceiling, Enum.Material.Metal)
	Prim.ramp(map, "z", -35, -29, -22, -4.5, 0, -5, C.ceiling, Enum.Material.Metal)

	-- 4 Inset Lava Basins with glowing rims
	for _, pit in ipairs({ { -12, 50 }, { 22, 36 }, { -12, -50 }, { 22, -36 } }) do
		Prim.lava(map, pit[1], pit[2], 9, 9, -1.0)
		Prim.box(map, pit[1], 0.1, pit[2] - 4.7, 9.6, 0.22, 0.3, 0xff5a20, Enum.Material.Neon, { collide = false, shadow = false })
		Prim.box(map, pit[1], 0.1, pit[2] + 4.7, 9.6, 0.22, 0.3, 0xff5a20, Enum.Material.Neon, { collide = false, shadow = false })
	end

	-- Spawns (exact Blast Complex placements)
	for _, p in ipairs({ { -70, 30 }, { -60, 15 }, { -70, -30 }, { -60, -15 }, { -35, 30 } }) do
		Prim.spawn(map, "blue", p[1], 0.1, p[2])
	end
	for _, p in ipairs({ { 72, 0.1, 6 }, { 72, 0.1, -6 }, { 65, -4.9, 30 }, { 65, -4.9, -30 }, { 50, -4.9, 0 } }) do
		Prim.spawn(map, "red", p[1], p[2], p[3])
	end
	for _, p in ipairs({
		{ 25, 0.1, 45 }, { 25, 0.1, -45 }, { -15, 0.1, 20 }, { -15, 0.1, -24 },
		{ -21.5, 5.1, 20 }, { -50, 5.1, 45 }, { -55, 0.1, -33 }, { 55, -4.9, 26 },
		{ -74, 0.1, -5 }, { 72, 0.1, 0 }, { 54, -4.9, -26 }, { 2, 9.2, -4 },
	}) do
		Prim.spawn(map, "ffa", p[1], p[2], p[3])
	end

	-- Pickups (all 8 core weapons, ammo, health, shield, speed, double-jump, Gold & Silver Medals, 4 Hidden Stars!)
	Prim.pk(map, "shield", -4, 4.2, 0)
	Prim.pk(map, "speed", 20, 0.2, -20)
	Prim.pk(map, "speed", 26, -4.8, 0)
	Prim.pk(map, "djump", -52, 0.2, 30)
	Prim.pk(map, "gold", 2, 15.0, -7)
	Prim.pk(map, "silver", -62, 0.2, -28)
	Prim.pk(map, "weapon", 72, -4.8, -45, "zooka")
	Prim.pk(map, "weapon", -21.5, 5.2, -24, "hyper")
	Prim.pk(map, "weapon", -60, 5.2, 45, "pulsar")
	Prim.pk(map, "weapon", 65, -4.8, 45, "pulsar")
	Prim.pk(map, "weapon", -40, 0.2, -45, "scatter")
	Prim.pk(map, "weapon", 20, 0.2, 50, "scatter")
	Prim.pk(map, "weapon", 45, -4.8, 0, "whomper")
	Prim.pk(map, "weapon", -15, 0.2, -12, "sidewinder")
	Prim.pk(map, "weapon", 6, 9.2, 6, "parasite")
	Prim.pk(map, "ammo", 55, -4.8, 8, "whomper")
	Prim.pk(map, "ammo", -15, 0.2, -20, "sidewinder")
	Prim.pk(map, "ammo", -4, 9.2, 6, "parasite")
	Prim.pk(map, "ammo", 60, -4.8, 0, "zooka")
	Prim.pk(map, "ammo", 75, 0.2, -10, "hyper")
	Prim.pk(map, "ammo", -35, 0.2, 10, "pulsar")
	Prim.pk(map, "ammo", 2, 4.2, -6, "scatter")
	Prim.pk(map, "health", -60, 0.2, 50)
	Prim.pk(map, "health", -65, 0.2, -47)
	Prim.pk(map, "health", -15, 0.2, 12)
	Prim.pk(map, "health", 25, 0.2, 0)
	Prim.pk(map, "health", 50, -4.8, -26)
	Prim.pk(map, "health", 2, 9.2, 3.5)
	Prim.pk(map, "star", -2, 9.4, 2, nil, true)
	Prim.pk(map, "star", 75, 0.2, 10, nil, true)
	Prim.pk(map, "star", -60, 3.6, -41, nil, true)
	Prim.pk(map, "star", 56, 8.2, 30, nil, true)

	-- Bot Waypoint Network across West Wing, Atrium Tower, Balcony, Basement & Subway
	for _, w in ipairs({
		{ -66, 0, 26 }, { -50, 0, 26 }, { -36, 0, 26 }, { -50, 0, 10 },
		{ -66, 0, -24 }, { -50, 0, -26 }, { -36, 0, -26 }, { -50, 0, -42 },
		{ -21.5, 5, 20 }, { -21.5, 5, 0 }, { -21.5, 5, -20 }, { -52, 5, 42 },
		{ -14, 0, 22 }, { -14, 0, 0 }, { -14, 0, -22 },
		{ 2, 4, 0 }, { 2, 4, 7 }, { 2, 9, 0 }, { 2, 15, -7 },
		{ 18, 0, 22 }, { 22, 0, 0 }, { 18, 0, -22 }, { 20, 0, 48 }, { 20, 0, -48 },
		{ 46, -5, 22 }, { 46, -5, 0 }, { 46, -5, -22 }, { 64, -5, 36 }, { 64, -5, -36 },
		{ 50, 0, 0 }, { 72, 0, 0 }, { 56, 8, 30 },
		{ 0, -5, 0 }, { -32, -5, 0 }, { -56, -5, 0 },
	}) do
		Prim.wp(map, w[1], w[2], w[3])
	end

	map.podiumAnchor = CFrame.new(2 * Prim.S, 9.5 * Prim.S, 0)
	return map
end

return BlastComplex
