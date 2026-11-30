--!strict
-- Arena selection and lighting.

export type MapInfo = {
	id: string,
	name: string,
	subtitle: string,
	accent: { number },
	gravity: number,
	walkSpeed: number,
	jumpPower: number,
	killY: number,
	clockTime: number,
	brightness: number,
	ambient: { number },
	outdoorAmbient: { number },
	fogColor: { number },
	fogEnd: number,
	isHub: boolean?,
	secret: boolean?,
}

local MapCatalog = {}

MapCatalog.ARENA_IDS = {
	"orrery", "arena", "fortress", "oldwest", "asteroids", "canopy", "mycelium",
	"city", "sanctum", "tidebreaker", "reef", "prism", "bloom", "solar", "olympus",
}

MapCatalog.MAPS = {
	atrium = {
		id = "atrium",
		name = "GRAND ATRIUM",
		subtitle = "Sunset conservatory lobby — walk through any portal to launch an arena!",
		accent = { 255, 200, 96 },
		gravity = 110,
		walkSpeed = 36,
		jumpPower = 58,
		killY = -120,
		clockTime = 17.4,
		brightness = 2.4,
		ambient = { 130, 118, 148 },
		outdoorAmbient = { 196, 152, 168 },
		fogColor = { 217, 156, 176 },
		fogEnd = 900,
		isHub = true,
	},
	arena = {
		id = "arena",
		name = "BLAST COMPLEX",
		subtitle = "Indoor labyrinth: crate maze, mezzanine, 3-tier atrium tower, lava pits, sunken basement & neon subway.",
		accent = { 232, 134, 48 },
		gravity = 110,
		walkSpeed = 32,
		jumpPower = 58,
		killY = -70,
		clockTime = 21.5,
		brightness = 2.1,
		ambient = { 96, 110, 145 },
		outdoorAmbient = { 62, 68, 108 },
		fogColor = { 25, 20, 61 },
		fogEnd = 740,
	},
	fortress = {
		id = "fortress",
		name = "FORTRESS FALLS",
		subtitle = "Royal canal fortress: 3 bridges, sniper corner towers, waterfall perch, shotgun sluice & Gold Medal keep.",
		accent = { 126, 108, 240 },
		gravity = 110,
		walkSpeed = 32,
		jumpPower = 58,
		killY = -65,
		clockTime = 14.5,
		brightness = 2.6,
		ambient = { 126, 134, 154 },
		outdoorAmbient = { 148, 164, 184 },
		fogColor = { 164, 208, 242 },
		fogEnd = 950,
	},
	asteroids = {
		id = "asteroids",
		name = "ASTEROID BELT",
		subtitle = "Low-gravity deep space station & floating basalt rocks around a ringed gas giant. Watch the void!",
		accent = { 112, 204, 255 },
		gravity = 34,
		walkSpeed = 36,
		jumpPower = 48,
		killY = -160,
		clockTime = 0.0,
		brightness = 2.0,
		ambient = { 82, 96, 134 },
		outdoorAmbient = { 66, 78, 120 },
		fogColor = { 8, 10, 24 },
		fogEnd = 1600,
	},
	canopy = {
		id = "canopy",
		name = "CANOPY",
		subtitle = "Giant redwood forest village: river paths, branch decks, treetop bridges & Golden Council Crown at 30m.",
		accent = { 94, 214, 118 },
		gravity = 110,
		walkSpeed = 32,
		jumpPower = 58,
		killY = -65,
		clockTime = 10.8,
		brightness = 2.5,
		ambient = { 98, 138, 102 },
		outdoorAmbient = { 132, 168, 126 },
		fogColor = { 146, 208, 178 },
		fogEnd = 920,
	},
	city = {
		id = "city",
		name = "NEON HEIGHTS",
		subtitle = "Synthwave night rooftops: 2 working tower lifts, moving monorail, skybridges & rooftop jump-pad skyline.",
		accent = { 255, 64, 168 },
		gravity = 110,
		walkSpeed = 32,
		jumpPower = 58,
		killY = -75,
		clockTime = 21.8,
		brightness = 1.95,
		ambient = { 84, 66, 132 },
		outdoorAmbient = { 76, 54, 128 },
		fogColor = { 34, 18, 68 },
		fogEnd = 980,
	},
} :: { [string]: MapInfo }

local HttpService = game:GetService("HttpService")
local index = HttpService:JSONDecode(require(script.Parent:WaitForChild("WebMapIndex")))
local hours = {
	orrery = 19, arena = 17, fortress = 14, oldwest = 16, asteroids = 0, canopy = 10,
	mycelium = 0, city = 21.8, sanctum = 22, tidebreaker = 16.4, reef = 12,
	prism = 0, bloom = 21, solar = 0, olympus = 16, hall = 20, atrium = 17.4,
}
for _, entry in ipairs(index) do
	local info = MapCatalog.MAPS[entry.id]
	if not info then
		local color = Color3.fromHex(entry.accent)
		info = table.clone(MapCatalog.MAPS.arena)
		info.accent = { color.R * 255, color.G * 255, color.B * 255 }
		MapCatalog.MAPS[entry.id] = info
	end
	info.id = entry.id
	info.name = entry.name
	info.subtitle = entry.subtitle or ""
	info.clockTime = (hours :: { [string]: number })[entry.id] or 14
	info.secret = entry.secret
	info.isHub = entry.id == "atrium" or entry.id == "hall"
end

function MapCatalog.get(id: string): MapInfo
	return MapCatalog.MAPS[id] or MapCatalog.MAPS.arena
end

return MapCatalog
