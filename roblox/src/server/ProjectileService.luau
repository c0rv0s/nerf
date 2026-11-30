--!strict
-- Server simulation for foam projectiles, beams, and practice targets.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Constants = require(ReplicatedStorage.Shared.Constants)
local Weapons = require(ReplicatedStorage.Shared.Weapons)
local CombatRules = require(ReplicatedStorage.Shared.CombatRules)
local Remotes = require(script.Parent.Remotes)
local MapLoader = require(script.Parent.MapData.MapLoader)
local Physics = require(ReplicatedStorage.Shared.ArenaPhysics)

export type ShooterInfo = {
	id: string, -- "p_<userId>" or "bot_<n>"
	name: string,
	team: string, -- "blue" | "red" | "ffa_<id>"
	isHuman: boolean,
	player: Player?,
	damageMult: number,
	colorOverride: { number }?,
}

export type CombatTarget = {
	id: string,
	team: string,
	pos: Vector3,
	alive: boolean,
}

type ActiveProjectile = {
	id: number,
	weaponId: string,
	shooter: ShooterInfo,
	originPos: Vector3,
	pos: Vector3,
	vel: Vector3,
	damage: number,
	headshotDmg: number?,
	bouncesLeft: number,
	bounceDmgGain: number,
	pierceLeft: number,
	splashRadius: number,
	splashDmg: number,
	flatSplash: boolean,
	splashExcludesDirect: boolean,
	gravity: number,
	homingRange: number,
	homingTurn: number,
	splitCount: number,
	childDmg: number,
	childSpeed: number,
	childBounce: number,
	isChild: boolean,
	color: { number },
	size: number,
	disc: boolean,
	hitTargets: { [string]: boolean },
	age: number,
	maxAge: number,
	crossings: number?,
}

local ProjectileService = {}

local active: { ActiveProjectile } = {}
local beams: { any } = {}
local nextProjId = 0

-- Callbacks wired by GameServer
local applyDamageCb: ((
	attacker: ShooterInfo,
	victimId: string,
	damage: number,
	weaponId: string,
	isHeadshot: boolean,
	distanceStuds: number
) -> ())? = nil
local getTargetsCb: (() -> { CombatTarget })? = nil
local targetHitCb: ((attacker: ShooterInfo, points: number, pos: Vector3) -> ())? = nil

function ProjectileService.configure(
	onDamage: (ShooterInfo, string, number, string, boolean, number) -> (),
	getTargets: () -> { CombatTarget },
	onPracticeTarget: (ShooterInfo, number, Vector3) -> ()
)
	applyDamageCb = onDamage
	getTargetsCb = getTargets
	targetHitCb = onPracticeTarget
end

function ProjectileService.clear()
	table.clear(active)
	table.clear(beams)
end

local function isEnemy(shooter: ShooterInfo, targetId: string, targetTeam: string): boolean
	if targetId == shooter.id then
		return false
	end
	if (shooter.team == "blue" or shooter.team == "red") and targetTeam == shooter.team then
		return false
	end
	return true
end

local function resolveTargetFromPart(part: BasePart): (string?, boolean)
	-- Check Bot hitbox first
	local botId = part:GetAttribute("BotId")
	if type(botId) == "string" then
		return botId, part:GetAttribute("IsHead") == true
	end
	-- Walk up to Character model for real Players
	local model = part:FindFirstAncestorOfClass("Model")
	if model then
		local bAttr = model:GetAttribute("BotId")
		if type(bAttr) == "string" then
			return bAttr, part.Name == "Head"
		end
		local plr = Players:GetPlayerFromCharacter(model)
		if plr then
			return "p_" .. tostring(plr.UserId), part.Name == "Head"
		end
	end
	return nil, false
end

local function applySplash(proj: ActiveProjectile, center: Vector3, directVictimId: string?)
	if proj.splashRadius <= 0 or not getTargetsCb or not applyDamageCb then
		return
	end
	local targets = getTargetsCb()
	local distFromOrigin = (center - proj.originPos).Magnitude
	for _, tgt in ipairs(targets) do
		if tgt.alive then
			local skipDirect = proj.splashExcludesDirect and directVictimId ~= nil and tgt.id == directVictimId
			if not skipDirect and isEnemy(proj.shooter, tgt.id, tgt.team) then
				local d = (tgt.pos - center).Magnitude
				if d <= proj.splashRadius then
					local dmg = CombatRules.splashDamage(d, proj.splashRadius, proj.splashDmg, proj.flatSplash)
					if dmg > 0 then
						applyDamageCb(proj.shooter, tgt.id, dmg, proj.weaponId, false, distFromOrigin)
					end
				end
			end
		end
	end
end

local function spawnChildSplit(parentProj: ActiveProjectile, hitPos: Vector3, normal: Vector3)
	if parentProj.splitCount <= 0 then
		return
	end
	local count = parentProj.splitCount
	local baseDir = if normal.Magnitude > 0.1 then normal.Unit else Vector3.new(0, 1, 0)
	for i = 1, count do
		local ang = (i / count) * math.pi * 2
		local outDir = Vector3.new(math.cos(ang), 0.12, math.sin(ang)).Unit
		if outDir:Dot(baseDir) < 0 then
			outDir = (outDir + baseDir * 0.7).Unit
		end
		nextProjId += 1
		local child: ActiveProjectile = {
			id = nextProjId,
			weaponId = parentProj.weaponId,
			shooter = parentProj.shooter,
			originPos = parentProj.originPos,
			pos = hitPos + baseDir * 1.4,
			vel = outDir * parentProj.childSpeed,
			damage = parentProj.childDmg * parentProj.shooter.damageMult,
			headshotDmg = nil,
			bouncesLeft = parentProj.childBounce,
			bounceDmgGain = 0,
			pierceLeft = 0,
			splashRadius = 0,
			splashDmg = 0,
			flatSplash = false,
			splashExcludesDirect = false,
			gravity = 0,
			homingRange = 34 * Constants.SCALE,
			homingTurn = 0.72,
			splitCount = 0,
			childDmg = 0,
			childSpeed = 0,
			childBounce = 0,
			isChild = true,
			color = parentProj.color,
			size = 0.38,
			disc = false,
			hitTargets = {},
			age = 0,
			maxAge = 2.6,
		}
		table.insert(active, child)
		Remotes.ProjectileFx:FireAllClients({
			id = child.id,
			weaponId = child.weaponId,
			pos = child.pos,
			vel = child.vel,
			color = child.color,
			size = child.size,
			disc = false,
			gravity = 0,
			isChild = true,
		})
	end
end

local function geometryRay()
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	local map = MapLoader.getCurrent()
	params.FilterDescendantsInstances = if map then { map.folder } else {}
	return params
end

local function chainLightning(proj: ActiveProjectile, position: Vector3, direct: string)
	local def = Weapons.get(proj.weaponId)
	if not def.chainRange or not getTargetsCb or not applyDamageCb then return end
	local params = geometryRay()
	local visited = { [direct] = true }
	local current = position
	local targets = getTargetsCb()
	local segments = {}
	for hop = 1, def.chainCount or 0 do
		local nearest, distance = nil, def.chainRange
		for _, target in ipairs(targets) do
			local delta = target.pos - current
			if target.alive and not visited[target.id] and isEnemy(proj.shooter, target.id, target.team)
				and delta.Magnitude < distance and not workspace:Raycast(current, delta, params) then
				nearest, distance = target, delta.Magnitude
			end
		end
		if not nearest then break end
		table.insert(segments, { current, nearest.pos })
		current = nearest.pos
		visited[nearest.id] = true
		local damage = (def.chainDamage or 0) * 0.78 ^ (hop - 1) * proj.shooter.damageMult
		applyDamageCb(proj.shooter, nearest.id, damage, proj.weaponId, false, (current - proj.originPos).Magnitude)
	end
	if #segments > 0 then
		Remotes.ProjectileFx:FireAllClients({ segments = segments, color = def.color, life = 0.2, size = def.size })
	end
end

local function fireBeam(shooter: ShooterInfo, def: Weapons.WeaponDef, origin: Vector3, aim: Vector3)
	local map = MapLoader.getCurrent()
	local bloom = map and map.id == "bloom"
	local params = geometryRay()
	local segments = {}
	local remaining = def.beamRange or 0
	local start, direction = origin, aim
	local reflections, crossings = 0, 0
	while remaining > 0.01 and reflections <= (def.beamBounces or 0) and crossings <= 12 do
		local edge, factor
		if bloom then edge, factor = Physics.bloomBoundary(start, direction, remaining) end
		local reach = edge or remaining
		local hit = if reach > 0.01 then workspace:Raycast(start, direction * reach, params) else nil
		local finish = if hit then hit.Position else start + direction * reach
		local distance = (finish - start).Magnitude
		if distance > 0.01 then table.insert(segments, { start, finish, crossings }) end
		remaining -= distance
		if hit then
			reflections += 1
			direction = (direction - 2 * direction:Dot(hit.Normal) * hit.Normal).Unit
			start = finish + hit.Normal * 0.04
		elseif factor then
			crossings += 1
			start = (finish + direction * 0.08) * factor
		else
			break
		end
	end
	if #segments == 0 then return end
	table.insert(beams, { shooter = shooter, def = def, segments = segments, origin = origin, age = 0, nextHit = {} })
	Remotes.ProjectileFx:FireAllClients({ segments = segments, size = def.size, color = shooter.colorOverride or def.color, life = def.beamLife })
end

local function stepBeams(dt: number)
	if not getTargetsCb or not applyDamageCb or #beams == 0 then return end
	local targets = getTargetsCb()
	for i = #beams, 1, -1 do
		local beam = beams[i]
		beam.age += dt
		if beam.age >= beam.def.beamLife then
			table.remove(beams, i)
			continue
		end
		for _, target in ipairs(targets) do
			if not target.alive or not isEnemy(beam.shooter, target.id, target.team)
				or beam.age < (beam.nextHit[target.id] or 0) then continue end
			for _, segment in ipairs(beam.segments) do
				local start, finish = segment[1], segment[2]
				local along = finish - start
				local closest = start + along * math.clamp((target.pos - start):Dot(along) / along:Dot(along), 0, 1)
				if (closest - target.pos).Magnitude < 1.75 + beam.def.size then
					local damage = (beam.def.dmg + segment[3] * 6) * beam.shooter.damageMult
					beam.nextHit[target.id] = beam.age + beam.def.beamInterval
					applyDamageCb(beam.shooter, target.id, damage, beam.def.id, false, (closest - beam.origin).Magnitude)
					break
				end
			end
		end
	end
end

local function sendImpact(proj: ActiveProjectile, position: Vector3)
	Remotes.ImpactFx:FireAllClients({
		id = proj.id, pos = position, color = proj.color, radius = proj.splashRadius,
		isSplash = proj.splashRadius > 0, isHit = false,
	})
end

function ProjectileService.fire(shooter: ShooterInfo, weaponId: string, origin: Vector3, aimDir: Vector3)
	local def = Weapons.get(weaponId)
	local unitDir = if aimDir.Magnitude > 0.001 then aimDir.Unit else Vector3.new(0, 0, -1)

	if def.beamRange then
		fireBeam(shooter, def, origin, unitDir)
		return
	end

	-- Build orthonormal basis for pellet spread
	local up = if math.abs(unitDir.Y) > 0.95 then Vector3.new(1, 0, 0) else Vector3.new(0, 1, 0)
	local right = unitDir:Cross(up).Unit
	local realUp = right:Cross(unitDir).Unit

	local pellets = def.pellets or 1
	local mult = math.max(1, shooter.damageMult or 1)

	for _ = 1, pellets do
		local spread = def.spread or 0
		local rx = (math.random() - 0.5) * 2 * spread
		local ry = (math.random() - 0.5) * 2 * spread
		local dir = (unitDir + right * rx + realUp * ry).Unit

		nextProjId += 1
		local map = MapLoader.getCurrent()
		local grav = if def.gravity then (if map then Physics.gravity(map.layout, origin) else workspace.Gravity) else 0
		local proj: ActiveProjectile = {
			id = nextProjId,
			weaponId = def.id,
			shooter = shooter,
			originPos = origin,
			pos = origin,
			vel = dir * def.speed,
			damage = def.dmg * mult,
			headshotDmg = if def.headshotDmg then def.headshotDmg * mult else nil,
			bouncesLeft = def.bounce or 0,
			bounceDmgGain = (def.bounceDmgGain or 0) * mult,
			pierceLeft = def.pierce or 0,
			splashRadius = def.splash or 0,
			splashDmg = (def.splashDmg or 0) * mult,
			flatSplash = def.flatSplash == true,
			splashExcludesDirect = def.splashExcludesDirect == true,
			gravity = grav,
			homingRange = def.homingRange or 0,
			homingTurn = def.homingTurn or 0,
			splitCount = def.split or 0,
			childDmg = def.childDmg or 0,
			childSpeed = def.childSpeed or 0,
			childBounce = def.childBounce or 0,
			isChild = false,
			color = shooter.colorOverride or def.color,
			size = def.size,
			disc = def.disc == true,
			hitTargets = {},
			age = 0,
			maxAge = def.life or (if def.id == "sidewinder" then 4.8 else 3.8),
		}
		table.insert(active, proj)

		Remotes.ProjectileFx:FireAllClients({
			id = proj.id,
			weaponId = proj.weaponId,
			pos = proj.pos,
			vel = proj.vel,
			color = proj.color,
			size = proj.size,
			disc = proj.disc,
			gravity = proj.gravity,
			life = proj.maxAge,
			isChild = false,
		})
	end
end

local function applyGentleHoming(proj: ActiveProjectile, dt: number)
	if proj.homingRange <= 0 or not getTargetsCb then
		return
	end
	local speed = proj.vel.Magnitude
	if speed < 1 then
		return
	end
	local dir = proj.vel.Unit
	local bestPos: Vector3? = nil
	local bestScore = proj.homingRange

	for _, tgt in ipairs(getTargetsCb()) do
		if tgt.alive and isEnemy(proj.shooter, tgt.id, tgt.team) and not proj.hitTargets[tgt.id] then
			local toT = tgt.pos - proj.pos
			local dist = toT.Magnitude
			if dist > 1 and dist < bestScore then
				local dot = dir:Dot(toT.Unit)
				if dot > 0.38 then
					bestScore = dist
					bestPos = tgt.pos
				end
			end
		end
	end

	if bestPos then
		local desired = (bestPos - proj.pos).Unit
		local blend = math.clamp(proj.homingTurn * dt * 4.5, 0, 0.35)
		local newDir = dir:Lerp(desired, blend).Unit
		proj.vel = newDir * speed
	end
end

function ProjectileService.step(dt: number)
	stepBeams(dt)
	local map = MapLoader.getCurrent()
	local pickupsFolder = workspace:FindFirstChild("ArenaPickups")

	for i = #active, 1, -1 do
		local proj = active[i]
		proj.age += dt
		local def = Weapons.get(proj.weaponId)
		if proj.age >= proj.maxAge then
			if def.explodeOnExpiry then
				applySplash(proj, proj.pos, nil)
				sendImpact(proj, proj.pos)
			end
			table.remove(active, i)
			continue
		end

		if def.gravity and map then proj.gravity = Physics.gravity(map.layout, proj.pos) end
		if proj.gravity ~= 0 then
			proj.vel = proj.vel + Vector3.new(0, -proj.gravity * dt, 0)
		end
		if proj.homingRange > 0 then
			applyGentleHoming(proj, dt)
		end

		local stepVec = proj.vel * dt
		if stepVec.Magnitude < 0.001 then
			continue
		end

		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		local exclude: { Instance } = {}
		if pickupsFolder then
			table.insert(exclude, pickupsFolder)
		end
		if proj.shooter.player and proj.shooter.player.Character then
			table.insert(exclude, proj.shooter.player.Character)
		end
		local botsFolder = workspace:FindFirstChild("ArenaBots")
		if botsFolder and not proj.shooter.isHuman then
			local ownBot = botsFolder:FindFirstChild(proj.shooter.id)
			if ownBot then
				table.insert(exclude, ownBot)
			end
		end
		params.FilterDescendantsInstances = exclude

		local edge, factor
		if map and map.id == "bloom" then
			local normalize = Physics.bloomCross(proj.pos)
			if normalize ~= 1 then proj.pos *= normalize end
			edge, factor = Physics.bloomBoundary(proj.pos, stepVec.Unit, stepVec.Magnitude)
		end
		local segment = if edge then stepVec.Unit * edge else stepVec
		local result = if segment.Magnitude > 0.001 then workspace:Raycast(proj.pos, segment, params) else nil
		if not result then
			proj.pos += segment
			if factor then
				proj.crossings = (proj.crossings or 0) + 1
				proj.pos = (proj.pos + stepVec.Unit * 0.08) * factor
				table.clear(proj.hitTargets)
				if proj.crossings > 12 then table.remove(active, i) end
				Remotes.ProjectileFx:FireAllClients({ id = proj.id, isBounce = true, pos = proj.pos, vel = proj.vel })
			end
			continue
		end

		local hitPart = result.Instance
		local hitPos = result.Position
		local normal = result.Normal

		local cometHealth = hitPart:GetAttribute("CometHealth")
		if typeof(cometHealth) == "number" then
			hitPart:SetAttribute("CometHealth", math.max(0, cometHealth - proj.damage))
			Remotes.ImpactFx:FireAllClients({ id = proj.id, pos = hitPos, color = proj.color,
				radius = 3, isHit = true, damage = math.floor(proj.damage), attackerId = proj.shooter.id })
			table.remove(active, i)
			continue
		end
		if hitPart:GetAttribute("PracticeTarget") == true then
			local now = os.clock()
			local ready = now >= (hitPart:GetAttribute("ReadyAt") or 0)
			local points = tonumber(hitPart:GetAttribute("TargetPoints")) or 100
			if ready and targetHitCb then
				targetHitCb(proj.shooter, points, hitPos)
				hitPart:SetAttribute("ReadyAt", now + (hitPart:GetAttribute("CooldownDuration") or 0))
			end
			Remotes.ImpactFx:FireAllClients({
				id = proj.id,
				pos = hitPos,
				color = proj.color,
				radius = 4,
				isSplash = false,
				isHit = ready,
				isHeadshot = false,
				damage = if ready then points else 0,
				attackerId = proj.shooter.id,
			})
			table.remove(active, i)
			continue
		end

		local victimId, isHeadshot = resolveTargetFromPart(hitPart)
		if victimId then
			-- Check friendly fire / already-pierced target
			local alreadyHit = proj.hitTargets[victimId] == true
			local victimTeam = ""
			if getTargetsCb then
				for _, t in ipairs(getTargetsCb()) do
					if t.id == victimId then
						victimTeam = t.team
						break
					end
				end
			end

			if alreadyHit or not isEnemy(proj.shooter, victimId, victimTeam) then
				proj.pos = hitPos + proj.vel.Unit * 0.6
				continue
			end

			proj.hitTargets[victimId] = true
			local dealt = if isHeadshot and proj.headshotDmg then proj.headshotDmg else proj.damage
			local distStuds = (hitPos - proj.originPos).Magnitude
			if applyDamageCb then
				applyDamageCb(proj.shooter, victimId, dealt, proj.weaponId, isHeadshot, distStuds)
			end

			if proj.splashRadius > 0 then
				applySplash(proj, hitPos, victimId)
			end
			if def.chainRange then chainLightning(proj, hitPos + normal * 0.1, victimId) end
			if proj.splitCount > 0 then
				spawnChildSplit(proj, hitPos, normal)
			end

			Remotes.ImpactFx:FireAllClients({
				id = proj.id,
				pos = hitPos,
				color = proj.color,
				radius = math.max(3, proj.splashRadius),
				isSplash = proj.splashRadius > 0,
				isHit = true,
				isHeadshot = isHeadshot and proj.headshotDmg ~= nil,
				damage = math.floor(dealt + 0.5),
				attackerId = proj.shooter.id,
			})

			if proj.pierceLeft > 0 then
				proj.pierceLeft -= 1
				proj.pos = hitPos + proj.vel.Unit * 1.2
			else
				table.remove(active, i)
			end
		else
			-- World geometry hit: ricochet bounce or explode/remove
			if proj.bouncesLeft > 0 then
				proj.bouncesLeft -= 1
				proj.damage += proj.bounceDmgGain
				proj.homingTurn += def.homingTurnGain or 0
				local normalSpeed = proj.vel:Dot(normal)
				local tangent = proj.vel - normalSpeed * normal
				local restitution = if normal.Y >= 0.55 then def.floorRestitution else def.wallRestitution
				proj.vel = tangent * (def.bounceFriction or 1) - normal * normalSpeed * (restitution or 1)
				if def.minBounceSpeed and math.abs(normal.Y) >= 0.55 then
					local outwardSpeed = proj.vel:Dot(normal)
					if outwardSpeed < def.minBounceSpeed then
						proj.vel += normal * (def.minBounceSpeed - outwardSpeed)
					end
				elseif not def.floorRestitution then
					proj.vel *= 0.95
				end
				proj.pos = hitPos + normal * 0.65
				Remotes.ProjectileFx:FireAllClients({
					id = proj.id,
					weaponId = proj.weaponId,
					pos = proj.pos,
					vel = proj.vel,
					color = proj.color,
					size = proj.size,
					disc = proj.disc,
					gravity = proj.gravity,
					isChild = proj.isChild,
					isBounce = true,
				})
			else
				if proj.splashRadius > 0 then
					applySplash(proj, hitPos, nil)
				end
				if proj.splitCount > 0 then
					spawnChildSplit(proj, hitPos, normal)
				end
				Remotes.ImpactFx:FireAllClients({
					id = proj.id,
					pos = hitPos,
					color = proj.color,
					radius = math.max(2.5, proj.splashRadius),
					isSplash = proj.splashRadius > 0,
					isHit = false,
					isHeadshot = false,
					damage = 0,
					attackerId = proj.shooter.id,
				})
				table.remove(active, i)
			end
		end
	end
end

return ProjectileService
