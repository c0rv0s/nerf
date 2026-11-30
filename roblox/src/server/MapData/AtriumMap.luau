--!strict
-- Grand Atrium Hub — Sunset Conservatory Lobby for Foam Arena Blast
-- Walk through any of the 5 Arena Portals to launch immediately, toggle FFA/TDM
-- on the cyan Mode Pad, check the Hall of Fame Monument, or shoot practice targets!

local Prim = require(script.Parent.MapPrimitives)

local AtriumMap = {}

function AtriumMap.build(parent: Instance): Prim.BuiltMap
	local map = Prim.newMap("atrium", parent, 25, 110)

	-- Courtyard floor split around central glowing fountain basin
	Prim.box(map, -19.5, -0.5, 0, 25, 1, 96, 0x3b425c, Enum.Material.Marble)
	Prim.box(map, 19.5, -0.5, 0, 25, 1, 96, 0x3b425c, Enum.Material.Marble)
	Prim.box(map, 0, -0.5, -26.5, 14, 1, 43, 0x3b425c, Enum.Material.Marble)
	Prim.box(map, 0, -0.5, 26.5, 14, 1, 43, 0x3b425c, Enum.Material.Marble)
	Prim.box(map, 0, -3.5, 0, 16, 1, 14, 0x1e3848, Enum.Material.Slate)

	-- Promenade inlay carpets
	Prim.box(map, 0, 0.04, 24, 10, 0.08, 30, 0x252c46, Enum.Material.SmoothPlastic, { collide = false })
	Prim.box(map, 0, 0.04, -24, 10, 0.08, 30, 0x252c46, Enum.Material.SmoothPlastic, { collide = false })
	for _, x in ipairs({ -5.4, 5.4 }) do
		Prim.box(map, x, 0.06, 24, 0.35, 0.08, 30, 0xffc857, Enum.Material.Neon, { collide = false, shadow = false })
		Prim.box(map, x, 0.06, -24, 0.35, 0.08, 30, 0xffc857, Enum.Material.Neon, { collide = false, shadow = false })
	end

	-- Conservatory Perimeter Walls + Glass Roof Ribs
	Prim.box(map, 0, 6.5, -49.5, 70, 13, 3, 0x224a52, Enum.Material.Brick)
	Prim.box(map, 0, 6.5, 49.5, 70, 13, 3, 0x224a52, Enum.Material.Brick)
	Prim.box(map, -33.5, 6.5, 0, 3, 13, 99, 0x224a52, Enum.Material.Brick)
	Prim.box(map, 33.5, 6.5, 0, 3, 13, 99, 0x224a52, Enum.Material.Brick)

	-- Conservatory arched ribs & glowing skylight trusses
	for _, z in ipairs({ -36, -18, 0, 18, 36 }) do
		Prim.box(map, -31.8, 13, z, 1.4, 26, 1.4, 0x1c313c, Enum.Material.Metal)
		Prim.box(map, 31.8, 13, z, 1.4, 26, 1.4, 0x1c313c, Enum.Material.Metal)
		Prim.box(map, 0, 25.5, z, 65, 1.0, 1.2, 0x264152, Enum.Material.Metal, { collide = false })
	end
	Prim.box(map, 0, 26.5, 0, 66, 0.4, 98, 0xbbe6ff, Enum.Material.Glass, { collide = false, transparency = 0.78, shadow = false })

	-- Central Conservatory Fountain + Neon Water Jet
	Prim.box(map, 0, 0.5, 6, 16, 1.0, 1.8, 0x2a6f75, Enum.Material.Marble)
	Prim.box(map, 0, 0.5, -6, 16, 1.0, 1.8, 0x2a6f75, Enum.Material.Marble)
	Prim.box(map, -8, 0.5, 0, 1.8, 1.0, 10.4, 0x2a6f75, Enum.Material.Marble)
	Prim.box(map, 8, 0.5, 0, 1.8, 1.0, 10.4, 0x2a6f75, Enum.Material.Marble)
	Prim.water(map, 0, 0.65, 0, 14.2, 10.2, 3.0)
	local spire = Prim.cylinder(map, 0, 2.5, 0, 1.4, 4.4, 0xe8d9b8, Enum.Material.Marble, true)
	local orb = Prim.sphere(map, 0, 5.5, 0, 1.15, 0x4ef4ff, Enum.Material.Neon, false, 0.1)
	Prim.light(orb, 0x4ef4ff, 2.5, 55)
	table.insert(map.movers, {
		part = orb,
		update = function(t: number)
			orb.CFrame = CFrame.new(0, (5.5 + math.sin(t * 2.2) * 0.45) * Prim.S, 0) * CFrame.Angles(0, t * 1.4, 0)
		end,
	})
	Prim.light(spire, 0xffd27a, 1.2, 48)

	-- Planter beds with decorative emerald palms
	for _, bx in ipairs({ -16, 16 }) do
		for _, bz in ipairs({ -22, 22 }) do
			Prim.box(map, bx, 0.45, bz, 5.2, 0.9, 5.2, 0x30585e, Enum.Material.Brick)
			Prim.box(map, bx, 0.92, bz, 4.4, 0.15, 4.4, 0x3b7a38, Enum.Material.Grass)
			Prim.cylinder(map, bx, 3.2, bz, 0.55, 4.6, 0x6e4b30, Enum.Material.WoodPlanks, true)
			Prim.sphere(map, bx, 5.9, bz, 2.3, 0x3da84c, Enum.Material.Grass, false)
		end
	end

	-- Hero Wordmark above North Hall of Fame
	Prim.sign(map, 0, 18.5, -47.2, 34, 7.2, math.rad(180), 0x161233, 0xffc842, "FOAM ARENA BLAST", "WALK THROUGH ANY PORTAL TO BATTLE")

	-- North Wall: Live Hall of Fame 3D Monument Board!
	local hallBoard = Prim.box(map, 0, 6.2, -47.2, 22, 10.5, 0.6, 0x11152c, Enum.Material.SmoothPlastic, {
		name = "HallOfFameBoard",
	})
	Prim.box(map, 0, 11.6, -47.0, 22.8, 0.45, 0.7, 0xffd45a, Enum.Material.Neon, { collide = false })
	Prim.box(map, 0, 0.8, -47.0, 22.8, 0.45, 0.7, 0xffd45a, Enum.Material.Neon, { collide = false })
	Prim.light(hallBoard, 0xffd45a, 1.8, 45)
	map.hallBoardPart = hallBoard

	-- 5 Glowing Arena Portals along West & East Conservatory Walls
	local portalDefs = {
		{ id = "arena", name = "BLAST COMPLEX", sub = "INDOOR LABYRINTH • LAVA • SUBWAY", color = 0xe88630, wall = "e", off = 28 },
		{ id = "canopy", name = "CANOPY", sub = "GIANT TREES • CROWN AT 30M", color = 0x52d672, wall = "e", off = 0 },
		{ id = "city", name = "NEON HEIGHTS", sub = "SYNTHWAVE SKYLINE • LIFTS • MONORAIL", color = 0xff40a8, wall = "e", off = -28 },
		{ id = "fortress", name = "FORTRESS FALLS", sub = "ROYAL CANAL • BRIDGES • GOLD KEEP", color = 0x8e6eff, wall = "w", off = 18 },
		{ id = "asteroids", name = "ASTEROID BELT", sub = "LOW GRAVITY SPACE • JUMP PADS", color = 0x48d2ff, wall = "w", off = -18 },
	}

	for _, pd in ipairs(portalDefs) do
		local isEast = pd.wall == "e"
		local sgn = if isEast then 1 else -1
		local px = sgn * 31.0
		local pz = pd.off
		local rotY = if isEast then math.rad(90) else math.rad(-90)

		-- Brick gate pillars + arch header
		Prim.box(map, px, 4.0, pz - 4.2, 2.0, 8.0, 1.6, 0x2b364f, Enum.Material.Brick)
		Prim.box(map, px, 4.0, pz + 4.2, 2.0, 8.0, 1.6, 0x2b364f, Enum.Material.Brick)
		Prim.box(map, px, 8.4, pz, 2.2, 1.4, 10.0, 0x2b364f, Enum.Material.Brick)

		-- Shimmering portal curtain
		local gate = Prim.box(map, px + sgn * 0.1, 3.8, pz, 0.45, 7.2, 6.8, pd.color, Enum.Material.Neon, {
			collide = false,
			transparency = 0.28,
			shadow = false,
			name = "Portal_" .. pd.id,
		})
		Prim.light(gate, pd.color, 2.5, 40)

		-- Marquee sign above gate facing inward
		Prim.sign(map, px - sgn * 1.1, 11.4, pz, 11.2, 3.6, rotY, 0x14172b, pd.color, pd.name, pd.sub)

		table.insert(map.portals, {
			pos = Prim.v(px - sgn * 0.6, 2.0, pz),
			radius = 3.8 * Prim.S,
			target = pd.id,
			label = pd.name,
		})
	end

	-- Mode Selector Pad beside spawn (toggle FREE-FOR-ALL / TEAM DEATHMATCH)
	Prim.box(map, 11, 0.35, 36, 4.4, 0.7, 4.4, 0x265e7e, Enum.Material.Metal)
	local modeGlow = Prim.box(map, 11, 0.76, 36, 3.4, 0.14, 3.4, 0x30e0ff, Enum.Material.Neon, {
		collide = false,
		shadow = false,
	})
	Prim.light(modeGlow, 0x30e0ff, 1.8, 28)
	local _, modeLbl = Prim.sign(map, 11, 4.0, 33.4, 9.5, 2.6, math.rad(180), 0x131b2e, 0x30e0ff, "MODE: FREE-FOR-ALL", "STEP ON PAD TO SWITCH")
	map.modeSignLabel = modeLbl
	table.insert(map.portals, {
		pos = Prim.v(11, 1.0, 36),
		radius = 2.6 * Prim.S,
		target = "mode",
		label = "MODE TOGGLE",
	})

	-- Quick Controls Board left of spawn
	Prim.sign(map, -12, 4.4, 36, 11.0, 4.6, math.rad(160), 0x161430, 0xff9e3d, "CONTROLS: LMB FIRE • 1-8 WEAPONS", "TAB SCOREBOARD • COLLECT POINT ORBS TO WIN!")

	-- Moving Practice Targets above the Fountain (shoot while waiting!)
	for i, spec in ipairs({
		{ y = 9.5, z = -14, amp = 10, spd = 1.1, phase = 0, col = 0xff4b78 },
		{ y = 12.5, z = 0, amp = 14, spd = 1.45, phase = 2.1, col = 0x38e8ff },
		{ y = 9.5, z = 14, amp = 10, spd = 1.25, phase = 4.2, col = 0xffd23c },
	}) do
		local tPart = Prim.cylinder(map, 0, spec.y, spec.z, 1.65, 0.4, spec.col, Enum.Material.Neon, true)
		tPart.Name = "PracticeTarget_" .. tostring(i)
		tPart:SetAttribute("PracticeTarget", true)
		tPart:SetAttribute("TargetPoints", 100)
		local baseCF = CFrame.new(0, spec.y * Prim.S, spec.z * Prim.S) * CFrame.Angles(0, math.rad(90), 0)
		tPart.CFrame = baseCF
		table.insert(map.targets, {
			part = tPart,
			baseCF = baseCF,
			ampX = spec.amp * Prim.S,
			speed = spec.spd,
			phase = spec.phase,
			points = 100,
		})
	end

	-- Atrium Jump Pad behind fountain for fun verticality
	Prim.jumpPad(map, 0, 0, -14, 24, 0, 0, 0xffd23c, true)

	-- Atrium spawns
	Prim.spawn(map, "ffa", 0, 0.2, 40)
	Prim.spawn(map, "ffa", -4, 0.2, 41)
	Prim.spawn(map, "ffa", 4, 0.2, 41)
	Prim.spawn(map, "blue", -4, 0.2, 40)
	Prim.spawn(map, "red", 4, 0.2, 40)

	map.podiumAnchor = CFrame.new(0, 1.5, -24 * Prim.S)

	return map
end

return AtriumMap
