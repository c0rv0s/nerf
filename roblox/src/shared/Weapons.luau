--!strict
-- Foam blaster rules and weapon selection.

local Constants = require(script.Parent:WaitForChild("Constants"))

export type WeaponDef = {
	id: string,
	name: string,
	slot: number,
	dmg: number,
	rof: number,
	speed: number, -- studs/sec (web m/s * SCALE)
	spread: number,
	pellets: number,
	infiniteAmmo: boolean,
	pickupAmmo: number,
	maxAmmo: number,
	color: { number }, -- RGB 0..255
	bodyColor: { number }, -- Shell primary color RGB
	accentColor: { number }, -- Shell secondary trim RGB
	size: number, -- projectile visual radius in studs
	disc: boolean?,
	bounce: number?,
	bounceDmgGain: number?,
	homingRange: number?,
	homingTurn: number?,
	homingTurnGain: number?,
	life: number?,
	explodeOnExpiry: boolean?,
	floorRestitution: number?,
	wallRestitution: number?,
	bounceFriction: number?,
	minBounceSpeed: number?,
	beamBounces: number?,
	beamRange: number?,
	beamLife: number?,
	beamInterval: number?,
	chainRange: number?,
	chainCount: number?,
	chainDamage: number?,
	splash: number?, -- studs
	splashDmg: number?,
	flatSplash: boolean?,
	splashExcludesDirect: boolean?,
	gravity: boolean?,
	warmup: number?,
	pierce: number?,
	headshotDmg: number?,
	split: number?,
	childDmg: number?,
	childSpeed: number?,
	childBounce: number?,
	trail: boolean?,
	recoil: number,
	cameraKick: number,
}

local S = Constants.SCALE

local Weapons = {}

Weapons.ORDER = {
	"blaster",
	"scatter",
	"pulsar",
	"sidewinder",
	"zooka",
	"hyper",
	"parasite",
	"whomper",
	"loophole",
	"refractor",
	"thunderbolt",
}

Weapons.DEFS = {
	blaster = {
		id = "blaster",
		name = "SECRET SHOT",
		slot = 1,
		dmg = 12,
		rof = 3.2,
		speed = 65 * S,
		spread = 0.012,
		pellets = 1,
		infiniteAmmo = true,
		pickupAmmo = 0,
		maxAmmo = 999,
		color = { 255, 160, 32 },
		bodyColor = { 255, 128, 28 },
		accentColor = { 34, 46, 72 },
		size = 0.42,
		trail = false,
		recoil = 0.62,
		cameraKick = 0.008,
	},
	scatter = {
		id = "scatter",
		name = "SCATTERBLAST",
		slot = 2,
		dmg = 9,
		rof = 1.1,
		speed = 90 * S,
		spread = 0.07,
		pellets = 6,
		infiniteAmmo = false,
		pickupAmmo = 12,
		maxAmmo = 36,
		color = { 64, 208, 255 },
		bodyColor = { 38, 152, 232 },
		accentColor = { 255, 198, 42 },
		size = 0.36,
		trail = false,
		recoil = 1.35,
		cameraKick = 0.024,
	},
	pulsar = {
		id = "pulsar",
		name = "PULSATOR",
		slot = 3,
		dmg = 7,
		rof = 9.0,
		speed = 75 * S,
		spread = 0.035,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 60,
		maxAmmo = 180,
		color = { 176, 96, 255 },
		bodyColor = { 126, 62, 214 },
		accentColor = { 76, 238, 255 },
		size = 0.32,
		trail = false,
		recoil = 0.34,
		cameraKick = 0.006,
	},
	sidewinder = {
		id = "sidewinder",
		name = "SIDEWINDER",
		slot = 4,
		dmg = 18,
		rof = 1.6,
		speed = 55 * S,
		spread = 0.01,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 10,
		maxAmmo = 30,
		color = { 138, 255, 48 },
		bodyColor = { 56, 178, 72 },
		accentColor = { 244, 255, 74 },
		size = 0.58,
		disc = true,
		bounce = 6,
		bounceDmgGain = 5,
		homingTurnGain = 0.04,
		homingRange = 38 * S,
		homingTurn = 0.58,
		trail = true,
		recoil = 0.82,
		cameraKick = 0.014,
	},
	zooka = {
		id = "zooka",
		name = "BALLZOOKA",
		slot = 5,
		dmg = 42,
		rof = 0.8,
		speed = 38 * S,
		spread = 0.005,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 6,
		maxAmmo = 18,
		color = { 255, 224, 64 },
		bodyColor = { 242, 186, 28 },
		accentColor = { 42, 54, 78 },
		size = 1.05,
		splash = 5.5 * S,
		splashDmg = 38,
		gravity = true,
		trail = true,
		recoil = 1.55,
		cameraKick = 0.03,
	},
	hyper = {
		id = "hyper",
		name = "HYPERSTRIKE",
		slot = 6,
		dmg = 68,
		rof = 0.7,
		speed = 420 * S,
		spread = 0.001,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 5,
		maxAmmo = 15,
		color = { 255, 48, 80 },
		bodyColor = { 220, 38, 66 },
		accentColor = { 235, 240, 250 },
		size = 0.36,
		pierce = 2,
		headshotDmg = 175,
		trail = true,
		recoil = 1.15,
		cameraKick = 0.022,
	},
	parasite = {
		id = "parasite",
		name = "PARASITE",
		slot = 7,
		dmg = 24,
		rof = 0.95,
		speed = 130 * S,
		spread = 0.006,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 8,
		maxAmmo = 24,
		color = { 0, 245, 212 },
		bodyColor = { 22, 168, 162 },
		accentColor = { 255, 110, 224 },
		size = 0.44,
		bounce = 1,
		split = 6,
		childDmg = 16,
		childSpeed = 105 * S,
		childBounce = 2,
		homingRange = 38 * S,
		homingTurn = 0.58,
		trail = true,
		recoil = 0.92,
		cameraKick = 0.016,
	},
	whomper = {
		id = "whomper",
		name = "WHOMPER",
		slot = 8,
		dmg = 135,
		rof = 0.33,
		speed = 42 * S,
		spread = 0.004,
		pellets = 1,
		infiniteAmmo = false,
		pickupAmmo = 4,
		maxAmmo = 12,
		color = { 255, 79, 160 },
		bodyColor = { 216, 44, 138 },
		accentColor = { 255, 226, 68 },
		size = 0.84 * S,
		warmup = 3,
		splash = 10 * S,
		splashDmg = 85,
		flatSplash = true,
		splashExcludesDirect = true,
		trail = true,
		recoil = 1.8,
		cameraKick = 0.04,
	},
	loophole = {
		id = "loophole", name = "LOOPHOLE", slot = 5, dmg = 38, rof = 0.72,
		speed = 34 * S, spread = 0.006, pellets = 1, infiniteAmmo = false, pickupAmmo = 6, maxAmmo = 18,
		color = { 121, 255, 22 }, bodyColor = { 44, 64, 21 }, accentColor = { 171, 214, 66 },
		size = 0.52 * S, splash = 6.2 * S, splashDmg = 38, gravity = true, trail = true,
		bounce = math.huge, floorRestitution = 0.46, wallRestitution = 0.82, bounceFriction = 0.985,
		minBounceSpeed = 2.5 * S, life = 8, explodeOnExpiry = true, recoil = 1.55, cameraKick = 0.016,
	},
	refractor = {
		id = "refractor", name = "REFRACTOR", slot = 9, dmg = 22, rof = 0.5,
		speed = 0, spread = 0, pellets = 1, infiniteAmmo = false, pickupAmmo = 5, maxAmmo = 15,
		color = { 255, 79, 247 }, bodyColor = { 105, 56, 166 }, accentColor = { 222, 153, 255 },
		size = 0.09 * S, beamBounces = 8, beamRange = 130 * S, beamLife = 2.8, beamInterval = 0.4,
		recoil = 0.7, cameraKick = 0.006,
	},
	thunderbolt = {
		id = "thunderbolt", name = "THUNDERBOLT", slot = 9, dmg = 46, rof = 0.62,
		speed = 165 * S, spread = 0.002, pellets = 1, infiniteAmmo = false, pickupAmmo = 4, maxAmmo = 12,
		color = { 255, 212, 59 }, bodyColor = { 220, 139, 39 }, accentColor = { 255, 240, 167 },
		size = 0.18 * S, chainRange = 17 * S, chainCount = 3, chainDamage = 27,
		homingRange = 38 * S, homingTurn = 0.58, trail = true, recoil = 1.45, cameraKick = 0.016,
	},
} :: { [string]: WeaponDef }

Weapons.BY_SLOT = {} :: { [number]: string }
for _, id in ipairs(Weapons.ORDER) do
	local def = Weapons.DEFS[id]
	Weapons.BY_SLOT[def.slot] = Weapons.BY_SLOT[def.slot] or id
end

function Weapons.loadedInSlot(slot: number, owned: { [string]: boolean }, ammo: { [string]: number }): string?
	for _, id in ipairs(Weapons.ORDER) do
		local def = Weapons.DEFS[id]
		if def.slot == slot and owned[id] and (def.infiniteAmmo or (ammo[id] or 0) > 0) then return id end
	end
	return nil
end

function Weapons.get(id: string): WeaponDef
	return Weapons.DEFS[id] or Weapons.DEFS.blaster
end

function Weapons.nextLoadedWeaponAfter(
	currentId: string,
	owned: { [string]: boolean },
	ammo: { [string]: number }
): string
	local startIdx = 1
	for i, id in ipairs(Weapons.ORDER) do
		if id == currentId then
			startIdx = i
			break
		end
	end
	local n = #Weapons.ORDER
	for offset = 1, n - 1 do
		local idx = ((startIdx - 1 + offset) % n) + 1
		local id = Weapons.ORDER[idx]
		if id ~= "blaster" and owned[id] and (ammo[id] or 0) > 0 then
			return id
		end
	end
	return "blaster"
end

function Weapons.bestLoadedWeapon(owned: { [string]: boolean }, ammo: { [string]: number }): string
	local priority = { "thunderbolt", "refractor", "whomper", "loophole", "hyper", "parasite", "zooka", "sidewinder", "pulsar", "scatter", "blaster" }
	for _, id in ipairs(priority) do
		if id == "blaster" then
			return "blaster"
		end
		if owned[id] and (ammo[id] or 0) > 0 then
			return id
		end
	end
	return "blaster"
end

return Weapons
