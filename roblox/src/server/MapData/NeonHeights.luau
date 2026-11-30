--!strict
-- Arena 5: NEON HEIGHTS — Miami-Synthwave Night Skyline
-- 8 multi-height neon skyscrapers (A1-A4 north, B1-B4 south), sloped skybridges,
-- 2 working vertical tower lifts, moving elevated monorail train, fire escapes,
-- SE lava pit, and rooftop jump-pad chain to the Gold Medal penthouse (+34m)!

local Prim = require(script.Parent.MapPrimitives)

local NeonHeights = {}

local function addBuilding(
	map: Prim.BuiltMap,
	x: number,
	z: number,
	w: number,
	d: number,
	h: number,
	bodyHex: number,
	neonHex: number
)
	Prim.box(map, x, h * 0.5, z, w, h, d, bodyHex, Enum.Material.Concrete)
	-- Glowing synthwave rooftop rim + side vertical neon accents
	Prim.box(map, x, h + 0.12, z - d * 0.49, w + 0.2, 0.35, 0.35, neonHex, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.box(map, x, h + 0.12, z + d * 0.49, w + 0.2, 0.35, 0.35, neonHex, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.box(map, x - w * 0.49, h + 0.12, z, 0.35, 0.35, d + 0.2, neonHex, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.box(map, x + w * 0.49, h + 0.12, z, 0.35, 0.35, d + 0.2, neonHex, Enum.Material.Neon, { collide = false, shadow = false })
	-- Mid-height glowing billboard band
	if h >= 14 then
		local strip = Prim.box(map, x, h * 0.58, z + (if z < 0 then d * 0.51 else -d * 0.51), w * 0.72, 1.0, 0.25, neonHex, Enum.Material.Neon, {
			collide = false,
			shadow = false,
		})
		Prim.light(strip, neonHex, 1.8, 45)
	end
end

function NeonHeights.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("city", parent, 25, 110)

	-- Asphalt street canyon floor + synthwave grid border walls
	Prim.box(map, 0, -0.5, 0, 174, 1, 132, 0x1a1c30, Enum.Material.Concrete)
	Prim.box(map, 0, 0.04, 0, 166, 0.08, 12, 0x262846, Enum.Material.SmoothPlastic, { collide = false })
	Prim.box(map, 0, 0.06, 0, 162, 0.08, 0.5, 0xff40a0, Enum.Material.Neon, { collide = false, shadow = false })

	-- Perimeter skyline boundary walls
	Prim.box(map, 0, 14, -66, 176, 30, 2, 0x13112a, Enum.Material.Concrete)
	Prim.box(map, 0, 14, 66, 176, 30, 2, 0x13112a, Enum.Material.Concrete)
	Prim.box(map, -87, 14, 0, 2, 30, 134, 0x13112a, Enum.Material.Concrete)
	Prim.box(map, 87, 14, 0, 2, 30, 134, 0x13112a, Enum.Material.Concrete)

	-- North Skyscraper Row (A1..A4, Z = -36)
	addBuilding(map, -58, -36, 22, 24, 12, 0x242646, 0xff40a0) -- A1 (12m)
	addBuilding(map, -12, -36, 24, 24, 20, 0x2a224a, 0x32e7ff) -- A2 Arcade Tower (20m)
	addBuilding(map, 32, -36, 24, 24, 28, 0x202a4e, 0xffd23c) -- A3 Silver Penthouse (28m)
	addBuilding(map, 64, -36, 18, 22, 16, 0x2c2246, 0x8aff30) -- A4 East Tower (16m)

	-- South Skyscraper Row (B1..B4, Z = +36)
	addBuilding(map, -58, 36, 22, 24, 24, 0x26204a, 0xb060ff) -- B1 Hotel (24m)
	addBuilding(map, -12, 36, 24, 24, 34, 0x2e1e48, 0xff40a8) -- B2 Galleria Tallest Tower (34m — GOLD MEDAL!)
	addBuilding(map, 32, 36, 24, 24, 18, 0x222c4a, 0x30e0ff) -- B3 (18m)
	addBuilding(map, 64, 36, 18, 22, 10, 0x2b2444, 0xff6a30) -- B4 (10m)

	-- Rooftop Beacon Antenna atop Tallest Tower B2
	Prim.box(map, -20, 38, 43, 1.0, 8, 1.0, 0x8892a8, Enum.Material.Metal)
	local beacon = Prim.sphere(map, -20, 42.5, 43, 1.2, 0xff3050, Enum.Material.Neon, false)
	Prim.light(beacon, 0xff3050, 2.5, 60)

	-- Sloped Skybridges connecting North & South Rooftop Rows!
	Prim.ramp(map, "z", -60, -56, -24, 24, 12, 24, 0x4c5a74, Enum.Material.Metal) -- A1(12) -> B1(24)
	Prim.ramp(map, "z", 30, 34, -24, 24, 28, 18, 0x5c4f74, Enum.Material.Metal) -- A3(28) -> B3(18)

	-- Fire Escapes & Floating Street Platforms
	Prim.ramp(map, "x", 40, 56, 19, 22.5, 0, 5, 0x596478, Enum.Material.Metal)
	Prim.ramp(map, "x", 56, 72, 19, 22.5, 5, 10, 0x596478, Enum.Material.Metal)
	Prim.ramp(map, "x", -72, -52, -23, -19.5, 0, 12, 0x596478, Enum.Material.Metal) -- Street -> A1 roof

	Prim.box(map, 1.5, 11.7, -20, 9, 0.7, 8, 0x5a4a78, Enum.Material.Metal)
	Prim.box(map, -40, 9.7, 20, 10, 0.7, 8, 0x5a4a78, Enum.Material.Metal)

	-- Elevated Monorail Track across Street Canyon (Y = 10) + Moving Neon Train!
	Prim.box(map, 0, 9.6, 0, 148, 0.8, 3.2, 0x323b56, Enum.Material.Metal)
	Prim.box(map, 0, 10.1, 1.65, 148, 0.2, 0.2, 0x32e7ff, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.box(map, 0, 10.1, -1.65, 148, 0.2, 0.2, 0xff3ca6, Enum.Material.Neon, { collide = false, shadow = false })
	-- Central Monorail Station Deck (Y = 10)
	Prim.box(map, 0, 9.7, 5.5, 18, 0.7, 6.5, 0x3a3260, Enum.Material.Metal)
	Prim.box(map, 0, 9.7, -5.5, 18, 0.7, 6.5, 0x3a3260, Enum.Material.Metal)

	-- Moving Monorail Train Car (players can ride the roof across the whole map!)
	local train = Prim.box(map, 0, 11.8, 0, 14, 3.2, 3.4, 0xff3ca6, Enum.Material.SmoothPlastic, { name = "NeonMonorail" })
	Prim.light(train, 0xff3ca6, 2.2, 48)
	table.insert(map.movers, {
		part = train,
		update = function(t: number)
			local xPos = math.sin(t * 0.42) * 62 * Prim.S
			train.CFrame = CFrame.new(xPos, 11.8 * Prim.S, 0)
		end,
	})

	-- Two Working Vertical Tower Lifts (Street <-> B2 34m and Street <-> A3 28m)!
	local function addLift(x: number, z: number, topY: number, accentHex: number, phase: number)
		-- Glowing shaft guide rail
		Prim.box(map, x, topY * 0.5, z + 3.2, 0.6, topY, 0.6, accentHex, Enum.Material.Neon, { collide = false, shadow = false })
		local cab = Prim.box(map, x, 0.4, z, 6.4, 0.8, 5.8, 0x26324c, Enum.Material.Metal, { name = "TowerLift" })
		Prim.light(cab, accentHex, 2.0, 36)
		table.insert(map.movers, {
			part = cab,
			update = function(t: number)
				-- Smooth dwell at bottom & top so players easily step on/off
				local wave = math.sin(t * 0.55 + phase)
				local alpha = math.clamp(wave * 0.65 + 0.5, 0, 1)
				local yStuds = (0.4 + alpha * (topY - 0.6)) * Prim.S
				cab.CFrame = CFrame.new(x * Prim.S, yStuds, z * Prim.S)
			end,
		})
	end
	addLift(5, 36, 34, 0xff3ca6, 0) -- Lift to B2 (Gold Medal Tower)
	addLift(48, -36, 28, 0x32e7ff, 2.8) -- Lift to A3 (Silver Medal Tower)

	-- Street Cover Kiosks / Hover-Cars + SE Lava Pit
	Prim.box(map, -48, 1.2, 2, 5, 2.4, 10, 0x7a3a52, Enum.Material.Metal)
	Prim.box(map, 18, 1.2, -6, 5, 2.4, 10, 0x3a6a7a, Enum.Material.Metal)
	Prim.box(map, 48, 1.5, 8, 8, 3.0, 6, 0x6a6a3a, Enum.Material.Metal)
	Prim.lava(map, 56, -54, 10, 10, -0.35)

	-- Rooftop Jump-Pad Skyline Chain (one-way hops up to the 34m Penthouse!)
	Prim.jumpPad(map, 4, 0, -13, 28, -2.5, -4.4, 0x30e0ff) -- Street -> Floating Shield Deck
	Prim.jumpPad(map, -49, 0, 20, 26, 5.5, 0, 0x30e0ff) -- Street -> West Floating Deck
	Prim.jumpPad(map, -48, 12, -36, 26, 15.8, -0.6, 0x30e0ff) -- A1 -> A2
	Prim.jumpPad(map, -3, 20, -36, 26, 14.6, 0, 0x30e0ff) -- A2 -> A3
	Prim.jumpPad(map, 55, 16, -33, 28, -7.8, 0.6, 0x30e0ff) -- A4 -> A3
	Prim.jumpPad(map, -49, 24, 34, 28, 14.5, 0.6, 0xff40a8) -- B1 -> B2 (Gold Penthouse!)
	Prim.jumpPad(map, 23, 18, 33, 32, -12.2, 0.6, 0xff40a8) -- B3 -> B2 (Gold Penthouse!)
	Prim.jumpPad(map, 58, 10, 30, 22, -14.4, 0, 0x30e0ff) -- B4 -> B3
	Prim.jumpPad(map, 62, 0, -14, 32, 0, -7.4, 0x30e0ff) -- Street -> A4 Roof

	-- Spawns
	for _, dz in ipairs({ -56, -20, 0, 10, 56 }) do
		Prim.spawn(map, "blue", -76, 0.1, dz)
		Prim.spawn(map, "red", 78, 0.1, dz)
	end
	for _, p in ipairs({
		{ -58, 12.2, -35 }, { 32, 18.2, 34 }, { 64, 10.2, 30 }, { 0, 0.1, -56 },
		{ 0, 0.1, 56 }, { -40, 0.1, 0 }, { 52, 0.1, 0 }, { -18, 20.2, -42 },
		{ -64, 24.2, 39 }, { 0, 10.2, 5.5 }, { 24, 28.2, -38 }, { -12, 34.4, 30 },
	}) do
		Prim.spawn(map, "ffa", p[1], p[2], p[3])
	end

	-- Pickups
	Prim.pk(map, "shield", 1.5, 12.2, -20)
	Prim.pk(map, "shield", -12, 20.3, -32)
	Prim.pk(map, "speed", -56, 0.2, -55)
	Prim.pk(map, "speed", 0, 10.3, 5.5)
	Prim.pk(map, "djump", -20, 0.2, 10)
	Prim.pk(map, "gold", -12, 34.5, 36) -- Tallest Penthouse Roof!
	Prim.pk(map, "silver", 34, 28.5, -36) -- A3 Roof!
	Prim.pk(map, "weapon", -40, 10.3, 20, "whomper")
	Prim.pk(map, "weapon", -58, 24.3, 33, "sidewinder")
	Prim.pk(map, "weapon", -12, 20.3, -38, "hyper")
	Prim.pk(map, "weapon", 48, 0.2, 12, "zooka")
	Prim.pk(map, "weapon", -36, 0.2, 10, "scatter")
	Prim.pk(map, "weapon", 32, 18.3, 30, "pulsar")
	Prim.pk(map, "weapon", 64, 16.3, -36, "parasite")
	Prim.pk(map, "ammo", -54, 24.3, 37, "sidewinder")
	Prim.pk(map, "ammo", -8, 20.3, -34, "hyper")
	Prim.pk(map, "ammo", 44, 0.2, -6, "zooka")
	Prim.pk(map, "ammo", 60, 0.2, -8, "scatter")
	Prim.pk(map, "ammo", 36, 18.3, 38, "pulsar")
	Prim.pk(map, "ammo", -28, 0.2, 18, "parasite")
	Prim.pk(map, "ammo", -12, 34.5, 42, "whomper")
	Prim.pk(map, "health", -70, 0.2, 0)
	Prim.pk(map, "health", 70, 0.2, 0)
	Prim.pk(map, "health", -58, 12.3, -30)
	Prim.pk(map, "health", 32, 18.3, 40)
	Prim.pk(map, "health", 0, 10.3, -5.5)
	Prim.pk(map, "star", 70, 10.3, 28, nil, true)
	Prim.pk(map, "star", -58, 0.2, 4, nil, true)
	Prim.pk(map, "star", 32, 23.4, 0, nil, true)
	Prim.pk(map, "star", 0, 0.2, -58, nil, true)

	-- Waypoints (street canyon + roofs + skybridges + monorail station)
	for _, w in ipairs({
		{ -72, 0, 0 }, { -40, 0, 0 }, { 0, 0, 0 }, { 40, 0, 0 }, { 72, 0, 0 },
		{ -36, 0, -14 }, { 0, 0, -14 }, { 36, 0, -14 },
		{ -36, 0, 14 }, { 0, 0, 14 }, { 36, 0, 14 },
		{ -58, 12, -35 }, { -12, 20, -36 }, { 32, 28, -36 }, { 64, 16, -36 },
		{ -58, 24, 36 }, { -12, 34, 36 }, { 32, 18, 36 }, { 64, 10, 36 },
		{ -58, 18, 0 }, { 32, 23, 0 }, { 0, 10, 5.5 }, { 1.5, 12, -20 }, { -40, 10, 20 },
	}) do
		Prim.wp(map, w[1], w[2], w[3])
	end

	map.podiumAnchor = CFrame.new(-12 * Prim.S, 34.8 * Prim.S, 36 * Prim.S)
	return map
end

return NeonHeights
