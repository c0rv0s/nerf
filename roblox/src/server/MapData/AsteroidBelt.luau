--!strict
-- Arena 3: ASTEROID BELT — Low-Gravity Deep Space Outpost
-- Ringed gas giant backdrop, central derelict station deck, 24 floating basalt
-- rocks, cave rock vault, south canyon under-deck, lava crater, and 13 jump pads!

local Prim = require(script.Parent.MapPrimitives)

local AsteroidBelt = {}

local function addRock(map: Prim.BuiltMap, x: number, topY: number, z: number, w: number, d: number, colorHex: number?)
	local col = colorHex or 0x6f686e
	-- Walkable flat basalt cap + craggy tapered underside
	Prim.box(map, x, topY - 0.9, z, w, 1.8, d, col, Enum.Material.Slate)
	Prim.box(map, x, topY - 2.6, z, w * 0.78, 2.2, d * 0.78, 0x4b4652, Enum.Material.Slate)
	Prim.box(map, x, topY - 4.3, z, w * 0.5, 2.0, d * 0.5, 0x35323d, Enum.Material.Slate, { collide = false })
end

function AsteroidBelt.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("asteroids", parent, 4.8, 34)

	-- Iconic Ringed Gas Giant in Deep Space Sky
	local planet = Prim.sphere(map, -260, 100, -340, 74, 0xc87446, Enum.Material.SmoothPlastic, false)
	planet.CastShadow = false
	local ring = Prim.cylinder(map, -260, 100, -340, 140, 1.2, 0xe8b074, Enum.Material.Neon, false)
	ring.Transparency = 0.58
	ring.CFrame = CFrame.new(-260 * Prim.S, 100 * Prim.S, -340 * Prim.S) * CFrame.Angles(math.rad(18), 0, math.rad(78))
	Prim.light(planet, 0xffaa68, 1.0, 60)

	-- Central Derelict Space Station Deck (top Y = 9) + Core Roof (Y = 14) + Side Wings
	Prim.box(map, 0, 8.2, 0, 22, 1.6, 18, 0x45536b, Enum.Material.Metal)
	Prim.box(map, -18, 8.4, 0, 14, 1.2, 10, 0x3a4861, Enum.Material.Metal)
	Prim.box(map, 18, 8.4, 0, 14, 1.2, 10, 0x3a4861, Enum.Material.Metal)
	-- Station Core Shelter + Roof (top Y = 14.2)
	Prim.box(map, 0, 11.4, -7.5, 11, 5.2, 5.5, 0x2f3b52, Enum.Material.Metal)
	Prim.box(map, 0, 14.1, -7.5, 11.6, 0.35, 6.0, 0x38d8ff, Enum.Material.Neon, { collide = false, shadow = false })
	-- Glowing beacon ribs
	local stationLight = Prim.box(map, 0, 9.1, 0, 21.5, 0.2, 0.4, 0x42d6ff, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.light(stationLight, 0x42d6ff, 2.0, 58)

	-- Gold Medal Perch high above the station (Y = 22)
	addRock(map, 0, 22, 0, 7, 7, 0xffd28c)
	Prim.box(map, 0, 22.12, 0, 6.8, 0.2, 6.8, 0xffd23c, Enum.Material.Neon, { collide = false, shadow = false })

	-- All Floating Basalt Asteroid Platforms (exact coordinates from Asteroid Belt!)
	addRock(map, -75, 14, 0, 26, 20, 0x5c75a8) -- Blue Base Rock
	addRock(map, 75, 14, 0, 26, 20, 0xa86464) -- Red Base Rock
	addRock(map, -40, 8, -18, 15, 13) -- West Mid
	addRock(map, 40, 8, 18, 15, 13) -- East Mid
	addRock(map, -48, 4, -10, 9, 7) -- West Balcony
	addRock(map, 48, 4, 10, 9, 7) -- East Balcony
	addRock(map, -44, 13, -46, 13, 11) -- NW
	addRock(map, 44, 0, 46, 13, 11) -- SE
	addRock(map, -52, -6, 38, 14, 12) -- SW
	addRock(map, 52, 8, -38, 14, 12) -- NE
	addRock(map, -14, 14, -68, 11, 10) -- Far North
	addRock(map, 16, -8, 72, 11, 10) -- Far South
	addRock(map, -72, 8, -56, 9, 9) -- Outer West
	addRock(map, 72, -4, 56, 9, 9) -- Outer East
	-- Stepping stones
	addRock(map, -58, 12, -8, 10, 8)
	addRock(map, -64, 4, 20, 10, 8)
	addRock(map, 58, 11, 8, 10, 8)
	addRock(map, 64, 11, -20, 10, 8)
	addRock(map, -26, -2, 42, 10, 8)
	addRock(map, 26, 10, -42, 10, 8)
	addRock(map, 8, -4, 58, 9, 8)
	-- Far Star Rocks
	addRock(map, 72, 4, -62, 9, 9)
	addRock(map, -72, -10, 62, 9, 9)
	addRock(map, 0, -2, -78, 9, 9)

	-- Cave Rock (North): tunnel through slab with walkable roof on top
	addRock(map, 0, 12, -44, 18, 14)
	Prim.box(map, -5.8, 14.3, -44, 2.4, 4.6, 11, 0x5c5764, Enum.Material.Slate)
	Prim.box(map, 5.8, 14.3, -44, 2.4, 4.6, 11, 0x5c5764, Enum.Material.Slate)
	local caveRoof = Prim.box(map, 0, 16.5, -44, 14, 1.0, 11.4, 0x6c6573, Enum.Material.Slate)
	Prim.light(caveRoof, 0xffb060, 1.8, 36)

	-- Canyon Rock (South): twin rims with under-deck below
	addRock(map, -5.5, 2, 44, 7.5, 14)
	addRock(map, 5.5, 2, 44, 7.5, 14)
	addRock(map, 0, -3, 44, 13, 10)

	-- Lava Crater Rock (SE): walkable rim around molten lava pit with Secret Star above!
	addRock(map, 40, 4, 60, 20, 20, 0x5a4c50)
	Prim.box(map, 40, 4.7, 52.5, 18, 1.4, 3.5, 0x625357, Enum.Material.Slate)
	Prim.box(map, 40, 4.7, 67.5, 18, 1.4, 3.5, 0x625357, Enum.Material.Slate)
	Prim.box(map, 32.5, 4.7, 60, 3.5, 1.4, 12, 0x625357, Enum.Material.Slate)
	Prim.box(map, 47.5, 4.7, 60, 3.5, 1.4, 12, 0x625357, Enum.Material.Slate)
	Prim.lava(map, 40, 60, 9, 9, 4.1)

	-- 13 Low-Gravity Jump Pads (every far rock has a clean return launch!)
	Prim.jumpPad(map, 6, 9, 2, 15, -1.6, -0.6, 0xffd23c) -- Station -> Gold Perch
	Prim.jumpPad(map, -40, 8, -15, 14, 6, 2.2, 0x30e0ff) -- West Mid -> Station
	Prim.jumpPad(map, 40, 8, 15, 14, -6, -2.2, 0x30e0ff) -- East Mid -> Station
	Prim.jumpPad(map, 16, -8, 72, 12, 7, -6.5, 0x9dff70) -- Far South -> SE
	Prim.jumpPad(map, -14, 14, -68, 9, -8.1, 5.9, 0x9dff70) -- Far North -> NW
	Prim.jumpPad(map, -72, 8, -56, 11, 7.2, 2.6, 0x9dff70) -- Outer West -> NW
	Prim.jumpPad(map, 72, -4, 56, 9, -9.1, -3.2, 0x9dff70) -- Outer East -> SE
	Prim.jumpPad(map, 72, 4, -62, 9, -6.5, 7.8, 0x9dff70) -- Star Rock -> NE
	Prim.jumpPad(map, -72, -10, 62, 9, 6.5, -7.8, 0x9dff70) -- Star Rock -> SW
	Prim.jumpPad(map, 0, -2, -78, 13, 0, 9.2, 0x9dff70) -- Deep North -> Cave
	Prim.jumpPad(map, 5.5, 2, 40, 14, -1.3, -9.3, 0x9dff70) -- Canyon -> Station
	Prim.jumpPad(map, -52, -6, 36, 16, -2.1, -2.8, 0x9dff70) -- SW -> West Rock
	Prim.jumpPad(map, 44, 0, 42, 15, -0.7, -4.4, 0x9dff70) -- SE -> East Mid

	-- Spawns
	for _, off in ipairs({ { 0, 0 }, { 6, 5 }, { -6, 5 }, { 6, -5 }, { -6, -5 } }) do
		Prim.spawn(map, "blue", -75 + off[1], 14.2, off[2])
		Prim.spawn(map, "red", 75 + off[1], 14.2, off[2])
	end
	for _, p in ipairs({
		{ 0, 12.2, -48 }, { -5.5, 2.2, 44 }, { -40, 8.2, -18 }, { 40, 8.2, 18 },
		{ -44, 13.2, -46 }, { 44, 0.2, 46 }, { 52, 8.2, -38 }, { -52, -5.8, 38 },
		{ -8, 9.2, -2 }, { 16, -7.8, 72 }, { -14, 14.2, -68 }, { 0, 17.2, -44 },
	}) do
		Prim.spawn(map, "ffa", p[1], p[2], p[3])
	end

	-- Pickups
	Prim.pk(map, "weapon", 0, 9.2, 4, "zooka")
	Prim.pk(map, "weapon", 0, 12.2, -44, "hyper")
	Prim.pk(map, "weapon", -14, 14.2, -68, "hyper")
	Prim.pk(map, "weapon", -58, 12.2, -8, "scatter")
	Prim.pk(map, "weapon", 58, 11.2, 8, "scatter")
	Prim.pk(map, "weapon", -40, 8.2, -21, "pulsar")
	Prim.pk(map, "weapon", 40, 8.2, 21, "pulsar")
	Prim.pk(map, "weapon", 16, -7.8, 68, "whomper")
	Prim.pk(map, "weapon", -44, 13.2, -42, "sidewinder")
	Prim.pk(map, "weapon", 44, 0.2, 46, "parasite")
	Prim.pk(map, "ammo", 13, -7.8, 72, "whomper")
	Prim.pk(map, "ammo", -40, 13.2, -46, "sidewinder")
	Prim.pk(map, "ammo", 40, 0.2, 49, "parasite")
	Prim.pk(map, "ammo", -3, 9.2, 0.5, "zooka")
	Prim.pk(map, "ammo", 0, 17.2, -44, "hyper")
	Prim.pk(map, "ammo", -48, 4.2, -10, "pulsar")
	Prim.pk(map, "ammo", 48, 4.2, 10, "scatter")
	Prim.pk(map, "health", -75, 14.2, -6)
	Prim.pk(map, "health", 75, 14.2, 6)
	Prim.pk(map, "health", -52, -5.8, 38)
	Prim.pk(map, "health", 52, 8.2, -38)
	Prim.pk(map, "shield", -18, 9.2, 0)
	Prim.pk(map, "speed", 18, 9.2, 0)
	Prim.pk(map, "djump", 8, 9.2, -2)
	Prim.pk(map, "gold", 0, 22.4, 0)
	Prim.pk(map, "silver", 0, 14.5, -7.5)
	Prim.pk(map, "star", 40, 6.2, 60, nil, true)
	Prim.pk(map, "star", 72, 4.2, -62, nil, true)
	Prim.pk(map, "star", -72, -9.8, 62, nil, true)
	Prim.pk(map, "star", 0, -1.8, -78, nil, true)
	Prim.pk(map, "star", 0, -2.8, 44, nil, true)

	-- Waypoints across all asteroid clusters (bots make ballistic low-grav hops!)
	for _, w in ipairs({
		{ -75, 14, 0 }, { -58, 12, -8 }, { -40, 8, -18 }, { -44, 13, -46 },
		{ 75, 14, 0 }, { 58, 11, 8 }, { 40, 8, 18 }, { 44, 0, 46 },
		{ 0, 9, 4 }, { -18, 9, 0 }, { 18, 9, 0 }, { 0, 22, 0 },
		{ 0, 12, -44 }, { -14, 14, -68 }, { 52, 8, -38 }, { 26, 10, -42 },
		{ -5.5, 2, 44 }, { 5.5, 2, 44 }, { 0, -3, 44 }, { -52, -6, 38 }, { -26, -2, 42 }, { 16, -8, 72 },
	}) do
		Prim.wp(map, w[1], w[2], w[3])
	end

	map.podiumAnchor = CFrame.new(0, 9.5 * Prim.S, 0)
	return map
end

return AsteroidBelt
