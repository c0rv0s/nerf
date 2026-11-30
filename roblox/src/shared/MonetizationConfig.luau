--!strict
-- Foam Arena Blast — Full Arcade Monetization Catalog (4 Gamepasses + 4 Dev Products + 6 Blaster Skins)
-- Pure config module (unit-testable with `luau` CLI). Live Roblox IDs are wired after Creator Hub creation.

export type GamepassDef = {
	key: string,
	id: number,
	name: string,
	price: number,
	badge: string,
	accent: { number },
	description: string,
}

export type ProductDef = {
	key: string,
	id: number,
	name: string,
	price: number,
	badge: string,
	accent: { number },
	description: string,
}

export type SkinDef = {
	id: string,
	name: string,
	requiredPass: string?, -- nil = free default
	bodyColor: { number },
	accentColor: { number },
	trailColor: { number },
	metal: boolean,
}

local MonetizationConfig = {}

-- Server event durations (seconds)
MonetizationConfig.DOUBLE_POINTS_DURATION = 180
MonetizationConfig.LOW_GRAV_DURATION = 180
MonetizationConfig.EXO_BONUS_SHIELD = 25
MonetizationConfig.TURBO_ROF_MULT = 1.55

MonetizationConfig.GAMEPASSES = {
	{
		key = "VIP_ARENA",
		id = 2101058241,
		name = "VIP Arena Club",
		price = 299,
		badge = "★ VIP",
		accent = { 255, 210, 56 },
		description = "[★ VIP] scoreboard crown, 2× Map Vote weight, +50% Match Coins & exclusive Gold-Chrome Blaster finish!",
	},
	{
		key = "NEON_SKINS",
		id = 2100230386,
		name = "Neon Skins & Trails Pack",
		price = 199,
		badge = "5 SKINS",
		accent = { 255, 72, 196 },
		description = "Unlock 5 animated neon blaster finishes & custom projectile trails: Cyber Synth, Solar Flare, Hyper Frost, Toxic Lime & Cosmic Void!",
	},
	{
		key = "TURBO_BLASTER",
		id = 2099426301,
		name = "Turbo Dual Secret Shots",
		price = 249,
		badge = "1.55× ROF",
		accent = { 255, 138, 42 },
		description = "Supercharge your infinite-ammo Secret Shot starter blaster to 1.55× rapid-fire speed!",
	},
	{
		key = "EXO_BOOSTER",
		id = 2098856293,
		name = "Exo-Booster Pass",
		price = 149,
		badge = "2× JUMP",
		accent = { 64, 224, 255 },
		description = "Spawn every life with +25 Bonus Shield AND permanent mid-air Double Jump across every arena!",
	},
} :: { GamepassDef }

MonetizationConfig.PRODUCTS = {
	{
		key = "SERVER_DOUBLE_POINTS",
		id = 3737705629,
		name = "Server 2× PointBlitz (3m)",
		price = 99,
		badge = "SERVER",
		accent = { 255, 212, 64 },
		description = "Double EVERY PointBlast Orb (up to +2,000!) & Secret Star (+1,000!) for the whole server for 3 minutes + spawns 3 bonus stars!",
	},
	{
		key = "SERVER_LOW_GRAV",
		id = 3737705728,
		name = "Server Moon Gravity (3m)",
		price = 75,
		badge = "SERVER",
		accent = { 120, 216, 255 },
		description = "Turn ANY arena into wild floaty Moon Gravity for every player in the lobby for 3 minutes!",
	},
	{
		key = "MYTHIC_SUPPLY",
		id = 3737705755,
		name = "Mythic Supply Drop",
		price = 49,
		badge = "LOADOUT",
		accent = { 255, 79, 160 },
		description = "Instantly equip full Whomper + Hyperstrike + 50 Shield for your current life!",
	},
	{
		key = "FORCE_ARENA",
		id = 3737705841,
		name = "Force Next Arena",
		price = 39,
		badge = "INSTANT",
		accent = { 109, 255, 138 },
		description = "Pick any arena below and launch the whole server straight into it immediately!",
	},
} :: { ProductDef }

MonetizationConfig.SKINS = {
	{
		id = "default",
		name = "Standard Arcade",
		requiredPass = nil,
		bodyColor = { 255, 128, 28 },
		accentColor = { 34, 46, 72 },
		trailColor = { 255, 160, 32 },
		metal = false,
	},
	{
		id = "vip_gold",
		name = "VIP Gold-Chrome",
		requiredPass = "VIP_ARENA",
		bodyColor = { 255, 206, 52 },
		accentColor = { 255, 248, 198 },
		trailColor = { 255, 224, 72 },
		metal = true,
	},
	{
		id = "cyber",
		name = "Cyber Synth",
		requiredPass = "NEON_SKINS",
		bodyColor = { 236, 46, 168 },
		accentColor = { 48, 238, 255 },
		trailColor = { 255, 64, 214 },
		metal = false,
	},
	{
		id = "solar",
		name = "Solar Flare",
		requiredPass = "NEON_SKINS",
		bodyColor = { 255, 114, 24 },
		accentColor = { 255, 232, 74 },
		trailColor = { 255, 178, 36 },
		metal = true,
	},
	{
		id = "frost",
		name = "Hyper Frost",
		requiredPass = "NEON_SKINS",
		bodyColor = { 78, 204, 255 },
		accentColor = { 226, 248, 255 },
		trailColor = { 126, 236, 255 },
		metal = true,
	},
	{
		id = "toxic",
		name = "Toxic Lime",
		requiredPass = "NEON_SKINS",
		bodyColor = { 42, 48, 58 },
		accentColor = { 128, 255, 48 },
		trailColor = { 138, 255, 58 },
		metal = false,
	},
	{
		id = "void",
		name = "Cosmic Void",
		requiredPass = "NEON_SKINS",
		bodyColor = { 56, 28, 116 },
		accentColor = { 186, 108, 255 },
		trailColor = { 172, 92, 255 },
		metal = true,
	},
} :: { SkinDef }

MonetizationConfig.PASS_BY_KEY = {} :: { [string]: GamepassDef }
MonetizationConfig.PASS_BY_ID = {} :: { [number]: GamepassDef }
for _, gp in ipairs(MonetizationConfig.GAMEPASSES) do
	MonetizationConfig.PASS_BY_KEY[gp.key] = gp
	if gp.id > 0 then
		MonetizationConfig.PASS_BY_ID[gp.id] = gp
	end
end

MonetizationConfig.PRODUCT_BY_KEY = {} :: { [string]: ProductDef }
MonetizationConfig.PRODUCT_BY_ID = {} :: { [number]: ProductDef }
for _, pr in ipairs(MonetizationConfig.PRODUCTS) do
	MonetizationConfig.PRODUCT_BY_KEY[pr.key] = pr
	if pr.id > 0 then
		MonetizationConfig.PRODUCT_BY_ID[pr.id] = pr
	end
end

MonetizationConfig.SKIN_BY_ID = {} :: { [string]: SkinDef }
for _, sk in ipairs(MonetizationConfig.SKINS) do
	MonetizationConfig.SKIN_BY_ID[sk.id] = sk
end

function MonetizationConfig.canEquipSkin(skinId: string, ownedPasses: { [string]: boolean }): boolean
	local sk = MonetizationConfig.SKIN_BY_ID[skinId]
	if not sk then
		return false
	end
	if not sk.requiredPass then
		return true
	end
	return ownedPasses[sk.requiredPass] == true
end

return MonetizationConfig
