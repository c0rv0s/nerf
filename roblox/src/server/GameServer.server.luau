--!strict
-- Match lifecycle, player combat, arena rotation, and scorekeeping.

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Constants = require(ReplicatedStorage.Shared.Constants)
local Weapons = require(ReplicatedStorage.Shared.Weapons)
local CombatRules = require(ReplicatedStorage.Shared.CombatRules)
local MapCatalog = require(ReplicatedStorage.Shared.MapCatalog)
local MonetizationConfig = require(ReplicatedStorage.Shared.MonetizationConfig)

local Remotes = require(script.Parent.Remotes)
local MapPrimitives = require(script.Parent.MapData.MapPrimitives)
local MapLoader = require(script.Parent.MapData.MapLoader)
local HallOfFameService = require(script.Parent.HallOfFameService)
local PickupService = require(script.Parent.PickupService)
local ProjectileService = require(script.Parent.ProjectileService)
local BotService = require(script.Parent.BotService)
local ArenaMovement = require(script.Parent.ArenaMovement)
local ArenaEvents = require(script.Parent.ArenaEvents)
local ArenaPhysics = require(ReplicatedStorage.Shared.ArenaPhysics)
local MonetizationService = require(script.Parent.MonetizationService)

type PlayerCombat = {
	player: Player,
	id: string,
	name: string,
	team: string,
	color: { number },
	alive: boolean,
	respawnAt: number,
	hp: number,
	shield: number,
	score: number,
	kills: number,
	deaths: number,
	weapon: string,
	owned: { [string]: boolean },
	ammo: { [string]: number },
	lastFireTime: number,
	medalKind: string?,
	medalTimer: number,
	speedTimer: number,
	djumpTimer: number,
	djumpUsedInAir: boolean,
	padCooldown: number,
	portalCooldown: number,
	killChainCount: number,
	killChainExpires: number,
	awards: { string },
	ability: any,
	chargeStart: number?,
}

-- Server match state
local phase: string = "atrium" -- "atrium" | "playing" | "podium" | "voting"
local mode: string = "ffa" -- "ffa" | "tdm"
local currentMapId: string = "atrium"
local currentMap: MapPrimitives.BuiltMap? = nil
local phaseEndsAt: number = 0
local multiplayerRotation = false
local teamScores = { blue = 0, red = 0 }
local voteChoices: { string } = {}
local playerVotes: { [number]: string } = {}
local podiumModel: Model? = nil
local lastSyncAt = 0

local playerStates: { [Player]: PlayerCombat } = {}
local unlockedSecrets: { [string]: boolean } = {}

local function getAllScores(): { number }
	local scores: { number } = {}
	for _, ps in pairs(playerStates) do
		table.insert(scores, ps.score)
	end
	for _, b in ipairs(BotService.getAll()) do
		table.insert(scores, b.score)
	end
	return scores
end

local function updateLeaderstats(ps: PlayerCombat)
	local ls = ps.player:FindFirstChild("leaderstats")
	if not ls then
		return
	end
	local sVal = ls:FindFirstChild("Score") :: IntValue?
	local kVal = ls:FindFirstChild("Kills") :: IntValue?
	if sVal then
		sVal.Value = math.floor(ps.score)
	end
	if kVal then
		kVal.Value = ps.kills
	end
end

local function applyPlayerMovementStats(ps: PlayerCombat)
	local char = ps.player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not hum then
		return
	end
	local info = MapCatalog.get(currentMapId)
	local mult = if ps.speedTimer > 0 then Constants.SPEED_BOOST_MULT else 1.0
	hum.WalkSpeed = (if currentMap then currentMap.layout.speed * Constants.SCALE else info.walkSpeed) * mult
	hum.UseJumpPower = true
	hum.JumpPower = if currentMap then currentMap.layout.jump * Constants.SCALE else info.jumpPower
	hum.MaxHealth = Constants.MAX_HP
	hum.Health = math.max(1, ps.hp)
end

local function getSpawnPosition(team: string, map: MapPrimitives.BuiltMap): Vector3
	local pool = if team == "blue" and #map.spawns.blue > 0
		then map.spawns.blue
		elseif team == "red" and #map.spawns.red > 0 then map.spawns.red
		else map.spawns.ffa
	if #pool == 0 then
		return Vector3.new(0, 12, 0)
	end
	return pool[math.random(1, #pool)]
end

local function teleportPlayer(ps: PlayerCombat, pos: Vector3, faceTarget: Vector3?)
	local char = ps.player.Character
	if not char then
		return
	end
	local hrp = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not hrp then
		return
	end
	hrp.AssemblyLinearVelocity = Vector3.zero
	local up = if currentMapId == "prism" then ArenaPhysics.prismUp(pos) else Vector3.yAxis
	local hum = char:FindFirstChildOfClass("Humanoid")
	local height = hrp.Size.Y / 2 + (hum and hum.HipHeight or 2) + 0.15
	local at = pos + up * height
	local direction = if faceTarget then faceTarget - at else -Vector3.zAxis
	direction -= up * direction:Dot(up)
	if direction.Magnitude <= 0.01 then
		direction = if math.abs(up.Z) > 0.5 then Vector3.xAxis else -Vector3.zAxis
	end
	hrp.CFrame = CFrame.lookAt(at, at + direction, up)
	ps.portalCooldown = 0.8
end

local function resetCombatLoadout(ps: PlayerCombat)
	ArenaMovement.reset(ps)
	ps.chargeStart = nil
	ps.hp = Constants.MAX_HP
	ps.shield = if MonetizationService.hasPass(ps.player, "EXO_BOOSTER") then MonetizationConfig.EXO_BONUS_SHIELD else 0
	ps.weapon = "blaster"
	ps.owned = { blaster = true }
	ps.ammo = { blaster = 999 }
	ps.medalKind = nil
	ps.medalTimer = 0
	ps.speedTimer = 0
	ps.djumpTimer = 0
	ps.djumpUsedInAir = false
	ps.alive = true
	ps.respawnAt = 0
	applyPlayerMovementStats(ps)
end

local function respawnHuman(ps: PlayerCombat)
	if not currentMap then
		return
	end
	resetCombatLoadout(ps)
	local char = ps.player.Character
	if not char or not char:FindFirstChild("HumanoidRootPart") then
		ps.player:LoadCharacter()
		return
	end
	local sp = getSpawnPosition(ps.team, currentMap)
	local lookAt = if currentMapId == "atrium" or currentMapId == "hall" then Vector3.new(0, 4, 0) else Vector3.new(0, sp.Y, 0)
	teleportPlayer(ps, sp, lookAt)
end

local function getPlayerPos(ps: PlayerCombat): Vector3?
	local char = ps.player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	return if hrp then hrp.Position else nil
end

local function getAllCombatTargets(): { ProjectileService.CombatTarget }
	local list: { ProjectileService.CombatTarget } = {}
	for _, ps in pairs(playerStates) do
		local pos = getPlayerPos(ps)
		if pos then
			table.insert(list, {
				id = ps.id,
				team = ps.team,
				pos = pos + Vector3.new(0, 1.5, 0),
				alive = ps.alive and phase == "playing",
			})
		end
	end
	for _, bot in ipairs(BotService.getAll()) do
		table.insert(list, {
			id = bot.id,
			team = bot.team,
			pos = bot.pos + Vector3.new(0, 3.3, 0),
			alive = bot.alive and phase == "playing",
		})
	end
	return list
end

local function buildScoreboard()
	local rows = {}
	for _, ps in pairs(playerStates) do
		table.insert(rows, {
			id = ps.id,
			name = ps.name,
			team = ps.team,
			color = ps.color,
			score = math.floor(ps.score),
			kills = ps.kills,
			deaths = ps.deaths,
			isHuman = true,
			isVip = MonetizationService.hasPass(ps.player, "VIP_ARENA"),
			medal = ps.medalKind,
		})
	end
	for _, b in ipairs(BotService.getAll()) do
		table.insert(rows, {
			id = b.id,
			name = b.name,
			team = b.team,
			color = b.color,
			score = math.floor(b.score),
			kills = b.kills,
			deaths = b.deaths,
			isHuman = false,
			medal = b.medalKind,
		})
	end
	table.sort(rows, function(a, b)
		if a.score ~= b.score then
			return a.score > b.score
		end
		if a.kills ~= b.kills then
			return a.kills > b.kills
		end
		return a.deaths < b.deaths
	end)
	return rows
end

local function syncStateToAll()
	local now = os.clock()
	local timeLeft = math.max(0, math.ceil(phaseEndsAt - now))
	local board = buildScoreboard()
	local mapInfo = MapCatalog.get(currentMapId)

	-- Vote tally (VIP Arena Club votes count 2x!)
	local voteCounts: { [string]: number } = {}
	for _, cid in ipairs(voteChoices) do
		voteCounts[cid] = 0
	end
	for userId, choice in pairs(playerVotes) do
		local voter = Players:GetPlayerByUserId(userId)
		local weight = if voter and MonetizationService.hasPass(voter, "VIP_ARENA") then 2 else 1
		voteCounts[choice] = (voteCounts[choice] or 0) + weight
	end
	local serverEvents = MonetizationService.getServerEventTimers(now)

	for plr, ps in pairs(playerStates) do
		local rank = 1
		for idx, r in ipairs(board) do
			if r.id == ps.id then
				rank = idx
				break
			end
		end
		Remotes.StateSync:FireClient(plr, {
			phase = phase,
			mode = mode,
			mapId = currentMapId,
			mapName = mapInfo.name,
			timeLeft = timeLeft,
			scoreLimit = if mode == "tdm" then Constants.TDM_SCORE_LIMIT else Constants.FFA_SCORE_LIMIT,
			teamScores = teamScores,
			scoreboard = board,
			voteChoices = voteChoices,
			voteCounts = voteCounts,
			unlockedSecrets = unlockedSecrets,
			serverEvents = serverEvents,
			self = {
				id = ps.id,
				team = ps.team,
				rank = rank,
				score = math.floor(ps.score),
				kills = ps.kills,
				deaths = ps.deaths,
				hp = math.max(0, math.ceil(ps.hp)),
				shield = math.max(0, math.ceil(ps.shield)),
				alive = ps.alive,
				respawnLeft = if not ps.alive then math.max(0, ps.respawnAt - now) else 0,
				weapon = ps.weapon,
				owned = ps.owned,
				ammo = ps.ammo,
				medalKind = ps.medalKind,
				medalTimer = math.ceil(ps.medalTimer),
				speedTimer = math.ceil(ps.speedTimer),
				djumpTimer = math.ceil(ps.djumpTimer),
				dualBlaster = ps.ability.dual == true,
				ownedPasses = MonetizationService.getOwnedPasses(plr),
				equippedSkin = MonetizationService.getEquippedSkin(plr),
				forceArenaTarget = MonetizationService.getPendingForceArena(plr),
			},
		})
	end
end

-- Forward declaration for match end & start
local startMatch: (mapId: string) -> ()
local enterAtrium: (string?) -> ()
local finishMatch: () -> ()

local function checkScoreLimit()
	if phase ~= "playing" then
		return
	end
	if mode == "tdm" then
		if teamScores.blue >= Constants.TDM_SCORE_LIMIT or teamScores.red >= Constants.TDM_SCORE_LIMIT then
			finishMatch()
		end
	else
		for _, ps in pairs(playerStates) do
			if ps.score >= Constants.FFA_SCORE_LIMIT then
				finishMatch()
				return
			end
		end
		for _, b in ipairs(BotService.getAll()) do
			if b.score >= Constants.FFA_SCORE_LIMIT then
				finishMatch()
				return
			end
		end
	end
end

local function applyPickupToActor(
	actor: {
		isHuman: boolean,
		player: Player?,
		name: string,
		team: string,
		hp: number,
		shield: number,
		score: number,
		weapon: string,
		owned: { [string]: boolean },
		ammo: { [string]: number },
		medalKind: string?,
		medalTimer: number,
		speedTimer: number,
		djumpTimer: number,
	},
	pk: PickupService.ActivePickup
): boolean
	if pk.kind == "health" then
		if actor.hp >= Constants.MAX_HP then
			return false
		end
		actor.hp = math.min(Constants.MAX_HP, actor.hp + Constants.HEALTH_KIT_HEAL)
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "+30 HEALTH",
				subtitle = "",
				color = { 255, 110, 120 },
				sound = "heal",
			})
		end
		return true
	elseif pk.kind == "shield" then
		if actor.shield >= Constants.MAX_SHIELD then
			return false
		end
		actor.shield = Constants.MAX_SHIELD
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "SHIELD CHARGED (+50)",
				subtitle = "",
				color = { 100, 220, 255 },
				sound = "powerup",
			})
		end
		return true
	elseif pk.kind == "speed" then
		actor.speedTimer = Constants.SPEED_DURATION
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "SPEED BOOST!",
				subtitle = "20 SECONDS",
				color = { 109, 255, 109 },
				sound = "powerup",
			})
		end
		return true
	elseif pk.kind == "djump" then
		actor.djumpTimer = Constants.DJUMP_DURATION
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "DOUBLE JUMP!",
				subtitle = "PRESS JUMP MID-AIR",
				color = { 64, 224, 255 },
				sound = "powerup",
			})
		end
		return true
	elseif pk.kind == "dual-blaster" then
		local ability = (actor :: any).ability
		if not ability or ability.dual then return false end
		ability.dual = true
		actor.weapon = "blaster"
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "DUAL SECRET SHOTS", subtitle = "", color = { 255, 185, 84 }, sound = "powerup",
			})
		end
		return true
	elseif pk.kind == "grapple" then
		local ability = (actor :: any).ability
		if not ability or not actor.player or ability.grapple then return false end
		ability.grapple = true
		local char = actor.player.Character
		if char then char:SetAttribute("GrappleReady", true) end
		Remotes.Announcement:FireClient(actor.player, {
			title = "GRAPPLE", subtitle = "G OR RIGHT-CLICK TO HOOK", color = { 173, 247, 105 }, sound = "powerup",
		})
		return true
	elseif pk.kind == "jetpack" then
		local ability = (actor :: any).ability
		if not ability or ability.jetpack then return false end
		ability.jetpack = true
		ability.fuel = 8
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "JETPACK", subtitle = "HOLD JUMP TO FLY", color = { 255, 185, 84 }, sound = "powerup",
			})
		end
		return true
	elseif pk.kind == "weapon" or pk.kind == "drop" then
		local wid = pk.weapon or "scatter"
		local def = Weapons.get(wid)
		local addAmt = pk.amount or def.pickupAmmo
		if actor.owned[wid] and (actor.ammo[wid] or 0) >= def.maxAmmo then
			return false
		end
		local wasNew = not actor.owned[wid]
		actor.owned[wid] = true
		actor.ammo[wid] = math.min(def.maxAmmo, (actor.ammo[wid] or 0) + addAmt)
		if wasNew then
			actor.weapon = wid
		end
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = def.name,
				subtitle = "+" .. tostring(addAmt) .. " AMMO",
				color = def.color,
				sound = "pickup",
			})
		end
		return true
	elseif pk.kind == "ammo" then
		local wid = pk.weapon or "scatter"
		local def = Weapons.get(wid)
		if not actor.owned[wid] or (actor.ammo[wid] or 0) >= def.maxAmmo then
			return false
		end
		actor.ammo[wid] = math.min(def.maxAmmo, (actor.ammo[wid] or 0) + def.pickupAmmo)
		if actor.player then
			Remotes.Announcement:FireClient(actor.player, {
				title = "+" .. tostring(def.pickupAmmo) .. " " .. def.name .. " AMMO",
				subtitle = "",
				color = def.color,
				sound = "pickup",
			})
		end
		return true
	elseif pk.kind == "points" then
		local baseAmt = pk.amount or 250
		local is2x = MonetizationService.isDoublePointsActive(os.clock())
		local amt = if is2x then baseAmt * 2 else baseAmt
		actor.score += amt
		if mode == "tdm" and (actor.team == "blue" or actor.team == "red") then
			teamScores[actor.team] += amt
		end
		if actor.player then
			local col = Constants.POINT_COLORS[baseAmt] or { 255, 212, 64 }
			Remotes.Announcement:FireClient(actor.player, {
				title = "+" .. tostring(amt) .. " PTS!",
				subtitle = if is2x then "2× POINTBLITZ ORB!" else "POINTBLAST ORB",
				color = col,
				sound = "coin",
			})
		end
		checkScoreLimit()
		return true
	elseif pk.kind == "star" then
		local is2x = MonetizationService.isDoublePointsActive(os.clock())
		local starPts = if is2x then Constants.STAR_POINTS * 2 else Constants.STAR_POINTS
		actor.score += starPts
		if mode == "tdm" and (actor.team == "blue" or actor.team == "red") then
			teamScores[actor.team] += starPts
		end
		Remotes.Announcement:FireAllClients({
			title = "★ SECRET STAR! +" .. tostring(starPts) .. " PTS ★",
			subtitle = actor.name .. " found a hidden star!",
			color = { 255, 224, 62 },
			sound = "star",
		})
		checkScoreLimit()
		return true
	elseif pk.kind == "gold" or pk.kind == "silver" then
		local isGold = pk.kind == "gold"
		local dur = pk.timeLeft or Constants.MEDAL_DURATION
		actor.medalKind = pk.kind
		actor.medalTimer = math.clamp(dur, 1, Constants.MEDAL_DURATION)
		Remotes.Announcement:FireAllClients({
			title = if isGold then "★ GOLD MEDAL (3× DAMAGE)! ★" else "★ SILVER MEDAL (2× DAMAGE)! ★",
			subtitle = actor.name .. " grabbed the damage medal!",
			color = if isGold then { 255, 210, 56 } else { 218, 232, 255 },
			sound = "powerup",
		})
		return true
	end
	return false
end

local function dropDeathLoot(pos: Vector3, score: number, weapon: string, ammoTable: { [string]: number }, medalKind: string?, medalTimer: number)
	if not currentMap then
		return
	end
	local killY = if currentMap then currentMap.layout.killY * Constants.SCALE else MapCatalog.get(currentMapId).killY
	if pos.Y < killY + 25 then
		return -- fell into the void
	end

	-- 1. PointBlast Orb scaled by victim standing (1000 / 750 / 500 / 250)!
	local orbVal = CombatRules.pointOrbValueForVictim(score, getAllScores())
	PickupService.spawnDrop("points", pos, { amount = orbVal })

	-- 2. Active special weapon with remaining ammo
	if weapon ~= "blaster" and (ammoTable[weapon] or 0) > 0 then
		PickupService.spawnDrop("drop", pos + Vector3.new(3.5, 0, 0), {
			weapon = weapon,
			amount = ammoTable[weapon],
		})
	end

	-- 3. Active Gold/Silver medal with remaining time!
	if (medalKind == "gold" or medalKind == "silver") and medalTimer > 2 then
		PickupService.spawnDrop(medalKind, pos + Vector3.new(-3.5, 0, 0), {
			timeLeft = medalTimer,
		})
	end
end

local function recordKillAwards(attacker: ProjectileService.ShooterInfo, weaponId: string, isHeadshot: boolean, distanceStuds: number)
	local now = os.clock()
	local attackerPS: PlayerCombat? = if attacker.player then playerStates[attacker.player] else nil
	local attackerBot: BotService.BotState? = if not attacker.isHuman then BotService.getById(attacker.id) else nil

	if attackerPS then
		attackerPS.kills += 1
		updateLeaderstats(attackerPS)
		if attackerPS.killChainExpires >= now then
			attackerPS.killChainCount += 1
		else
			attackerPS.killChainCount = 1
		end
		attackerPS.killChainExpires = now + Constants.MULTI_KILL_WINDOW_SEC

		local multiLabel = CombatRules.multiKillLabel(attackerPS.killChainCount)
		if multiLabel then
			Remotes.Announcement:FireClient(attackerPS.player, {
				title = multiLabel .. "!",
				subtitle = tostring(attackerPS.killChainCount) .. " FRAGS IN A BURST",
				color = { 255, 212, 64 },
				sound = "star",
			})
		end

		local lsAward = CombatRules.longShotAwardForStuds(distanceStuds)
		if lsAward then
			Remotes.Announcement:FireClient(attackerPS.player, {
				title = lsAward.title,
				subtitle = lsAward.subtitle,
				color = lsAward.color,
				sound = "star",
			})
		elseif isHeadshot and weaponId == "hyper" then
			Remotes.Announcement:FireClient(attackerPS.player, {
				title = "HEADSHOT!",
				subtitle = "HYPERSTRIKE CRIT",
				color = { 255, 64, 92 },
				sound = "kill",
			})
		end
	elseif attackerBot then
		attackerBot.kills += 1
	end
end

local function onApplyDamage(
	attacker: ProjectileService.ShooterInfo,
	victimId: string,
	rawDamage: number,
	weaponId: string,
	isHeadshot: boolean,
	distanceStuds: number
)
	if phase ~= "playing" then
		return
	end
	local weaponName = if attacker.id == "env" then weaponId else Weapons.get(weaponId).name

	-- Check if victim is a human player
	for _, ps in pairs(playerStates) do
		if ps.id == victimId then
			if not ps.alive then
				return
			end
			local res = CombatRules.resolveShieldedDamage(ps.hp, ps.shield, rawDamage, weaponId == "Drowning")
			ps.shield = res.shield
			ps.hp = res.hp
			applyPlayerMovementStats(ps)

			if ps.hp <= 0 then
				ps.alive = false
				ps.deaths += 1
				ps.respawnAt = os.clock() + Constants.RESPAWN_TIME_SEC
				local pos = getPlayerPos(ps) or Vector3.new(0, 10, 0)
				dropDeathLoot(pos, ps.score, ps.weapon, ps.ammo, ps.medalKind, ps.medalTimer)
				ps.medalKind = nil
				ps.medalTimer = 0
				ArenaMovement.reset(ps)
				if attacker.id ~= "env" then recordKillAwards(attacker, weaponId, isHeadshot, distanceStuds) end

				-- Move character temporarily off-field during 3s respawn countdown
				local char = ps.player.Character
				local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
				if hrp then
					hrp.CFrame = CFrame.new(0, 450, 0)
					hrp.AssemblyLinearVelocity = Vector3.zero
				end

				Remotes.KillFeed:FireAllClients({
					killerId = attacker.id,
					killerName = attacker.name,
					victimId = ps.id,
					victimName = ps.name,
					weaponName = weaponName,
					isHeadshot = isHeadshot,
					respawnSec = Constants.RESPAWN_TIME_SEC,
				})
				syncStateToAll()
			end
			return
		end
	end

	-- Otherwise check bots
	local bot = BotService.getById(victimId)
	if bot and bot.alive then
		local res = CombatRules.resolveShieldedDamage(bot.hp, bot.shield, rawDamage, false)
		bot.shield = res.shield
		bot.hp = res.hp
		if bot.hp <= 0 then
			bot.deaths += 1
			dropDeathLoot(bot.pos, bot.score, bot.weapon, bot.ammo, bot.medalKind, bot.medalTimer)
			BotService.killBot(bot, Constants.RESPAWN_TIME_SEC)
			recordKillAwards(attacker, weaponId, isHeadshot, distanceStuds)
			Remotes.KillFeed:FireAllClients({
				killerId = attacker.id,
				killerName = attacker.name,
				victimId = bot.id,
				victimName = bot.name,
				weaponName = weaponName,
				isHeadshot = isHeadshot,
				respawnSec = Constants.RESPAWN_TIME_SEC,
			})
			syncStateToAll()
		end
	end
end

local function onPracticeTargetHit(attacker: ProjectileService.ShooterInfo, points: number, _pos: Vector3)
	if attacker.player then
		local ps = playerStates[attacker.player]
		if ps then
			Remotes.Announcement:FireClient(attacker.player, {
				title = "BULLSEYE! +" .. tostring(points),
				subtitle = "WALK INTO ANY PORTAL TO PLAY!",
				color = { 255, 212, 64 },
				sound = "coin",
			})
		end
	end
end

ProjectileService.configure(onApplyDamage, getAllCombatTargets, onPracticeTargetHit)

-- Podium Showcase Model
local function clearPodium()
	if podiumModel then
		podiumModel:Destroy()
		podiumModel = nil
	end
end

local function buildPodium(anchor: CFrame, board: { any })
	clearPodium()
	local m = Instance.new("Model")
	m.Name = "WinnerPodium"
	m.Parent = workspace
	podiumModel = m

	local specs = {
		{ x = 0, h = 8.5, col = Color3.fromRGB(255, 206, 56), label = "#1 CHAMPION" },
		{ x = -9.5, h = 5.5, col = Color3.fromRGB(218, 228, 245), label = "#2 SILVER" },
		{ x = 9.5, h = 4.0, col = Color3.fromRGB(218, 138, 72), label = "#3 BRONZE" },
	}

	for i, sp in ipairs(specs) do
		local ped = Instance.new("Part")
		ped.Name = "Pedestal_" .. tostring(i)
		ped.Size = Vector3.new(7.5, sp.h, 6.5)
		ped.CFrame = anchor * CFrame.new(sp.x, sp.h * 0.5, 0)
		ped.Color = sp.col
		ped.Material = Enum.Material.Metal
		ped.Anchored = true
		ped.Parent = m

		local rim = Instance.new("Part")
		rim.Size = Vector3.new(7.8, 0.35, 6.8)
		rim.CFrame = anchor * CFrame.new(sp.x, sp.h + 0.1, 0)
		rim.Color = sp.col
		rim.Material = Enum.Material.Neon
		rim.Anchored = true
		rim.CanCollide = false
		rim.Parent = m

		local winner = board[i]
		if winner then
			local standCF = anchor * CFrame.new(sp.x, sp.h + 0.4, 0)
			if winner.isHuman then
				for _, ps in pairs(playerStates) do
					if ps.id == winner.id then
						teleportPlayer(ps, standCF.Position, (anchor * CFrame.new(0, sp.h, 24)).Position)
					end
				end
			else
				local bot = BotService.getById(winner.id)
				if bot then
					BotService.placeOnPodium(bot, standCF)
				end
			end
		end
	end
end

enterAtrium = function(destination: string?)
	clearPodium()
	ProjectileService.clear()
	BotService.clear()
	PickupService.clear()

	phase = "atrium"
	currentMapId = destination or "atrium"
	teamScores = { blue = 0, red = 0 }
	currentMap = MapLoader.load(currentMapId)
	if currentMap then
		HallOfFameService.renderToBoard(currentMap.hallBoardPart)
		if currentMap.modeSignLabel then
			currentMap.modeSignLabel.Text = if mode == "tdm" then "MODE: TEAM DEATHMATCH" else "MODE: FREE-FOR-ALL"
		end
	end
	phaseEndsAt = 0
	multiplayerRotation = false

	for _, ps in pairs(playerStates) do
		ps.score = 0
		ps.kills = 0
		ps.deaths = 0
		ps.team = "ffa_" .. ps.id
		updateLeaderstats(ps)
		respawnHuman(ps)
	end
	syncStateToAll()
end

startMatch = function(mapId: string)
	clearPodium()
	ProjectileService.clear()
	BotService.clear()

	local validId = if MapCatalog.MAPS[mapId] and not MapCatalog.MAPS[mapId].isHub then mapId else "arena"
	currentMapId = validId
	phase = "playing"
	teamScores = { blue = 0, red = 0 }
	local built = MapLoader.load(validId)
	currentMap = built
	phaseEndsAt = os.clock() + (if multiplayerRotation or #Players:GetPlayers() > 1
		then Constants.MATCH_DURATION_SEC else built.layout.matchTime or 480)
	PickupService.initForMap(built)

	-- Assign human teams & reset scores
	local humanCount = 0
	local blueHumans = 0
	local redHumans = 0
	local colorIdx = 1
	for _, ps in pairs(playerStates) do
		humanCount += 1
		ps.score = 0
		ps.kills = 0
		ps.deaths = 0
		ps.killChainCount = 0
		if mode == "tdm" then
			if blueHumans <= redHumans then
				ps.team = "blue"
				ps.color = Constants.TEAM_COLORS.blue
				blueHumans += 1
			else
				ps.team = "red"
				ps.color = Constants.TEAM_COLORS.red
				redHumans += 1
			end
		else
			ps.team = "ffa_" .. ps.id
			ps.color = Constants.FFA_PALETTE[((colorIdx - 1) % #Constants.FFA_PALETTE) + 1]
			colorIdx += 1
		end
		updateLeaderstats(ps)
		respawnHuman(ps)
	end

	-- Fill remaining competitor slots up to 8 with NPC bots!
	local botCount = math.max(0, (built.layout.playerCount or Constants.MAX_COMPETITORS) - humanCount)
	BotService.spawnBots(botCount, mode, built, blueHumans, redHumans)

	local info = MapCatalog.get(validId)
	Remotes.Announcement:FireAllClients({
		title = info.name,
		subtitle = if mode == "tdm" then "TEAM DEATHMATCH — FIRST TO 8,000!" else "FREE-FOR-ALL — FIRST TO 5,000!",
		color = info.accent,
		sound = "powerup",
	})
	syncStateToAll()
end

finishMatch = function()
	if phase ~= "playing" then
		return
	end
	phase = "podium"
	phaseEndsAt = os.clock() + Constants.PODIUM_DURATION_SEC
	ProjectileService.clear()

	local board = buildScoreboard()
	local mapName = MapCatalog.get(currentMapId).name
	for i = 1, math.min(3, #board) do
		local entry = board[i]
		HallOfFameService.recordScore(entry.name, entry.score, mapName, entry.isHuman)
	end

	if currentMap then
		buildPodium(currentMap.podiumAnchor, board)
	end

	local top = board[1]
	local headline = if mode == "tdm"
		then (if teamScores.blue >= teamScores.red then "BLUE TEAM WINS!" else "RED TEAM WINS!")
		else (if top then top.name .. " WINS!" else "MATCH COMPLETE!")

	Remotes.Announcement:FireAllClients({
		title = headline,
		subtitle = if top then tostring(top.score) .. " PTS • HALL OF FAME UPDATED" else "",
		color = { 255, 212, 64 },
		sound = "star",
	})
	syncStateToAll()
end

local function beginMapVote()
	phase = "voting"
	phaseEndsAt = os.clock() + Constants.VOTE_DURATION_SEC
	table.clear(playerVotes)

	-- Pick 3 arena candidates different from current + Atrium option
	local pool = {}
	for _, id in ipairs(MapCatalog.ARENA_IDS) do
		if id ~= currentMapId and (not MapCatalog.get(id).secret or unlockedSecrets[id]) then
			table.insert(pool, id)
		end
	end
	for i = #pool, 2, -1 do
		local j = math.random(1, i)
		pool[i], pool[j] = pool[j], pool[i]
	end
	voteChoices = { pool[1], pool[2], pool[3], "atrium" }
	syncStateToAll()
end

-- Remote handlers
Remotes.FireWeapon.OnServerEvent:Connect(function(plr: Player, payload: any)
	local ps = playerStates[plr]
	if not ps or not ps.alive or (phase ~= "playing" and phase ~= "atrium") then
		return
	end
	if type(payload) ~= "table" then
		return
	end
	local weaponId = if type(payload.weaponId) == "string" then payload.weaponId else ps.weapon
	if not ps.owned[weaponId] then
		weaponId = "blaster"
	end
	local def = Weapons.get(weaponId)
	if not def.infiniteAmmo and (ps.ammo[weaponId] or 0) <= 0 then
		ps.weapon = Weapons.nextLoadedWeaponAfter(weaponId, ps.owned, ps.ammo)
		syncStateToAll()
		return
	end

	local now = os.clock()
	local effectiveRof = def.rof * (if weaponId == "blaster" and ps.ability.dual then 2 else 1)
	if weaponId == "blaster" and MonetizationService.hasPass(plr, "TURBO_BLASTER") then
		effectiveRof *= MonetizationConfig.TURBO_ROF_MULT
	end
	local minInterval = (1 / math.max(0.2, effectiveRof)) * 0.90
	if now - ps.lastFireTime < minInterval then return end
	if def.warmup then
		if not ps.chargeStart or now - ps.chargeStart < def.warmup - 0.05 then return end
		ps.chargeStart = nil
	end
	ps.lastFireTime = now
	ps.weapon = weaponId

	local charPos = getPlayerPos(ps)
	if not charPos then
		return
	end
	local origin = if typeof(payload.origin) == "Vector3" and (payload.origin - charPos).Magnitude < 16
		then payload.origin
		else charPos + Vector3.new(0, 2.2, 0)
	local dir = if typeof(payload.dir) == "Vector3" and payload.dir.Magnitude > 0.98 and payload.dir.Magnitude < 1.02
		then payload.dir.Unit
		else Vector3.new(0, 0, -1)

	if weaponId == "blaster" and ps.ability.dual then
		ps.ability.leftShot = not ps.ability.leftShot
		local right = dir:Cross(Vector3.yAxis)
		if right.Magnitude > 0.01 then origin += right.Unit * (if ps.ability.leftShot then -0.95 else 0.95) end
	end

	if not def.infiniteAmmo then
		ps.ammo[weaponId] = math.max(0, (ps.ammo[weaponId] or 1) - 1)
		if ps.ammo[weaponId] == 0 then
			ps.weapon = Weapons.nextLoadedWeaponAfter(weaponId, ps.owned, ps.ammo)
		end
	end

	local dmgMult = CombatRules.damageMultiplierForPowerup(ps.medalKind)
	ProjectileService.fire({
		id = ps.id,
		name = ps.name,
		team = ps.team,
		isHuman = true,
		player = plr,
		damageMult = dmgMult,
		colorOverride = MonetizationService.getSkinTrailColor(plr),
	}, weaponId, origin, dir)
end)

Remotes.SwitchWeapon.OnServerEvent:Connect(function(plr: Player, weaponId: any)
	local ps = playerStates[plr]
	if not ps or type(weaponId) ~= "string" then
		return
	end
	if ps.owned[weaponId] and (weaponId == "blaster" or (ps.ammo[weaponId] or 0) > 0) then
		ps.chargeStart = nil
		ps.weapon = weaponId
		syncStateToAll()
	end
end)

Remotes.WeaponCharge.OnServerEvent:Connect(function(player: Player, charging: any)
	local ps = playerStates[player]
	if not ps or not ps.alive or type(charging) ~= "boolean" then return end
	if charging and phase == "playing" and ps.weapon == "whomper" and (ps.ammo.whomper or 0) > 0 then
		ps.chargeStart = ps.chargeStart or os.clock()
	elseif not charging then
		ps.chargeStart = nil
	end
end)

Remotes.Traverse.OnServerEvent:Connect(function(player: Player, action: any, value: any)
	local ps = playerStates[player]
	local map = currentMap
	if not ps or not ps.alive or not map or (phase ~= "playing" and phase ~= "atrium") then return end
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then return end
	local state = ps.ability
	if action == "Grapple" and map.layout.grapple and state.grapple and os.clock() >= (state.grappleAt or 0) then
		state.grappleAt = os.clock() + 0.18
		ArenaMovement.grapple(map, root, state, value)
	elseif action == "Ascend" and type(value) == "boolean" then
		state.thrust = value
		state.climb = value
	elseif action == "Gallop" and map.layout.mounted and type(value) == "boolean" then
		state.galloping = value
	end
end)

Remotes.DoubleJump.OnServerEvent:Connect(function(plr: Player)
	local ps = playerStates[plr]
	local hasExo = MonetizationService.hasPass(plr, "EXO_BOOSTER")
	if not ps or not ps.alive or (ps.djumpTimer <= 0 and not hasExo) or ps.djumpUsedInAir then
		return
	end
	local char = plr.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if hrp then
		ps.djumpUsedInAir = true
		local v = hrp.AssemblyLinearVelocity
		hrp.AssemblyLinearVelocity = Vector3.new(v.X, 64, v.Z)
		Remotes.JumpPadFx:FireClient(plr)
	end
end)

Remotes.VoteMap.OnServerEvent:Connect(function(plr: Player, mapId: any)
	if phase ~= "voting" or type(mapId) ~= "string" then
		return
	end
	for _, cid in ipairs(voteChoices) do
		if cid == mapId then
			playerVotes[plr.UserId] = mapId
			syncStateToAll()
			return
		end
	end
end)

Remotes.LobbyAction.OnServerEvent:Connect(function(plr: Player, payload: any)
	if type(payload) ~= "table" then
		return
	end
	local action = payload.action
	if action == "toggleMode" then
		mode = if mode == "ffa" then "tdm" else "ffa"
		if currentMap and currentMap.modeSignLabel then
			currentMap.modeSignLabel.Text = if mode == "tdm" then "MODE: TEAM DEATHMATCH" else "MODE: FREE-FOR-ALL"
		end
		Remotes.Announcement:FireAllClients({
			title = if mode == "tdm" then "MODE: TEAM DEATHMATCH" else "MODE: FREE-FOR-ALL",
			subtitle = if mode == "tdm" then "Blue vs Red — first to 8,000 pts" else "Every blaster for themselves — first to 5,000 pts",
			color = { 48, 224, 255 },
			sound = "pickup",
		})
		syncStateToAll()
	elseif action == "launchMap" and type(payload.mapId) == "string" then
		local info = MapCatalog.MAPS[payload.mapId]
		if info and not info.isHub and (not info.secret or unlockedSecrets[payload.mapId]) then
			startMatch(payload.mapId)
		end
	elseif action == "startQuick" then
		local pool = {}
		for _, id in ipairs(MapCatalog.ARENA_IDS) do
			if not MapCatalog.get(id).secret or unlockedSecrets[id] then table.insert(pool, id) end
		end
		startMatch(pool[math.random(1, #pool)])
	elseif action == "backToAtrium" then
		enterAtrium()
	end
end)

-- Player Join / Leave lifecycle
local function onPlayerAdded(plr: Player)
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	ls.Parent = plr

	local sVal = Instance.new("IntValue")
	sVal.Name = "Score"
	sVal.Value = 0
	sVal.Parent = ls

	local kVal = Instance.new("IntValue")
	kVal.Name = "Kills"
	kVal.Value = 0
	kVal.Parent = ls

	local ps: PlayerCombat = {
		player = plr,
		id = "p_" .. tostring(plr.UserId),
		name = plr.DisplayName ~= "" and plr.DisplayName or plr.Name,
		team = "ffa_p_" .. tostring(plr.UserId),
		color = Constants.FFA_PALETTE[1],
		alive = true,
		respawnAt = 0,
		hp = Constants.MAX_HP,
		shield = 0,
		score = 0,
		kills = 0,
		deaths = 0,
		weapon = "blaster",
		owned = { blaster = true },
		ammo = { blaster = 999 },
		lastFireTime = 0,
		medalKind = nil,
		medalTimer = 0,
		speedTimer = 0,
		djumpTimer = 0,
		djumpUsedInAir = false,
		padCooldown = 0,
		portalCooldown = 0,
		killChainCount = 0,
		killChainExpires = 0,
		awards = {},
		ability = { fuel = 0, cooldown = 0, gallop = 15 },
	}
	playerStates[plr] = ps

	plr.CharacterAdded:Connect(function(char)
		task.defer(function()
			local hum = char:WaitForChild("Humanoid", 5) :: Humanoid?
			if hum then
				ArenaMovement.reset(ps)
				hum.StateChanged:Connect(function(_, newState)
					if newState == Enum.HumanoidStateType.Landed then
						ps.djumpUsedInAir = false
					end
				end)
			end
			applyPlayerMovementStats(ps)
			if currentMap then
				local sp = getSpawnPosition(ps.team, currentMap)
				local lookAt = if currentMapId == "atrium" or currentMapId == "hall" then Vector3.new(0, 4, 0) else Vector3.new(0, sp.Y, 0)
				teleportPlayer(ps, sp, lookAt)
			end
		end)
	end)

	Remotes.HallOfFameUpdate:FireClient(plr, HallOfFameService.getTop())
	task.spawn(function()
		MonetizationService.loadPlayerPasses(plr)
	end)
	syncStateToAll()
end

Players.PlayerAdded:Connect(onPlayerAdded)
for _, plr in ipairs(Players:GetPlayers()) do
	onPlayerAdded(plr)
end

Players.PlayerRemoving:Connect(function(plr: Player)
	playerStates[plr] = nil
	playerVotes[plr.UserId] = nil
	MonetizationService.onPlayerRemoving(plr)
end)

-- Wire Full Arcade Monetization Service callbacks (Gamepasses & Developer Products)
local wasLowGravEvent = false
MonetizationService.configure({
	onDoublePoints = function(buyer: Player, _dur: number)
		Remotes.Announcement:FireAllClients({
			title = "★ SERVER 2× POINTBLITZ (3 MIN)! ★",
			subtitle = buyer.DisplayName .. " doubled ALL PointBlast Orbs & Stars!",
			color = { 255, 212, 64 },
			sound = "star",
		})
		-- Spawn 3 instant bonus ★ Stars in the active arena!
		if phase == "playing" and currentMap and #currentMap.waypoints > 0 then
			for _ = 1, 3 do
				local wp = currentMap.waypoints[math.random(1, #currentMap.waypoints)]
				PickupService.spawnDrop("star", wp)
			end
		end
		syncStateToAll()
	end,
	onLowGravity = function(buyer: Player, _dur: number)
		workspace.Gravity = Constants.LOW_GRAVITY
		wasLowGravEvent = true
		Remotes.Announcement:FireAllClients({
			title = "🌙 SERVER MOON GRAVITY (3 MIN)!",
			subtitle = buyer.DisplayName .. " turned on Low-Gravity Chaos!",
			color = { 120, 216, 255 },
			sound = "powerup",
		})
		syncStateToAll()
	end,
	onMythicSupply = function(buyer: Player)
		local ps = playerStates[buyer]
		if not ps then
			return
		end
		ps.owned.whomper = true
		ps.owned.hyper = true
		ps.ammo.whomper = math.max(ps.ammo.whomper or 0, Weapons.get("whomper").pickupAmmo)
		ps.ammo.hyper = math.max(ps.ammo.hyper or 0, Weapons.get("hyper").pickupAmmo)
		ps.shield = Constants.MAX_SHIELD
		ps.weapon = "whomper"
		Remotes.Announcement:FireClient(buyer, {
			title = "MYTHIC SUPPLY DROP!",
			subtitle = "FULL WHOMPER + HYPERSTRIKE + 50 SHIELD!",
			color = { 255, 79, 160 },
			sound = "star",
		})
		syncStateToAll()
	end,
	onForceArena = function(buyer: Player, mapId: string)
		local info = MapCatalog.get(mapId)
		if info.secret then
			unlockedSecrets[mapId] = true
		end
		startMatch(mapId)
		Remotes.Announcement:FireAllClients({
			title = buyer.DisplayName .. " LAUNCHED " .. info.name .. "!",
			subtitle = "INSTANT ARENA OVERRIDE",
			color = info.accent,
			sound = "star",
		})
	end,
	onPassesChanged = function(plr: Player)
		local ps = playerStates[plr]
		if ps and ps.alive and MonetizationService.hasPass(plr, "EXO_BOOSTER") then
			ps.shield = math.max(ps.shield, MonetizationConfig.EXO_BONUS_SHIELD)
		end
		syncStateToAll()
	end,
})

-- Boot server into the Grand Atrium Hub!
HallOfFameService.loadFromCloud()
enterAtrium()

-- Master Heartbeat simulation loop
RunService.Heartbeat:Connect(function(dt: number)
	local clampedDt = math.min(dt, 0.05)
	local now = os.clock()
	local map = currentMap

	-- Maintain Server Moon Gravity event override & clean restoration on expiry
	local lowGravNow = MonetizationService.isLowGravActive(now)
	if lowGravNow then
		if workspace.Gravity ~= Constants.LOW_GRAVITY then
			workspace.Gravity = Constants.LOW_GRAVITY
		end
		wasLowGravEvent = true
	elseif wasLowGravEvent then
		wasLowGravEvent = false
		workspace.Gravity = if map then map.robloxGravity else MapCatalog.get(currentMapId).gravity
	end

	local occupants = {}
	if currentMapId == "sanctum" or currentMapId == "reef" or currentMapId == "fortress" or currentMapId == "tidebreaker" then
		for _, ps in pairs(playerStates) do
			local position = if ps.alive then getPlayerPos(ps) else nil
			if position then table.insert(occupants, position) end
		end
		for _, bot in ipairs(BotService.getAll()) do
			if bot.alive then table.insert(occupants, bot.pos) end
		end
	end
	local moves = MapLoader.step(now, occupants, clampedDt)
	if currentMapId == "tidebreaker" and map then
		local tide = map.folder:GetAttribute("TidePhase")
		if map.folder:GetAttribute("LastTideNotice") ~= tide then
			map.folder:SetAttribute("LastTideNotice", tide)
			if tide == "warning" then
				Remotes.Announcement:FireAllClients({
					title = "BREAKER INCOMING", subtitle = "REACH THE UPPER DECK", color = { 255, 180, 71 }, sound = "warning",
				})
			end
		end
	end

	-- Animate dynamic map pieces (jump pad halos, lifts, monorail, fountain orb, practice targets)
	if map then
		for _, mv in ipairs(map.movers) do
			mv.update(now)
		end
		for _, tg in ipairs(map.targets) do
			tg.part.CFrame = tg.baseCF * CFrame.new(0, 0, math.sin(now * tg.speed + tg.phase) * tg.ampX)
		end
	end

	-- Phase transitions
	if phase == "playing" then
		if now >= phaseEndsAt then
			finishMatch()
			return
		end
	elseif phase == "podium" then
		if now >= phaseEndsAt then
			beginMapVote()
			return
		end
	elseif phase == "voting" then
		if now >= phaseEndsAt then
			local bestId = voteChoices[1] or "arena"
			local bestVotes = -1
			local counts: { [string]: number } = {}
			for userId, choice in pairs(playerVotes) do
				local voter = Players:GetPlayerByUserId(userId)
				local weight = if voter and MonetizationService.hasPass(voter, "VIP_ARENA") then 2 else 1
				counts[choice] = (counts[choice] or 0) + weight
			end
			for _, cid in ipairs(voteChoices) do
				local c = counts[cid] or 0
				if c > bestVotes then
					bestVotes = c
					bestId = cid
				end
			end
			if bestId == "atrium" then
				enterAtrium()
			else
				startMatch(bestId)
			end
			return
		end
	end

	-- Step projectiles & pickups
	if phase == "playing" or phase == "atrium" then
		ProjectileService.step(clampedDt)
	end
	if phase == "playing" then
		PickupService.update(now)
		if map and (map.layout.cometField or map.layout.meteorShower or map.id == "tidebreaker") then
			ArenaEvents.step(map, now, clampedDt, getAllCombatTargets(), function(id, cause, damage)
				onApplyDamage({ id = "env", name = cause, team = "", isHuman = false, damageMult = 1 },
					id, damage, cause, false, 0)
			end)
		end
	end

	-- Update Human Players (timers, jump pads, pickups, portals, hazards, respawn)
	if map then
		local killY = if currentMap then currentMap.layout.killY * Constants.SCALE else MapCatalog.get(currentMapId).killY
		for _, ps in pairs(playerStates) do
			if ps.padCooldown > 0 then
				ps.padCooldown = math.max(0, ps.padCooldown - clampedDt)
			end
			if ps.portalCooldown > 0 then
				ps.portalCooldown = math.max(0, ps.portalCooldown - clampedDt)
			end

			if not ps.alive then
				if phase == "playing" and now >= ps.respawnAt then
					respawnHuman(ps)
				end
				continue
			end

			if ps.medalTimer > 0 then
				ps.medalTimer = math.max(0, ps.medalTimer - clampedDt)
				if ps.medalTimer == 0 then
					ps.medalKind = nil
				end
			end
			if ps.speedTimer > 0 then
				local prev = ps.speedTimer
				ps.speedTimer = math.max(0, ps.speedTimer - clampedDt)
				if prev > 0 and ps.speedTimer == 0 then
					applyPlayerMovementStats(ps)
				end
			end
			if ps.djumpTimer > 0 then
				ps.djumpTimer = math.max(0, ps.djumpTimer - clampedDt)
			end

			local char = ps.player.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
			if not hrp then
				continue
			end
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			ArenaMovement.carry(hrp, char :: Model, moves, (hum and hum.HipHeight or 2) + 2)
			local foot, damage, cause = ArenaMovement.step(map, ps, hrp, clampedDt, now)
			local pos = hrp.Position
			if phase == "playing" and foot.Y < killY and currentMapId ~= "bloom" then
				damage, cause = 10000, "The Void"
			end
			if phase == "playing" and damage > 0 then
				onApplyDamage({ id = "env", name = cause or "Hazard", team = "", isHuman = false, damageMult = 1 },
					ps.id, damage, cause or "Hazard", false, 0)
				if not ps.alive then continue end
			end

			if currentMapId == "atrium" then
				if (foot - MapPrimitives.v(0, 0, -12)).Magnitude < 7.1 and now >= (map.hatchUntil or 0) then
					map.hatchUntil = now + 6.5
				end
				if (foot - MapPrimitives.v(0, 0, 12)).Magnitude < 7.1 then
					map.secretUntil = now + 12
				end
				if now < (map.secretUntil or 0) and (foot - MapPrimitives.v(0, 0.5, 0)).Magnitude < 5.2 then
					map.secretUntil = 0
					teleportPlayer(ps, MapPrimitives.v(0, 423, 11), MapPrimitives.v(0, 420, 0))
					Remotes.JumpPadFx:FireClient(ps.player)
					continue
				elseif ps.ability.observatory and foot.Y < 402 * Constants.SCALE then
					ps.ability.observatory = nil
					teleportPlayer(ps, MapPrimitives.v(0, 19, 8))
					continue
				elseif foot.Y > 417 * Constants.SCALE then
					ps.ability.observatory = true
				end
			end

			-- Jump pads
			if ps.padCooldown <= 0 then
				for _, pad in ipairs(map.jumpPads) do
					if ArenaPhysics.padContains(pad, foot) then
						if hum then hum:ChangeState(Enum.HumanoidStateType.Freefall) end
						hrp.AssemblyLinearVelocity = pad.vel
						ps.padCooldown = 0.65
						ps.djumpUsedInAir = false
						Remotes.JumpPadFx:FireClient(ps.player)
						break
					end
				end
			end

			-- Atrium Portals & Mode Toggle Pad
			if phase == "atrium" and ps.portalCooldown <= 0 then
				for _, pt in ipairs(map.portals) do
					local d = foot - pt.pos
					if d.X * d.X + d.Z * d.Z <= pt.radius * pt.radius and math.abs(d.Y) < (pt.height or 9.6) then
						ps.portalCooldown = 1.6
						if pt.target == "mode" then
							mode = if mode == "ffa" then "tdm" else "ffa"
							if map.modeSignLabel then
								map.modeSignLabel.Text = if mode == "tdm" then "MODE: TEAM DEATHMATCH" else "MODE: FREE-FOR-ALL"
							end
							Remotes.Announcement:FireAllClients({
								title = if mode == "tdm" then "MODE: TEAM DEATHMATCH" else "MODE: FREE-FOR-ALL",
								subtitle = "STEP INTO ANY ARENA PORTAL TO LAUNCH!",
								color = { 48, 224, 255 },
								sound = "pickup",
							})
							syncStateToAll()
						elseif pt.target == "hall" then
							enterAtrium("hall")
							return
						elseif pt.target == "atrium" then
							enterAtrium()
							return
						elseif pt.target == "multiplayer" then
							multiplayerRotation = true
							beginMapVote()
							return
						else
							if MapCatalog.get(pt.target).secret then unlockedSecrets[pt.target] = true end
							startMatch(pt.target)
							return
						end
					end
				end
			end

			-- Arena Pickups & Hazards
			if phase == "playing" then
				PickupService.collectNear(pos, 7.6, function(pk)
					local applied = applyPickupToActor(ps :: any, pk)
					if applied then
						applyPlayerMovementStats(ps)
						updateLeaderstats(ps)
						syncStateToAll()
					end
					return applied
				end)

			elseif foot.Y < killY then
				-- Atrium safety return
				respawnHuman(ps)
			end
		end

		-- Step NPC Bots during active arena play!
		if phase == "playing" then
			local targets = getAllCombatTargets()
			BotService.step(
				clampedDt,
				now,
				map,
				targets,
				function(bot)
					return getSpawnPosition(bot.team, map)
				end,
				function(bot, hazardName)
					bot.deaths += 1
					BotService.killBot(bot, Constants.RESPAWN_TIME_SEC)
					Remotes.KillFeed:FireAllClients({
						killerId = "env",
						killerName = hazardName,
						victimId = bot.id,
						victimName = bot.name,
						weaponName = "HAZARD",
						isHeadshot = false,
						respawnSec = Constants.RESPAWN_TIME_SEC,
					})
				end,
				function(bot, pk)
					return applyPickupToActor(bot :: any, pk)
				end
			)
		end
	end

	-- Periodic state sync (~6 Hz)
	if now - lastSyncAt >= 0.16 then
		lastSyncAt = now
		syncStateToAll()
	end
end)
