-- Run on a local place with Roblox Studio -task RunScript.
print("FOAM_SMOKE_BEGIN", game.Name)
local root = game:GetService("ServerScriptService")
local catalog = require(game:GetService("ReplicatedStorage").Shared.MapCatalog)
local loader = require(root.MapData.MapLoader)
local physics = require(game:GetService("ReplicatedStorage").Shared.ArenaPhysics)
local pickups = require(root.PickupService)
local bots = require(root.BotService)
local projectile = require(root.ProjectileService)
local events = require(root.ArenaEvents)
local weapons = require(game:GetService("ReplicatedStorage").Shared.Weapons)
assert(#weapons.ORDER == 11)
local failures = {}
local maps = {"atrium", "hall"}
for _, id in ipairs(catalog.ARENA_IDS) do table.insert(maps, id) end
for _, id in ipairs(maps) do
	local okay, failure = pcall(function()
		local map = loader.load(id)
		local count = #map.folder:GetDescendants()
		assert(count > 50 and #map.spawns.ffa > 0)
		if not catalog.get(id).isHub then assert(#map.pickups > 10 and #map.waypoints > 15) end
		for _, p in ipairs(map.pickups) do if p.weapon then assert(weapons.DEFS[p.weapon], p.weapon) end end
		for i = 0, 130 do
			loader.step(map.started + i + 0.53, map.spawns.ffa, 1/30)
		end
		local rp = RaycastParams.new()
		rp.FilterType = Enum.RaycastFilterType.Include
		rp.FilterDescendantsInstances = {map.folder}
		local supported = 0
		for _, sp in ipairs(map.spawns.ffa) do
			local up = if id == "prism" then physics.prismUp(sp) else Vector3.yAxis
			if workspace:Raycast(sp + up * 7, -up * 25, rp) or physics.water(map.layout, sp) then
				supported += 1
			else
				print("FOAM_SPAWN_REVIEW", id, sp)
			end
		end
		assert(supported == #map.spawns.ffa, "Unsupported spawn after Roblox geometry conversion")
		if not catalog.get(id).isHub then
			pickups.initForMap(map)
			assert(#pickups.getAllActive() == #map.pickups)
			pickups.update(os.clock())
			if map.layout.cometField or map.layout.meteorShower or id == "tidebreaker" then
				for time = 0, 150 do
					events.step(map, map.started + time, 1/30, {}, function() end)
				end
				assert(map.layout.eventState and map.layout.eventState.nextAt > map.started + 100)
			end
			bots.spawnBots(2, "ffa", map, 0, 0)
			for i = 1, 30 do
				bots.step(1/30, os.clock(), map, {}, function() return map.spawns.ffa[1] end, function() end, function() return false end)
			end
			bots.clear()
			pickups.clear()
		end
		print("FOAM_MAP_OK", id, count, supported, #map.spawns.ffa, #map.tracks)
	end)
	if not okay then
		table.insert(failures, id .. ": " .. tostring(failure))
	end
end

assert(#failures == 0, table.concat(failures, "\n"))
loader.load("prism")
local hit = {}
local targets = {}
local base = Vector3.new(14, 8, 0)
for index, coordinate in ipairs({Vector3.new(10,0,0),Vector3.new(10,0,8),Vector3.new(10,0,16)}) do
	local target = Instance.new("Part", workspace)
	target.Size = Vector3.new(2, 4, 2)
	target.Anchored = true
	target.Position = base + coordinate
	target:SetAttribute("BotId", "test" .. index)
	table.insert(targets, { id = "test" .. index, team = "foe", alive = true, pos = target.Position })
end
projectile.configure(function(_, id, damage, weapon)
	table.insert(hit, { id, damage, weapon })
end, function() return targets end, function() end)
local shooter = { id = "tester", name = "Tester", team = "test", isHuman = false, damageMult = 1 }
projectile.fire(shooter, "thunderbolt", base, Vector3.xAxis)
for _ = 1, 12 do projectile.step(1 / 60) end
assert(#hit == 3 and hit[1][2] == 46 and hit[2][2] == 27, "Thunderbolt must hit and chain")
print("FOAM_WEAPON_OK", "thunderbolt", #hit)
table.clear(hit)
projectile.clear()
projectile.fire(shooter, "refractor", base, Vector3.xAxis)
for _ = 1, 100 do projectile.step(1 / 60) end
assert(#hit >= 3 and hit[1][2] == 22, "Refractor must damage repeatedly")
print("FOAM_WEAPON_OK", "refractor", #hit)
projectile.clear()
table.clear(hit)
local floor = Instance.new("Part")
floor.Anchored = true
floor.Size = Vector3.new(80, 1, 80)
floor.Position = Vector3.new(0, 40, 0)
floor.Parent = workspace
table.clear(targets)
table.insert(targets, { id = "splash", team = "foe", alive = true, pos = Vector3.new(0, 43, 0) })
projectile.fire(shooter, "loophole", Vector3.new(0, 45, 0), -Vector3.yAxis)
for _ = 1, 180 do projectile.step(1 / 60) end
assert(#hit == 0, "Loophole exploded before its fuse")
for _ = 1, 310 do projectile.step(1 / 60) end
assert(#hit == 1 and hit[1][2] > 0, "Loophole should bounce and explode when its fuse expires")
print("FOAM_WEAPON_OK", "loophole", #hit)
floor:Destroy()
assert(physics.prismUp(Vector3.new(70,70,0)) == -Vector3.xAxis)
assert(physics.prismUp(Vector3.new(0,140,0), Vector3.yAxis) == -Vector3.yAxis)
local distance, factor = physics.bloomBoundary(Vector3.new(22,1,0), -Vector3.xAxis, 4)
assert(distance == 1 and factor > 5)
print("FOAM_PHYSICS_OK", "prism", "bloom")
local canRun, runError = pcall(function()
	game:GetService("RunService"):Run()
	task.wait(2)
	assert(workspace:GetAttribute("ArenaId") == "atrium", "GameServer did not enter Atrium")
end)
assert(canRun, runError)
print("FOAM_SERVER_BOOT_OK")
print("FOAM_SMOKE_DONE")

