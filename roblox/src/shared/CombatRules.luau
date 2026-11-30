--!strict
-- Foam Arena Blast — Pure Combat & PointBlast Scoring Rules
-- Kept completely Roblox-API-free so it can be unit-tested headlessly with `luau`!

local Constants = require(script.Parent.Constants)

local CombatRules = {}

export type ShieldResolution = {
	rawDamage: number,
	absorbed: number,
	shield: number,
	hp: number,
}

export type LongShotAward = {
	key: string,
	title: string,
	subtitle: string,
	color: { number },
}

function CombatRules.damageMultiplierForPowerup(kind: string?): number
	if kind == "gold" then
		return 3
	elseif kind == "silver" then
		return 2
	end
	return 1
end

function CombatRules.resolveShieldedDamage(
	hp: number,
	shield: number,
	rawDamage: number,
	bypassShield: boolean?
): ShieldResolution
	local damage = math.max(0, rawDamage or 0)
	local currentHp = math.max(0, hp or 0)
	local currentShield = math.max(0, shield or 0)
	local absorbed = if bypassShield then 0 else math.min(currentShield, damage)
	return {
		rawDamage = damage,
		absorbed = absorbed,
		shield = currentShield - absorbed,
		hp = currentHp - (damage - absorbed),
	}
end

-- PointBlast drop value scales with victim's standing:
-- 1st = 1000, 2nd = 750, 3rd = 500, otherwise (or score == 0) = 250
function CombatRules.pointOrbValueForVictim(victimScore: number, allScores: { number }): number
	if victimScore <= 0 then
		return 250
	end
	local greater = 0
	for _, s in ipairs(allScores) do
		if s > victimScore then
			greater += 1
		end
	end
	if greater == 0 then
		return 1000
	elseif greater == 1 then
		return 750
	elseif greater == 2 then
		return 500
	end
	return 250
end

-- Convert Roblox studs to meters using SCALE = 3.0 and evaluate Long Shot / Dead Eye awards
function CombatRules.longShotAwardForStuds(distanceStuds: number): LongShotAward?
	if distanceStuds ~= distanceStuds or distanceStuds <= 0 then
		return nil
	end
	local metres = distanceStuds / Constants.SCALE
	local display = tostring(math.floor(metres)) .. "M"
	if metres > 500 then
		return {
			key = "deadEye500",
			title = display .. " DEAD EYE!",
			subtitle = "EXTREME-RANGE PRECISION",
			color = { 181, 124, 255 },
		}
	elseif metres > 100 then
		return {
			key = "longShot100",
			title = display .. " LONG SHOT!",
			subtitle = "LONG RANGE PRECISION",
			color = { 142, 247, 168 },
		}
	end
	return nil
end

function CombatRules.multiKillLabel(burstCount: number): string?
	local capped = math.min(7, math.floor(burstCount))
	return Constants.KILL_AWARD_LABELS[capped]
end

-- Compute Ballzooka / Whomper splash damage
function CombatRules.splashDamage(
	distanceStuds: number,
	radiusStuds: number,
	maxSplashDmg: number,
	flatSplash: boolean?
): number
	if distanceStuds > radiusStuds or radiusStuds <= 0 then
		return 0
	end
	if flatSplash then
		return maxSplashDmg
	end
	local factor = 1 - (distanceStuds / radiusStuds) * 0.65
	return math.max(1, math.floor(maxSplashDmg * factor + 0.5))
end

return CombatRules
