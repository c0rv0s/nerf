--!strict
-- BotService — Smart Kinematic Foam Trooper Bots
-- Uses waypoint patrol, ballistic jump-pad / low-gravity hops, PointBlast orb racing,
-- weapon pickups, combat strafing, and real Head/Torso raycast hitboxes!

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Constants = require(ReplicatedStorage.Shared.Constants)
local Weapons = require(ReplicatedStorage.Shared.Weapons)
local ArenaPhysics = require(ReplicatedStorage.Shared.ArenaPhysics)
local BlasterModel = require(ReplicatedStorage.Shared.BlasterModel)
local MapPrimitives = require(script.Parent.MapData.MapPrimitives)
local PickupService = require(script.Parent.PickupService)
local ProjectileService = require(script.Parent.ProjectileService)

export type BotState = {
	id: string,
	name: string,
	team: string,
	color: { number },
	pos: Vector3,
	vel: Vector3,
	yaw: number,
	grounded: boolean,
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
	fireCooldown: number,
	medalKind: string?,
	medalTimer: number,
	speedTimer: number,
	djumpTimer: number,
	killChainCount: number,
	killChainExpires: number,
	goalPos: Vector3?,
	goalTimer: number,
	strafeSign: number,
	strafeTimer: number,
	padCooldown: number,
	stridePhase: number,
	ability: any,
	model: Model?,
	heldGun: Model?,
	heldGunId: string,
	hpBarFill: Frame?,
	medalTag: TextLabel?,
	parts: {
		torso: Part?,
		head: Part?,
		visor: Part?,
		leftLeg: Part?,
		rightLeg: Part?,
		leftArm: Part?,
		rightArm: Part?,
	},
}

local BotService = {}

local botsFolder: Folder? = nil
local bots: { BotState } = {}

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function makeBodyPart(
	parent: Instance,
	name: string,
	size: Vector3,
	color: Color3,
	mat: Enum.Material,
	botId: string,
	isHead: boolean,
	canQuery: boolean
): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = mat
	p.Anchored = true
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = canQuery
	p.CastShadow = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p:SetAttribute("BotId", botId)
	if isHead then
		p:SetAttribute("IsHead", true)
	end
	p.Parent = parent
	return p
end

local function buildBotRig(bot: BotState)
	if bot.model then
		bot.model:Destroy()
	end
	local col = rgb(bot.color)
	local m = Instance.new("Model")
	m.Name = bot.id
	m:SetAttribute("BotId", bot.id)

	local torso = makeBodyPart(m, "Torso", Vector3.new(2.2, 2.5, 1.3), col, Enum.Material.SmoothPlastic, bot.id, false, true)
	local head = makeBodyPart(m, "Head", Vector3.new(1.55, 1.55, 1.55), Color3.fromRGB(242, 200, 160), Enum.Material.SmoothPlastic, bot.id, true, true)
	head.Shape = Enum.PartType.Ball
	local visor = makeBodyPart(m, "Visor", Vector3.new(1.35, 0.45, 0.55), col, Enum.Material.Neon, bot.id, true, false)
	local leftLeg = makeBodyPart(m, "LeftLeg", Vector3.new(0.85, 2.0, 0.85), Color3.fromRGB(32, 38, 56), Enum.Material.SmoothPlastic, bot.id, false, true)
	local rightLeg = makeBodyPart(m, "RightLeg", Vector3.new(0.85, 2.0, 0.85), Color3.fromRGB(32, 38, 56), Enum.Material.SmoothPlastic, bot.id, false, true)
	local leftArm = makeBodyPart(m, "LeftArm", Vector3.new(0.75, 1.9, 0.75), col, Enum.Material.SmoothPlastic, bot.id, false, false)
	local rightArm = makeBodyPart(m, "RightArm", Vector3.new(0.75, 1.9, 0.75), col, Enum.Material.SmoothPlastic, bot.id, false, false)

	-- Overhead name + health bar billboard
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(120, 42)
	bb.StudsOffset = Vector3.new(0, 2.4, 0)
	bb.AlwaysOnTop = false
	bb.MaxDistance = 170
	bb.Parent = head

	local nameLbl = Instance.new("TextLabel")
	nameLbl.Size = UDim2.fromScale(1, 0.48)
	nameLbl.BackgroundTransparency = 1
	nameLbl.Font = Enum.Font.GothamBlack
	nameLbl.TextScaled = true
	nameLbl.TextColor3 = col
	nameLbl.TextStrokeTransparency = 0.2
	nameLbl.TextStrokeColor3 = Color3.fromRGB(10, 12, 24)
	nameLbl.Text = bot.name
	nameLbl.Parent = bb

	local barBg = Instance.new("Frame")
	barBg.Size = UDim2.fromScale(0.76, 0.18)
	barBg.Position = UDim2.fromScale(0.12, 0.54)
	barBg.BackgroundColor3 = Color3.fromRGB(18, 22, 36)
	barBg.BorderSizePixel = 0
	barBg.Parent = bb

	local barFill = Instance.new("Frame")
	barFill.Size = UDim2.fromScale(1, 1)
	barFill.BackgroundColor3 = Color3.fromRGB(72, 242, 130)
	barFill.BorderSizePixel = 0
	barFill.Parent = barBg

	local medalLbl = Instance.new("TextLabel")
	medalLbl.Size = UDim2.fromScale(1, 0.28)
	medalLbl.Position = UDim2.fromScale(0, 0.74)
	medalLbl.BackgroundTransparency = 1
	medalLbl.Font = Enum.Font.GothamBlack
	medalLbl.TextScaled = true
	medalLbl.TextColor3 = Color3.fromRGB(255, 212, 64)
	medalLbl.Text = ""
	medalLbl.Parent = bb

	m.PrimaryPart = torso
	if botsFolder then
		m.Parent = botsFolder
	end

	bot.model = m
	bot.hpBarFill = barFill
	bot.medalTag = medalLbl
	bot.parts = {
		torso = torso,
		head = head,
		visor = visor,
		leftLeg = leftLeg,
		rightLeg = rightLeg,
		leftArm = leftArm,
		rightArm = rightArm,
	}
	bot.heldGunId = ""
	bot.heldGun = nil
end

local function ensureBotWeaponVisual(bot: BotState)
	if not bot.model then
		return
	end
	local key = bot.weapon .. ":" .. (bot.medalKind or "none")
	if bot.heldGunId == key and bot.heldGun then
		return
	end
	if bot.heldGun then
		bot.heldGun:Destroy()
	end
	local gun = BlasterModel.build(bot.weapon, bot.medalKind)
	gun.Parent = bot.model
	for _, c in ipairs(gun:GetChildren()) do
		if c:IsA("BasePart") and c ~= gun.PrimaryPart then
			c:SetAttribute("LocalOffset", c.CFrame)
		end
	end
	bot.heldGun = gun
	bot.heldGunId = key
end

local function poseBot(bot: BotState, speedHoriz: number)
	if not bot.model or not bot.parts.torso then
		return
	end
	local base = CFrame.new(bot.pos) * CFrame.Angles(0, bot.yaw, 0)
	local swing = if speedHoriz > 4 then math.sin(bot.stridePhase) * 0.65 else 0

	local p = bot.parts
	if p.torso then
		p.torso.CFrame = base * CFrame.new(0, 3.1, 0)
	end
	if p.head then
		p.head.CFrame = base * CFrame.new(0, 5.15, 0)
	end
	if p.visor then
		p.visor.CFrame = base * CFrame.new(0, 5.25, -0.62)
	end
	if p.leftLeg then
		p.leftLeg.CFrame = base * CFrame.new(-0.55, 1.0, 0) * CFrame.Angles(swing, 0, 0)
	end
	if p.rightLeg then
		p.rightLeg.CFrame = base * CFrame.new(0.55, 1.0, 0) * CFrame.Angles(-swing, 0, 0)
	end
	if p.leftArm then
		p.leftArm.CFrame = base * CFrame.new(-1.45, 3.1, 0) * CFrame.Angles(-swing * 0.5, 0, 0)
	end
	if p.rightArm then
		p.rightArm.CFrame = base * CFrame.new(1.45, 3.25, -0.45) * CFrame.Angles(math.rad(72), 0, 0)
	end

	ensureBotWeaponVisual(bot)
	local gun = bot.heldGun
	if gun and gun.PrimaryPart then
		local gunCF = base * CFrame.new(1.5, 3.35, -1.25)
		gun.PrimaryPart.CFrame = gunCF
		for _, c in ipairs(gun:GetChildren()) do
			if c:IsA("BasePart") and c ~= gun.PrimaryPart then
				local rel = c:GetAttribute("LocalOffset")
				if typeof(rel) == "CFrame" then
					c.CFrame = gunCF * rel
				end
			end
		end
	end

	if bot.hpBarFill then
		local frac = math.clamp(bot.hp / Constants.MAX_HP, 0, 1)
		bot.hpBarFill.Size = UDim2.fromScale(frac, 1)
		bot.hpBarFill.BackgroundColor3 = if frac > 0.5
			then Color3.fromRGB(72, 242, 130)
			elseif frac > 0.25 then Color3.fromRGB(255, 198, 56)
			else Color3.fromRGB(255, 64, 72)
	end
	if bot.medalTag then
		if bot.medalKind == "gold" then
			bot.medalTag.Text = "★ GOLD 3x ★"
			bot.medalTag.TextColor3 = Color3.fromRGB(255, 212, 64)
		elseif bot.medalKind == "silver" then
			bot.medalTag.Text = "★ SILVER 2x ★"
			bot.medalTag.TextColor3 = Color3.fromRGB(214, 232, 255)
		else
			bot.medalTag.Text = ""
		end
	end
end

function BotService.clear()
	for _, b in ipairs(bots) do
		if b.model then
			b.model:Destroy()
		end
	end
	table.clear(bots)
	if botsFolder then
		botsFolder:Destroy()
		botsFolder = nil
	end
end

function BotService.spawnBots(count: number, mode: string, map: MapPrimitives.BuiltMap, blueStartCount: number, redStartCount: number)
	BotService.clear()
	local f = Instance.new("Folder")
	f.Name = "ArenaBots"
	f.Parent = workspace
	botsFolder = f

	local blueN = blueStartCount
	local redN = redStartCount

	for i = 1, count do
		local botId = "bot_" .. tostring(i)
		local name = Constants.BOT_NAMES[((i - 1) % #Constants.BOT_NAMES) + 1]
		local team = "ffa_" .. botId
		local color = Constants.FFA_PALETTE[((i) % #Constants.FFA_PALETTE) + 1]

		if mode == "tdm" then
			if blueN <= redN then
				team = "blue"
				color = Constants.TEAM_COLORS.blue
				blueN += 1
			else
				team = "red"
				color = Constants.TEAM_COLORS.red
				redN += 1
			end
		end

		local spawnPool = if team == "blue" and #map.spawns.blue > 0
			then map.spawns.blue
			elseif team == "red" and #map.spawns.red > 0 then map.spawns.red
			else map.spawns.ffa
		local sp = if #spawnPool > 0 then spawnPool[((i - 1) % #spawnPool) + 1] else Vector3.new(0, 12, 0)
		if map.id == "prism" then
			-- The web bots stay on the floor while players can use all six faces.
			local floorSpawns = {}
			for _, p in ipairs(spawnPool) do if p.Y < 3 then table.insert(floorSpawns, p) end end
			if #floorSpawns > 0 then sp = floorSpawns[(i - 1) % #floorSpawns + 1] end
		end

		local bot: BotState = {
			id = botId,
			name = name,
			team = team,
			color = color,
			pos = sp,
			vel = Vector3.zero,
			yaw = math.random() * math.pi * 2,
			grounded = true,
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
			fireCooldown = math.random() * 0.6,
			medalKind = nil,
			medalTimer = 0,
			speedTimer = 0,
			djumpTimer = 0,
			killChainCount = 0,
			killChainExpires = 0,
			goalPos = nil,
			goalTimer = 0,
			strafeSign = if i % 2 == 0 then 1 else -1,
			strafeTimer = 1.5,
			padCooldown = 0,
			stridePhase = i * 0.9,
			ability = {},
			model = nil,
			heldGun = nil,
			heldGunId = "",
			hpBarFill = nil,
			medalTag = nil,
			parts = {},
		}
		buildBotRig(bot)
		poseBot(bot, 0)
		table.insert(bots, bot)
	end
end

function BotService.getAll(): { BotState }
	return bots
end

function BotService.getById(id: string): BotState?
	for _, b in ipairs(bots) do
		if b.id == id then
			return b
		end
	end
	return nil
end

function BotService.killBot(bot: BotState, respawnSec: number)
	bot.alive = false
	bot.respawnAt = os.clock() + respawnSec
	bot.medalKind = nil
	bot.medalTimer = 0
	bot.speedTimer = 0
	bot.djumpTimer = 0
	if bot.model then
		bot.model.Parent = nil
	end
end

function BotService.respawnBot(bot: BotState, pos: Vector3)
	bot.alive = true
	bot.ability = {}
	bot.hp = Constants.MAX_HP
	bot.shield = 0
	bot.pos = pos
	bot.vel = Vector3.zero
	bot.weapon = "blaster"
	bot.owned = { blaster = true }
	bot.ammo = { blaster = 999 }
	bot.goalPos = nil
	bot.goalTimer = 0
	if bot.model and botsFolder then
		bot.model.Parent = botsFolder
	end
	poseBot(bot, 0)
end

function BotService.placeOnPodium(bot: BotState, standCF: CFrame)
	if bot.model and botsFolder then
		bot.model.Parent = botsFolder
	end
	bot.alive = true
	bot.pos = standCF.Position
	local _, yaw, _ = standCF:ToOrientation()
	bot.yaw = yaw
	poseBot(bot, 0)
end

local function pickGoal(bot: BotState, map: MapPrimitives.BuiltMap): Vector3?
	-- Priority 1: Nearby dropped PointBlast orb, Gold/Silver medal, Hidden Star, or Weapon!
	local bestPos: Vector3? = nil
	local bestScore = -1
	for _, pk in ipairs(PickupService.getAllActive()) do
		if pk.active then
			local d = (pk.pos - bot.pos).Magnitude
			if d < 160 then
				local weight = 0
				if pk.kind == "points" then
					weight = (pk.amount or 250) * 0.8
				elseif pk.kind == "gold" then
					weight = 650
				elseif pk.kind == "silver" or pk.kind == "star" then
					weight = 480
				elseif pk.kind == "weapon" or pk.kind == "drop" then
					local wid = pk.weapon or "scatter"
					weight = if not bot.owned[wid] then 340 else 90
				elseif pk.kind == "health" and bot.hp < 70 then
					weight = 380
				elseif pk.kind == "shield" and bot.shield < 20 then
					weight = 260
				end
				if weight > 0 then
					local score = weight / math.max(12, d)
					if score > bestScore then
						bestScore = score
						bestPos = pk.pos
					end
				end
			end
		end
	end
	if bestPos then
		return bestPos
	end

	-- Priority 2: Random waypoint across the arena
	if #map.waypoints > 0 then
		return map.waypoints[math.random(1, #map.waypoints)]
	end
	return nil
end

function BotService.step(
	dt: number,
	now: number,
	map: MapPrimitives.BuiltMap,
	targets: { ProjectileService.CombatTarget },
	getSpawnForBot: (BotState) -> Vector3,
	onBotHazardKill: (BotState, string) -> (),
	onBotCollectPickup: (BotState, PickupService.ActivePickup) -> boolean
)
	local arenaFolder = workspace:FindFirstChild("ActiveArena")
	local rayParams = RaycastParams.new()
	rayParams.FilterType = Enum.RaycastFilterType.Include
	rayParams.FilterDescendantsInstances = if arenaFolder then { arenaFolder } else {}

	local isLowGrav = map.robloxGravity < 60 and map.id ~= "prism"
	local killY = map.layout.killY * Constants.SCALE

	for _, bot in ipairs(bots) do
		if not bot.alive then
			if now >= bot.respawnAt then
				local spawn = getSpawnForBot(bot)
				if map.id == "prism" then
					for _, p in ipairs(map.spawns.ffa) do
						if p.Y < 3 then spawn = p break end
					end
				end
				BotService.respawnBot(bot, spawn)
			end
			continue
		end

		-- Timers
		if bot.medalTimer > 0 then
			bot.medalTimer = math.max(0, bot.medalTimer - dt)
			if bot.medalTimer == 0 then
				bot.medalKind = nil
			end
		end
		if bot.speedTimer > 0 then
			bot.speedTimer = math.max(0, bot.speedTimer - dt)
		end
		if bot.djumpTimer > 0 then
			bot.djumpTimer = math.max(0, bot.djumpTimer - dt)
		end
		if bot.padCooldown > 0 then
			bot.padCooldown = math.max(0, bot.padCooldown - dt)
		end
		if bot.fireCooldown > 0 then
			bot.fireCooldown = math.max(0, bot.fireCooldown - dt)
		end

		-- Choose best loaded weapon
		bot.weapon = Weapons.bestLoadedWeapon(bot.owned, bot.ammo)

		-- Find nearest visible enemy target
		local enemyTarget: ProjectileService.CombatTarget? = nil
		local bestDist = 230
		local eyePos = bot.pos + Vector3.new(0, 4.8, 0)
		for _, tgt in ipairs(targets) do
			if tgt.alive and tgt.id ~= bot.id then
				local sameTeam = (bot.team == "blue" or bot.team == "red") and tgt.team == bot.team
				if not sameTeam then
					local toT = tgt.pos - eyePos
					local dist = toT.Magnitude
					if dist < bestDist and dist > 2 then
						-- Check wall LOS
						local wallHit = workspace:Raycast(eyePos, toT, rayParams)
						if not wallHit then
							bestDist = dist
							enemyTarget = tgt
						end
					end
				end
			end
		end

		-- Goal selection
		bot.goalTimer -= dt
		if not bot.goalPos or bot.goalTimer <= 0 or (bot.goalPos - bot.pos).Magnitude < 9 then
			bot.goalPos = pickGoal(bot, map)
			bot.goalTimer = 2.2 + math.random() * 2.5
		end

		-- Desired horizontal movement
		local gravity = ArenaPhysics.gravity(map.layout, bot.pos)
		local water = ArenaPhysics.water(map.layout, bot.pos)
		local scale = if map.id == "bloom" then ArenaPhysics.bloomScale(bot.pos) else 1
		local baseSpeed = map.layout.speed * Constants.SCALE * scale * (if bot.speedTimer > 0 then Constants.SPEED_BOOST_MULT else 0.92)
		local moveDir = Vector3.zero

		if enemyTarget then
			local toEnemy = Vector3.new(enemyTarget.pos.X - bot.pos.X, 0, enemyTarget.pos.Z - bot.pos.Z)
			local flatDist = toEnemy.Magnitude
			local forward = if flatDist > 0.1 then toEnemy.Unit else Vector3.new(0, 0, -1)
			bot.yaw = math.atan2(-forward.X, -forward.Z)

			bot.strafeTimer -= dt
			if bot.strafeTimer <= 0 then
				bot.strafeSign = -bot.strafeSign
				bot.strafeTimer = 1.0 + math.random() * 1.4
			end
			local right = Vector3.new(-forward.Z, 0, forward.X)
			if flatDist > 55 then
				moveDir = (forward * 0.7 + right * (bot.strafeSign * 0.65)).Unit
			elseif flatDist < 22 then
				moveDir = (-forward * 0.5 + right * (bot.strafeSign * 0.85)).Unit
			else
				moveDir = right * bot.strafeSign
			end

			-- Fire weapon with fair arcade aim jitter!
			if bot.fireCooldown <= 0 then
				local wdef = Weapons.get(bot.weapon)
				local aimPoint = enemyTarget.pos + Vector3.new(
					(math.random() - 0.5) * 4.5,
					(math.random() - 0.5) * 3.2,
					(math.random() - 0.5) * 4.5
				)
				local aimDir = (aimPoint - eyePos).Unit
				local dmgMult = if bot.medalKind == "gold" then 3 elseif bot.medalKind == "silver" then 2 else 1
				ProjectileService.fire({
					id = bot.id,
					name = bot.name,
					team = bot.team,
					isHuman = false,
					player = nil,
					damageMult = dmgMult,
				}, bot.weapon, eyePos + aimDir * 2.2, aimDir)

				if not wdef.infiniteAmmo then
					bot.ammo[bot.weapon] = math.max(0, (bot.ammo[bot.weapon] or 1) - 1)
				end
				local cadence = if bot.ability.dual and bot.weapon == "blaster" then 2 else 1
				bot.fireCooldown = math.max(wdef.warmup or 0, (1 / math.max(0.3, wdef.rof * cadence)) * (1.28 + math.random() * 0.45))
			end
		elseif bot.goalPos then
			local waypoint = bot.goalPos
			local direct = waypoint - bot.pos
			if math.abs(direct.Y) > 7 and bot.grounded then
				local best = direct.Magnitude
				for _, link in ipairs(map.manualLinks) do
					local from, towards = link.a, link.b
					if (towards - bot.pos).Magnitude < (from - bot.pos).Magnitude and not link.jumpPad then
						from, towards = towards, from
					end
					local approach = (from - bot.pos).Magnitude
					local cost = approach + (towards - (bot.goalPos :: Vector3)).Magnitude
					if approach < 65 and cost < best then
						best = cost
						waypoint = if approach < 6 then towards else from
					end
				end
			end
			local toGoal = waypoint - bot.pos
			local flat = Vector3.new(toGoal.X, 0, toGoal.Z)
			if flat.Magnitude > 1.5 then
				moveDir = flat.Unit
				bot.yaw = math.atan2(-moveDir.X, -moveDir.Z)
			end
			-- Ballistic leap on Asteroid Belt or upward step
			if bot.grounded and ((isLowGrav and flat.Magnitude > 22) or toGoal.Y > 7) then
				local flightT = if isLowGrav then math.clamp(flat.Magnitude / 38, 0.9, 2.4) else 0.75
				local neededVy = (toGoal.Y + 0.5 * map.robloxGravity * flightT * flightT) / flightT
				bot.vel = Vector3.new(
					if isLowGrav then toGoal.X / flightT else moveDir.X * baseSpeed,
					math.clamp(neededVy, 38, 95),
					if isLowGrav then toGoal.Z / flightT else moveDir.Z * baseSpeed
				)
				bot.grounded = false
			end
		end

		-- Horizontal motion + simple wall avoidance
		if water then
			local goal = bot.goalPos or bot.pos
			local surface = water.surfaceY * Constants.SCALE
			local targetY = math.min(surface + 1, math.max(surface - 14, goal.Y + 1))
			local vy = math.clamp((targetY - bot.pos.Y) * 2, -13, 18)
			bot.vel = moveDir * baseSpeed * 0.7 + Vector3.new(0, vy, 0)
			if not workspace:Raycast(bot.pos + Vector3.new(0, 1.8, 0), bot.vel * dt, rayParams) then
				bot.pos += bot.vel * dt
			end
			bot.grounded = false
		elseif bot.grounded then
			local stepHoriz = moveDir * baseSpeed * dt
			if stepHoriz.Magnitude > 0.01 then
				local wallCheck = workspace:Raycast(bot.pos + Vector3.new(0, 3.2, 0), moveDir * 4.2, rayParams)
				if wallCheck then
					-- Slide along wall or pick fresh waypoint
					local slide = moveDir - wallCheck.Normal * moveDir:Dot(wallCheck.Normal)
					if slide.Magnitude > 0.2 then
						stepHoriz = slide.Unit * baseSpeed * dt
					else
						stepHoriz = Vector3.zero
						bot.goalTimer = 0
					end
				end
			end
			bot.pos = bot.pos + stepHoriz
			bot.vel = Vector3.new(moveDir.X * baseSpeed, 0, moveDir.Z * baseSpeed)
		else
			local thrust = 0
			if bot.ability.jetpack and bot.goalPos and bot.goalPos.Y > bot.pos.Y + 6 then
				local state = bot.ability
				state.cooldown = math.max(0, (state.cooldown or 0) - dt)
				if state.cooldown == 0 then
					if state.fuel <= 0 then state.fuel = 8 end
					state.fuel -= dt
					if state.fuel <= 0 then state.cooldown = 4 end
					if bot.vel.Y < 36 then thrust = 120 end
				end
			end
			bot.vel += Vector3.new(0, (thrust - gravity) * dt, 0)
			if map.id == "bloom" and bot.vel.Y < -85 * scale then
				bot.vel = Vector3.new(bot.vel.X, -85 * scale, bot.vel.Z)
			end
			bot.pos = bot.pos + bot.vel * dt
		end

		-- Ground snap raycast
		local downHit = workspace:Raycast(bot.pos + Vector3.new(0, 4.8, 0), Vector3.new(0, -9.5, 0), rayParams)
		if downHit and not water and bot.vel.Y <= 4 then
			bot.pos = Vector3.new(bot.pos.X, downHit.Position.Y, bot.pos.Z)
			bot.vel = Vector3.new(bot.vel.X, 0, bot.vel.Z)
			bot.grounded = true
		elseif not downHit then
			bot.grounded = false
		end

		-- Jump pads
		if bot.padCooldown <= 0 then
			for _, pad in ipairs(map.jumpPads) do
				if not pad.playersOnly then
					if ArenaPhysics.padContains(pad, bot.pos) then
						bot.vel = pad.vel
						bot.grounded = false
						bot.padCooldown = 0.85
						break
					end
				end
			end
		end

		-- Pickups collection
		PickupService.collectNear(bot.pos, 7.2, function(pk)
			return onBotCollectPickup(bot, pk)
		end)

		if map.id == "bloom" then
			local factor = ArenaPhysics.bloomCross(bot.pos)
			if factor ~= 1 then
				bot.pos *= factor
				bot.vel *= factor
				bot.goalPos = nil
			end
		end
		local damage, cause, bypass = 0, "Lava", false
		if bot.pos.Y < killY and map.id ~= "bloom" then
			damage, cause = 10000, "Void"
		elseif ArenaPhysics.lava(map.layout, bot.pos) then
			damage = 34 * dt
		elseif water then
			bot.ability.breath = if bot.pos.Y + 4.8 < water.surfaceY * Constants.SCALE
				then (bot.ability.breath or 0) + dt else 0
			if bot.ability.breath > 30 then damage, cause, bypass = 5 * dt, "Drowning", true end
		end
		if not water then bot.ability.breath = 0 end
		if damage > 0 then
			local shield = if bypass then 0 else math.min(bot.shield, damage)
			bot.shield -= shield
			bot.hp -= damage - shield
			if bot.hp <= 0 then onBotHazardKill(bot, cause) end
		end

		if bot.alive then
			local horizSpeed = Vector3.new(bot.vel.X, 0, bot.vel.Z).Magnitude
			bot.stridePhase += dt * (horizSpeed * 0.35)
			poseBot(bot, horizSpeed)
		end
	end
end

return BotService
