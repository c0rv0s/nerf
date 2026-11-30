--!strict
-- Foam Arena Blast — Core Game Constants & Shared Tunables

local Constants = {}

Constants.GAME_TITLE = "FOAM ARENA BLAST"

-- World conversion: 1 meter in the web game = 3.0 Roblox studs
Constants.SCALE = 3.0

-- Player combat & movement defaults
Constants.MAX_HP = 100
Constants.MAX_SHIELD = 50
Constants.BASE_WALK_SPEED = 32
Constants.SPEED_BOOST_MULT = 1.45
Constants.BASE_JUMP_POWER = 58
Constants.NORMAL_GRAVITY = 110
Constants.LOW_GRAVITY = 34 -- Asteroid Belt floaty moon gravity

-- Match flow & scoring
Constants.MAX_COMPETITORS = 8
Constants.FFA_SCORE_LIMIT = 5000
Constants.TDM_SCORE_LIMIT = 8000
Constants.MATCH_DURATION_SEC = 300 -- 5 minutes
Constants.VOTE_DURATION_SEC = 10
Constants.PODIUM_DURATION_SEC = 12
Constants.RESPAWN_TIME_SEC = 3.0
Constants.MULTI_KILL_WINDOW_SEC = 2.75

-- PointBlast orb rewards by victim rank (1st, 2nd, 3rd, other)
Constants.POINT_ORB_VALUES = { 1000, 750, 500, 250 }
Constants.STAR_POINTS = 500
Constants.TARGET_POINTS = 100

-- Pickup respawn times (seconds)
Constants.PICKUP_RESPAWN = {
	weapon = 18,
	ammo = 14,
	health = 16,
	shield = 40,
	star = 45,
	gold = 60,
	silver = 50,
	speed = 45,
	djump = 45,
	jetpack = 60,
	grapple = 60,
	["dual-blaster"] = 15,
}

-- Powerup durations (seconds)
Constants.MEDAL_DURATION = 30
Constants.SPEED_DURATION = 20
Constants.DJUMP_DURATION = 25
Constants.TEMP_DROP_LIFETIME = 28

-- Health kit heal amount
Constants.HEALTH_KIT_HEAL = 30
Constants.SHIELD_ORB_AMOUNT = 50

-- Award labels
Constants.KILL_AWARD_LABELS = {
	[2] = "DOUBLE KILL",
	[3] = "TRIPLE KILL",
	[4] = "QUAD KILL",
	[5] = "PENTA KILL",
	[6] = "HEXA KILL",
	[7] = "SEPTUPLE KILL",
}

-- Bot roster (faithful to original arcade opponents)
Constants.BOT_NAMES = {
	"Whiplash",
	"Tornado",
	"Cyclone",
	"Vortex",
	"Blitz",
	"Comet",
	"Turbo",
	"Zapper",
	"Meteor",
	"Riptide",
	"Nova",
	"Quake",
	"Phantom",
	"Rocket",
	"Tempest",
	"Ember",
}

-- Vibrant FFA competitor palette (RGB 0..255)
Constants.FFA_PALETTE = {
	{ 92, 179, 255 },
	{ 255, 92, 92 },
	{ 109, 255, 109 },
	{ 255, 140, 230 },
	{ 77, 255, 210 },
	{ 255, 156, 64 },
	{ 176, 109, 255 },
	{ 255, 209, 102 },
}

Constants.TEAM_COLORS = {
	blue = { 66, 165, 255 },
	red = { 255, 82, 82 },
}

-- Point orb colors by value (RGB 0..255)
Constants.POINT_COLORS = {
	[1000] = { 255, 210, 60 },
	[750] = { 255, 156, 64 },
	[500] = { 200, 106, 255 },
	[250] = { 77, 255, 210 },
}

return Constants
