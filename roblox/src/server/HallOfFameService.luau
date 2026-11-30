--!strict
-- HallOfFameService — Persistent OrderedDataStore Top-20 Leaderboard + Atrium 3D Wall Display

local DataStoreService = game:GetService("DataStoreService")
local Remotes = require(script.Parent.Remotes)

export type HofEntry = {
	name: string,
	score: number,
	mapName: string,
}

local HallOfFameService = {}

local STORE_NAME = "FoamArenaBlast_HOF_v1"
local orderedStore: OrderedDataStore? = nil

pcall(function()
	orderedStore = DataStoreService:GetOrderedDataStore(STORE_NAME)
end)

-- Arcade starter records so the Grand Atrium Hall of Fame looks electric on Day 1
local entries: { HofEntry } = {
	{ name = "Whiplash", score = 5250, mapName = "BLAST COMPLEX" },
	{ name = "Tornado", score = 4750, mapName = "FORTRESS FALLS" },
	{ name = "Vortex", score = 4500, mapName = "NEON HEIGHTS" },
	{ name = "Nova", score = 4000, mapName = "ASTEROID BELT" },
	{ name = "Cyclone", score = 3750, mapName = "CANOPY" },
	{ name = "Blitz", score = 3250, mapName = "BLAST COMPLEX" },
	{ name = "Comet", score = 2750, mapName = "ASTEROID BELT" },
	{ name = "Turbo", score = 2500, mapName = "FORTRESS FALLS" },
}

local function sortAndTrim()
	table.sort(entries, function(a, b)
		return a.score > b.score
	end)
	while #entries > 15 do
		table.remove(entries)
	end
end

function HallOfFameService.loadFromCloud()
	if not orderedStore then
		return
	end
	local ok, pages = pcall(function()
		return (orderedStore :: OrderedDataStore):GetSortedAsync(false, 15)
	end)
	if not ok or not pages then
		return
	end
	local okPage, current = pcall(function()
		return pages:GetCurrentPage()
	end)
	if not okPage or type(current) ~= "table" then
		return
	end
	for _, row in ipairs(current) do
		local key = tostring(row.key or "")
		local score = tonumber(row.value) or 0
		if score > 0 then
			-- Key format: "PlayerName|MAP NAME" or "PlayerName"
			local parts = string.split(key, "|")
			local playerName = parts[1] or "Champion"
			local mapName = parts[2] or "ARENA"
			local found = false
			for _, e in ipairs(entries) do
				if e.name == playerName and e.score == score then
					found = true
					break
				end
			end
			if not found then
				table.insert(entries, { name = playerName, score = score, mapName = mapName })
			end
		end
	end
	sortAndTrim()
end

function HallOfFameService.recordScore(playerName: string, score: number, mapName: string, isHuman: boolean)
	local rounded = math.floor(score)
	if rounded < 500 then
		return
	end

	-- Update local session cache
	local existingIdx: number? = nil
	for i, e in ipairs(entries) do
		if e.name == playerName then
			existingIdx = i
			break
		end
	end
	if existingIdx then
		if rounded > entries[existingIdx].score then
			entries[existingIdx].score = rounded
			entries[existingIdx].mapName = mapName
		end
	else
		table.insert(entries, { name = playerName, score = rounded, mapName = mapName })
	end
	sortAndTrim()

	-- Persist real player scores to OrderedDataStore
	if isHuman and orderedStore then
		local cleanName = string.sub(playerName:gsub("|", ""), 1, 24)
		local cleanMap = string.sub(mapName:gsub("|", ""), 1, 18)
		local key = cleanName .. "|" .. cleanMap
		task.spawn(function()
			pcall(function()
				(orderedStore :: OrderedDataStore):UpdateAsync(key, function(oldVal)
					local prev = tonumber(oldVal) or 0
					return math.max(prev, rounded)
				end)
			end)
		end)
	end

	Remotes.HallOfFameUpdate:FireAllClients(entries)
end

function HallOfFameService.getTop(): { HofEntry }
	return entries
end

-- Renders the live Hall of Fame onto the North Atrium Wall Monument!
function HallOfFameService.renderToBoard(boardPart: BasePart?)
	if not boardPart then
		return
	end
	local old = boardPart:FindFirstChild("HofSurface")
	if old then
		old:Destroy()
	end

	local gui = Instance.new("SurfaceGui")
	gui.Name = "HofSurface"
	gui.Face = Enum.NormalId.Back
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 28
	gui.Parent = boardPart

	local bg = Instance.new("Frame")
	bg.Size = UDim2.fromScale(1, 1)
	bg.BackgroundColor3 = Color3.fromRGB(14, 16, 36)
	bg.BorderSizePixel = 0
	bg.Parent = gui

	local title = Instance.new("TextLabel")
	title.Size = UDim2.fromScale(1, 0.16)
	title.BackgroundColor3 = Color3.fromRGB(30, 24, 62)
	title.BorderSizePixel = 0
	title.Font = Enum.Font.GothamBlack
	title.TextScaled = true
	title.TextColor3 = Color3.fromRGB(255, 212, 82)
	title.Text = "★ HALL OF FAME — ALL-TIME CHAMPIONS ★"
	title.Parent = bg

	local maxShow = math.min(10, #entries)
	for i = 1, maxShow do
		local e = entries[i]
		local row = Instance.new("Frame")
		row.Size = UDim2.fromScale(0.94, 0.074)
		row.Position = UDim2.fromScale(0.03, 0.175 + (i - 1) * 0.08)
		row.BackgroundColor3 = if i % 2 == 1 then Color3.fromRGB(22, 26, 54) else Color3.fromRGB(18, 21, 44)
		row.BorderSizePixel = 0
		row.Parent = bg

		local rankCol = if i == 1
			then Color3.fromRGB(255, 212, 64)
			elseif i == 2 then Color3.fromRGB(224, 234, 248)
			elseif i == 3 then Color3.fromRGB(232, 152, 82)
			else Color3.fromRGB(150, 175, 210)

		local lbl = Instance.new("TextLabel")
		lbl.Size = UDim2.fromScale(0.96, 0.9)
		lbl.Position = UDim2.fromScale(0.02, 0.05)
		lbl.BackgroundTransparency = 1
		lbl.Font = if i <= 3 then Enum.Font.GothamBlack else Enum.Font.GothamBold
		lbl.TextScaled = true
		lbl.TextXAlignment = Enum.TextXAlignment.Left
		lbl.TextColor3 = rankCol
		lbl.Text = string.format("#%d  %-16s  %5d PTS   [%s]", i, e.name, e.score, e.mapName)
		lbl.Parent = row
	end
end

return HallOfFameService
