--!strict
-- Arena 4: CANOPY — Giant Redwood Forest Village
-- Lush forest floor with winding emerald river, 4 towering corner giant trees
-- with branch decks at +10m and +20m, treetop bridges, central Great Tree
-- climbing via jump-pad chain to the Golden Council Crown at +30m!

local Prim = require(script.Parent.MapPrimitives)

local CanopyMap = {}

local function addTreeCrown(map: Prim.BuiltMap, x: number, y: number, z: number, r: number, autumn: boolean?)
	local c1 = if autumn then 0xd4782e else 0x2e7d34
	local c2 = if autumn then 0xe8a038 else 0x3f9642
	Prim.sphere(map, x, y, z, r, c1, Enum.Material.Grass, false)
	Prim.sphere(map, x + r * 0.45, y - 2, z + r * 0.3, r * 0.72, c2, Enum.Material.Grass, false)
	Prim.sphere(map, x - r * 0.45, y - 2, z - r * 0.3, r * 0.72, c2, Enum.Material.Grass, false)
end

function CanopyMap.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("canopy", parent, 25, 110)

	local bark = 0x6b472b
	local wood = 0x997045
	local rail = 0x725030
	local hedge = 0x2d6b32

	-- Forest meadow floor + perimeter hedge/cliff enclosure
	Prim.box(map, 0, -0.5, 0, 160, 1, 160, 0x3b7a38, Enum.Material.Grass)
	-- Winding decorative river channel across forest floor
	Prim.water(map, 0, -0.02, -6, 152, 7.5, 0.8)
	-- Forest boundary walls
	Prim.box(map, 0, 7, -80, 162, 16, 2.5, hedge, Enum.Material.Grass)
	Prim.box(map, 0, 7, 80, 162, 16, 2.5, hedge, Enum.Material.Grass)
	Prim.box(map, -80, 7, 0, 2.5, 16, 162, hedge, Enum.Material.Grass)
	Prim.box(map, 80, 7, 0, 2.5, 16, 162, hedge, Enum.Material.Grass)

	-- 4 Corner Giant Redwood Trees at (+-45, +-45) with circular branch decks at +10m & +20m!
	local corners = {
		{ -45, -45, false },
		{ 45, -45, false },
		{ -45, 45, false },
		{ 45, 45, true }, -- One golden autumn tree!
	}
	for _, ct in ipairs(corners) do
		local tx, tz, autumn = ct[1], ct[2], ct[3]
		-- Massive trunk
		Prim.cylinder(map, tx, 22, tz, 4.4, 44, bark, Enum.Material.WoodPlanks, true)
		-- Level 10m deck
		Prim.cylinder(map, tx, 9.75, tz, 12.5, 0.7, wood, Enum.Material.WoodPlanks, true)
		-- Level 20m deck
		Prim.cylinder(map, tx, 19.75, tz, 10.5, 0.7, wood, Enum.Material.WoodPlanks, true)
		-- Lush foliage canopy overhead
		addTreeCrown(map, tx, 45.5, tz, 14, autumn)
	end

	-- Great Center Tree (0, 0): hollowed ground shelter (Silver Medal inside!), decks at 8m, 16m, 24m & Golden Crown at 30m!
	for _, ang in ipairs({ 0, 90, 180, 270 }) do
		local rad = math.rad(ang + 45)
		Prim.box(map, math.cos(rad) * 5.2, 4.0, math.sin(rad) * 5.2, 2.8, 8.2, 2.8, bark, Enum.Material.WoodPlanks)
	end
	Prim.cylinder(map, 0, 29, 0, 3.8, 42, bark, Enum.Material.WoodPlanks, true)
	-- Tiered circular platforms climbing the Great Tree
	Prim.cylinder(map, 0, 8.0, 0, 14.5, 0.8, wood, Enum.Material.WoodPlanks, true)
	Prim.cylinder(map, 0, 16.0, 0, 12.0, 0.8, wood, Enum.Material.WoodPlanks, true)
	Prim.cylinder(map, 0, 24.0, 0, 10.0, 0.8, wood, Enum.Material.WoodPlanks, true)
	-- Golden Council Crown Platform at +30m!
	local crown = Prim.cylinder(map, 0, 29.8, 0, 10.5, 0.9, 0xe8b63a, Enum.Material.Metal, true)
	Prim.cylinder(map, 0, 30.3, 0, 10.8, 0.16, 0xffe45e, Enum.Material.Neon, false)
	Prim.light(crown, 0xffd23c, 2.5, 55)
	addTreeCrown(map, 0, 50.5, 0, 16.5, false)

	-- Ground-to-Center-Tree Ramps (East & West)
	Prim.ramp(map, "x", -34, -14, -3, 3, 0, 8.0, wood, Enum.Material.WoodPlanks)
	Prim.ramp(map, "x", 14, 34, -3, 3, 8.0, 0, wood, Enum.Material.WoodPlanks)

	-- Spiral Tree Ramps climbing Center Tree (8 -> 16 -> 24 -> 30)
	Prim.ramp(map, "z", 9.5, 14.5, -9.5, 9.5, 8.0, 16.0, wood, Enum.Material.WoodPlanks)
	Prim.ramp(map, "z", -14.5, -9.5, -9.5, 9.5, 24.0, 16.0, wood, Enum.Material.WoodPlanks)
	Prim.ramp(map, "x", -9.5, 9.5, -15, -10.5, 24.0, 30.0, wood, Enum.Material.WoodPlanks)

	-- Suspension Treetop Bridges linking the 4 Corner Trees at +10m and +20m!
	Prim.box(map, 0, 9.75, -45, 74, 0.6, 5.2, wood, Enum.Material.WoodPlanks)
	Prim.box(map, 0, 9.75, 45, 74, 0.6, 5.2, wood, Enum.Material.WoodPlanks)
	Prim.box(map, -45, 19.75, 0, 5.2, 0.6, 74, wood, Enum.Material.WoodPlanks)
	Prim.box(map, 45, 19.75, 0, 5.2, 0.6, 74, wood, Enum.Material.WoodPlanks)
	-- Cross bridge from NW 20m deck up to Center Crown (30m)
	Prim.ramp(map, "x", -38, -10, -10, -5, 20.0, 30.0, wood, Enum.Material.WoodPlanks)

	-- Ranger Hut (SE) + Fallen Hollow Log (NW) + Hedge cover
	Prim.box(map, 26, 2.2, 16, 8, 4.4, 8, rail, Enum.Material.WoodPlanks)
	Prim.box(map, -27, 1.4, -24, 14, 2.8, 3.2, bark, Enum.Material.WoodPlanks)
	for _, h in ipairs({ { -24, 25 }, { 24, -25 }, { -58, 0 }, { 58, 0 } }) do
		Prim.box(map, h[1], 1.8, h[2], 12, 3.6, 2.2, hedge, Enum.Material.Grass)
	end

	-- Jump Pads: ground -> 4 corner decks + Center Tree launch straight to the Golden Crown!
	Prim.jumpPad(map, -30, 0, -30, 24, -11.5, -11.5, 0x9dff70)
	Prim.jumpPad(map, 30, 0, -30, 24, 11.5, -11.5, 0x9dff70)
	Prim.jumpPad(map, -30, 0, 30, 24, -11.5, 11.5, 0x9dff70)
	Prim.jumpPad(map, 30, 0, 30, 24, 11.5, 11.5, 0x9dff70)
	Prim.jumpPad(map, 0, 8.4, 12, 37, 0, -5.5, 0xffd23c) -- 8m -> Golden Crown (30m)
	Prim.jumpPad(map, 10, 16.4, 0, 22, -6.5, 0, 0xffd23c) -- 16m -> 24m deck

	-- Spawns
	for _, dz in ipairs({ 25, 35, 45, 55, 65 }) do
		Prim.spawn(map, "blue", -70, 0.1, dz)
		Prim.spawn(map, "red", 70, 0.1, -dz)
	end
	for _, p in ipairs({
		{ -35, 10.2, -40 }, { 35, 10.2, 40 }, { 0, 8.5, -7 }, { -68, 0.1, 25 }, { 68, 0.1, -25 },
		{ -40, 20.2, 40 }, { 40, 20.2, -40 }, { 8, 10.2, 45 }, { -8, 10.2, -45 },
		{ -34, 0.1, -24 }, { 34, 0.1, -24 }, { -34, 0.1, 24 }, { 34, 0.1, 24 },
	}) do
		Prim.spawn(map, "ffa", p[1], p[2], p[3])
	end

	-- Pickups
	Prim.pk(map, "shield", 38, 10.3, 38)
	Prim.pk(map, "speed", 20, 0.2, 42)
	Prim.pk(map, "djump", 55, 0.2, -20)
	Prim.pk(map, "gold", 5, 30.4, 0) -- Golden Council Crown!
	Prim.pk(map, "silver", 0, 0.2, 0) -- Inside Great Tree base!
	Prim.pk(map, "health", 0, 16.5, 6)
	Prim.pk(map, "weapon", 38, 20.3, 38, "whomper")
	Prim.pk(map, "weapon", 0, 0.2, -20, "sidewinder")
	Prim.pk(map, "weapon", -38, 20.3, -38, "hyper")
	Prim.pk(map, "weapon", 30, 0.2, 24, "zooka")
	Prim.pk(map, "weapon", -25, 0.2, 25, "scatter")
	Prim.pk(map, "weapon", 25, 0.2, -25, "pulsar")
	Prim.pk(map, "weapon", -22, 5.2, 0, "parasite")
	Prim.pk(map, "ammo", 38, 20.3, 44, "whomper")
	Prim.pk(map, "ammo", 0, 0.2, -26, "sidewinder")
	Prim.pk(map, "ammo", -38, 20.3, -44, "hyper")
	Prim.pk(map, "ammo", 0, 10.3, -45, "zooka")
	Prim.pk(map, "ammo", 0, 10.3, 45, "scatter")
	Prim.pk(map, "ammo", -38, 10.3, 38, "pulsar")
	Prim.pk(map, "health", -60, 0.2, -60)
	Prim.pk(map, "health", 60, 0.2, 60)
	Prim.pk(map, "health", 0, 8.5, 8)
	Prim.pk(map, "health", 38, 10.3, -38)
	Prim.pk(map, "health", -38, 10.3, -38)
	Prim.pk(map, "star", -45, 0.2, -55, nil, true)
	Prim.pk(map, "star", 0, 0.2, 9, nil, true)
	Prim.pk(map, "star", 45, 20.3, 0, nil, true)
	Prim.pk(map, "star", -45, 20.3, 0, nil, true)

	-- Waypoints (ground + 10m bridges + 20m bridges + Great Tree tiers + Crown)
	for _, w in ipairs({
		{ -62, 0, -45 }, { -62, 0, 0 }, { -62, 0, 45 },
		{ 62, 0, -45 }, { 62, 0, 0 }, { 62, 0, 45 },
		{ -30, 0, -30 }, { 30, 0, -30 }, { -30, 0, 30 }, { 30, 0, 30 },
		{ 0, 0, -24 }, { 0, 0, 24 }, { 0, 0, 0 },
		{ -24, 4, 0 }, { 24, 4, 0 }, { 0, 8.4, 8 }, { 0, 8.4, -8 },
		{ 0, 16.4, 8 }, { 0, 24.4, -7 }, { 0, 30.3, 0 },
		{ -38, 10, -38 }, { 0, 10, -45 }, { 38, 10, -38 },
		{ -38, 10, 38 }, { 0, 10, 45 }, { 38, 10, 38 },
		{ -38, 20, -38 }, { -45, 20, 0 }, { -38, 20, 38 },
		{ 38, 20, -38 }, { 45, 20, 0 }, { 38, 20, 38 },
	}) do
		Prim.wp(map, w[1], w[2], w[3])
	end

	map.podiumAnchor = CFrame.new(0, 30.5 * Prim.S, 0)
	return map
end

return CanopyMap
