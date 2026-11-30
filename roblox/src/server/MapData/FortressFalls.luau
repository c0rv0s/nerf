--!strict
-- Arena 2: FORTRESS FALLS — Royal Canal Fortress
-- Walled Courtyard split by a glowing canal trench, 3 bridges, sniper corner towers,
-- perimeter battlements, roofed SW shotgun sluice, central waterfall perch & Gold Medal Keep!

local Prim = require(script.Parent.MapPrimitives)

local FortressFalls = {}

function FortressFalls.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("fortress", parent, 25, 110)

	local F = {
		grass = 0x3b8648,
		sandstone = 0xc9b48a,
		royalPurple = 0x5c2dc8,
		royalShadow = 0x362468,
		cyanStone = 0x3298b8,
		gold = 0xffc136,
		deck = 0x6f5a8c,
		crate = 0xb0763a,
	}

	-- North & South Courtyards split by East-West Canal Trench (Z = -6..+6)
	Prim.box(map, 0, -0.5, -28, 156, 1, 44, F.grass, Enum.Material.Grass)
	Prim.box(map, 0, -0.5, 28, 156, 1, 44, F.grass, Enum.Material.Grass)
	-- Sunken Canal Floor (top Y = -4) + shimmering water
	Prim.box(map, 0, -4.5, 0, 156, 1, 14, 0x26485c, Enum.Material.Cobblestone)
	Prim.water(map, 0, -3.55, 0, 154, 12, 1.0)
	-- Canal end ramps up to courtyard
	Prim.ramp(map, "x", -75, -63, -5, 5, 0, -4, F.sandstone, Enum.Material.Cobblestone)
	Prim.ramp(map, "x", 63, 75, -5, 5, -4, 0, F.sandstone, Enum.Material.Cobblestone)

	-- 3 Royal Bridges across the Canal
	for _, bx in ipairs({ -44, 0, 44 }) do
		local bw = if bx == 0 then 12 else 8
		Prim.box(map, bx, -0.25, 0, bw, 0.7, 13.5, F.sandstone, Enum.Material.Cobblestone)
		Prim.box(map, bx - bw * 0.48, 0.55, 0, 0.5, 0.9, 13.5, F.royalPurple, Enum.Material.Brick)
		Prim.box(map, bx + bw * 0.48, 0.55, 0, 0.5, 0.9, 13.5, F.royalPurple, Enum.Material.Brick)
	end

	-- Outer Fortress Walls + Walkable Perimeter Battlements (top Y = 5.2)
	Prim.box(map, 0, 4.5, -49, 160, 11, 2.5, F.sandstone, Enum.Material.Cobblestone)
	Prim.box(map, 0, 4.5, 49, 160, 11, 2.5, F.sandstone, Enum.Material.Cobblestone)
	Prim.box(map, -79, 4.5, 0, 2.5, 11, 100, F.sandstone, Enum.Material.Cobblestone)
	Prim.box(map, 79, 4.5, 0, 2.5, 11, 100, F.sandstone, Enum.Material.Cobblestone)

	-- North & South Battlement Walkways (top Y = 5.2)
	Prim.box(map, 0, 4.9, 44.5, 148, 0.6, 6.5, F.deck, Enum.Material.Cobblestone)
	Prim.box(map, 0, 4.9, -44.5, 148, 0.6, 6.5, F.deck, Enum.Material.Cobblestone)
	-- Ramps up to battlements
	Prim.ramp(map, "x", -62, -46, 41.5, 47.5, 0, 5.2, F.sandstone, Enum.Material.Cobblestone)
	Prim.ramp(map, "x", 46, 62, -47.5, -41.5, 5.2, 0, F.sandstone, Enum.Material.Cobblestone)

	-- Corner Sniper Towers (NE & SW, top Y = 8.0) with ramp access
	for _, tw in ipairs({ { 64, 38, 1 }, { -64, -38, -1 } }) do
		local tx, tz, sgn = tw[1], tw[2], tw[3]
		Prim.box(map, tx, 4.0, tz, 14, 8, 14, F.royalShadow, Enum.Material.Brick)
		Prim.box(map, tx, 8.2, tz, 14.6, 0.4, 14.6, F.gold, Enum.Material.Neon, { collide = false, shadow = false })
		Prim.ramp(map, "x", tx - sgn * 19, tx - sgn * 7, tz - 2.5, tz + 2.5, if sgn == 1 then 0 else 8, if sgn == 1 then 8 else 0, F.sandstone, Enum.Material.Cobblestone)
	end

	-- Central Royal Keep (North Courtyard, Z = 26) — hides the Gold Medal inside + rear passage!
	Prim.box(map, -9, 4.0, 26, 1.5, 8, 16, F.royalPurple, Enum.Material.Brick)
	Prim.box(map, 9, 4.0, 26, 1.5, 8, 16, F.royalPurple, Enum.Material.Brick)
	-- Front & rear doorways into the Keep
	Prim.box(map, -6, 4.0, 18.5, 6, 8, 1.5, F.royalPurple, Enum.Material.Brick)
	Prim.box(map, 6, 4.0, 18.5, 6, 8, 1.5, F.royalPurple, Enum.Material.Brick)
	Prim.box(map, -6, 4.0, 33.5, 6, 8, 1.5, F.royalPurple, Enum.Material.Brick)
	Prim.box(map, 6, 4.0, 33.5, 6, 8, 1.5, F.royalPurple, Enum.Material.Brick)
	-- Keep Roof Deck (Y = 8.0) + Ramp from West
	Prim.box(map, 0, 8.0, 26, 20, 0.8, 17, F.deck, Enum.Material.Cobblestone)
	Prim.ramp(map, "x", -24, -10, 23, 29, 0, 8.0, F.sandstone, Enum.Material.Cobblestone)
	local keepLight = Prim.box(map, 0, 7.3, 26, 4, 0.3, 4, F.gold, Enum.Material.Neon, { collide = false, shadow = false })
	Prim.light(keepLight, F.gold, 2.5, 42)

	-- Central Waterfall Spire + High Sniper Perch (Y = 19.2) & South Sniper Perch (Y = 12.8)
	local falls = Prim.box(map, 0, 9.5, 0, 4.5, 19, 4.5, 0x32d6ff, Enum.Material.Neon, { collide = false, transparency = 0.25, shadow = false })
	Prim.light(falls, 0x32d6ff, 2.0, 50)
	Prim.box(map, 0, 19.0, 0, 9, 0.8, 9, F.gold, Enum.Material.Metal)
	Prim.box(map, 0, 12.6, -16, 10, 0.8, 8, F.cyanStone, Enum.Material.Metal)

	-- Jump Pads up to Keep, South Perch & High Waterfall Platform
	Prim.jumpPad(map, -39, 0, 30, 24, 6.4, 0, 0x9dff70)
	Prim.jumpPad(map, 0, 8.4, 19, 28, 0, -5.8, 0xffd23c) -- Keep roof -> High Waterfall Perch
	Prim.jumpPad(map, 0, 0, -28, 25, 0, 4.6, 0x35cce6) -- South Courtyard -> South Sniper Perch

	-- Roofed SW Shotgun Sluice
	Prim.box(map, -52.5, 3.6, -30.5, 13, 0.7, 6, F.royalShadow, Enum.Material.Metal)
	Prim.box(map, -52.5, 1.9, -33.25, 13, 3.8, 0.5, F.cyanStone, Enum.Material.Brick)
	Prim.box(map, -52.5, 1.9, -27.75, 13, 3.8, 0.5, F.cyanStone, Enum.Material.Brick)

	-- Courtyard Cover Crates & Neon Arena Barriers
	for _, c in ipairs({
		{ -24, 30 }, { -21.5, 30 }, { 24, -30 }, { 21.5, -30 },
		{ -54, -25 }, { 52, 28 }, { -14, -20 }, { 14, 20 }, { -40, 16 }, { 40, -16 },
	}) do
		Prim.box(map, c[1], 1.2, c[2], 2.4, 2.4, 2.4, F.crate, Enum.Material.WoodPlanks)
	end
	Prim.box(map, -31, 1.1, -13, 7, 2.2, 1.8, 0x43dcff, Enum.Material.SmoothPlastic)
	Prim.box(map, -23.5, 1.5, -10.5, 4.5, 3.0, 2.0, F.gold, Enum.Material.SmoothPlastic)
	Prim.box(map, 26, 1.2, 11, 9, 2.4, 1.8, 0xff6438, Enum.Material.SmoothPlastic)

	-- Spawns
	for _, dz in ipairs({ -30, -20, 14, 24, 34 }) do
		Prim.spawn(map, "blue", -72, 0.1, dz)
		Prim.spawn(map, "red", 72, 0.1, dz)
	end
	for _, p in ipairs({
		{ -60, 30 }, { 60, -30 }, { -60, -30 }, { 60, 30 }, { 0, -38 }, { 0, 40 },
		{ -30, -38 }, { 30, 38 }, { -40, 0 }, { 40, 0 }, { -72, 8 }, { 72, 8 },
	}) do
		Prim.spawn(map, "ffa", p[1], 0.1, p[2])
	end

	-- Pickups
	Prim.pk(map, "weapon", 64, 8.4, 38, "hyper")
	Prim.pk(map, "weapon", -64, 8.4, -38, "pulsar")
	Prim.pk(map, "weapon", 0, 19.6, 0, "hyper")
	Prim.pk(map, "weapon", 40, -3.6, 0, "zooka")
	Prim.pk(map, "weapon", -52.5, 0.2, -30.5, "scatter")
	Prim.pk(map, "weapon", 48, 0.2, 30, "scatter")
	Prim.pk(map, "weapon", 4, 0.2, 26, "sidewinder")
	Prim.pk(map, "weapon", -40, 5.4, 44.5, "whomper")
	Prim.pk(map, "weapon", 0, 8.5, 29, "parasite")
	Prim.pk(map, "ammo", -4, 0.2, 26, "sidewinder")
	Prim.pk(map, "ammo", -48, 5.4, 44.5, "whomper")
	Prim.pk(map, "ammo", 4, 8.5, 29, "parasite")
	Prim.pk(map, "ammo", 64, 8.4, 34, "hyper")
	Prim.pk(map, "ammo", -64, 8.4, -34, "pulsar")
	Prim.pk(map, "ammo", 34, -3.6, 0, "zooka")
	Prim.pk(map, "ammo", -28, 0.2, -14, "scatter")
	Prim.pk(map, "ammo", 28, 0.2, 14, "pulsar")
	Prim.pk(map, "health", 0, 0.2, -34)
	Prim.pk(map, "health", -40, 0.2, 30)
	Prim.pk(map, "health", 40, 0.2, -30)
	Prim.pk(map, "health", 0, -3.6, -4)
	Prim.pk(map, "health", 30, 5.4, 44.5)
	Prim.pk(map, "shield", 0, 0.6, 0)
	Prim.pk(map, "speed", -30, 0.2, 0)
	Prim.pk(map, "djump", 30, 0.2, 30)
	Prim.pk(map, "gold", 0, 0.2, 26)
	Prim.pk(map, "silver", 0, -3.6, 4)
	Prim.pk(map, "star", 8, 8.5, 32, nil, true)
	Prim.pk(map, "star", 71, 0.2, 0, nil, true)
	Prim.pk(map, "star", -68, 5.4, 44.5, nil, true)
	Prim.pk(map, "star", 0, 13.2, -16, nil, true)
	Prim.pk(map, "star", 0, 0.2, 38, nil, true)

	-- Waypoints
	for _, w in ipairs({
		{ -66, 0, -24 }, { -44, 0, -18 }, { -20, 0, -24 }, { 0, 0, -28 }, { 20, 0, -24 }, { 44, 0, -18 }, { 66, 0, -24 },
		{ -44, 0, 0 }, { 0, 0, 0 }, { 44, 0, 0 }, { -34, -4, 0 }, { 0, -4, 0 }, { 34, -4, 0 },
		{ -66, 0, 24 }, { -44, 0, 18 }, { -20, 0, 24 }, { 0, 0, 26 }, { 20, 0, 24 }, { 44, 0, 18 }, { 66, 0, 24 },
		{ -52.5, 0, -30.5 }, { 0, 8.4, 26 }, { 0, 13, -16 }, { 0, 19.4, 0 },
		{ -40, 5.2, 44.5 }, { 0, 5.2, 44.5 }, { 40, 5.2, 44.5 },
		{ 64, 8, 38 }, { -64, 8, -38 },
	}) do
		Prim.wp(map, w[1], w[2], w[3])
	end

	map.podiumAnchor = CFrame.new(0, 8.8 * Prim.S, 26 * Prim.S)
	return map
end

return FortressFalls
