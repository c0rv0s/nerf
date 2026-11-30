--!strict
-- HudController — High-Contrast Arcade HUD, 8-Slot Weapon Hotbar, Killfeed,
-- Tab Scoreboard, Center Awards Banner, Map Vote Cards, Atrium Quick-Launch Bar,
-- Hall of Fame Viewer, and Responsive Mobile Touch Controls!

local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Weapons = require(Shared:WaitForChild("Weapons"))
local MapCatalog = require(Shared:WaitForChild("MapCatalog"))
local MonetizationConfig = require(Shared:WaitForChild("MonetizationConfig"))
local ClientState = require(script.Parent:WaitForChild("ClientState"))

local localPlayer = Players.LocalPlayer
local localId = "p_" .. tostring(localPlayer.UserId)
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local killFeedRemote = remotes:WaitForChild("KillFeed") :: RemoteEvent
local announceRemote = remotes:WaitForChild("Announcement") :: RemoteEvent
local voteRemote = remotes:WaitForChild("VoteMap") :: RemoteEvent
local lobbyRemote = remotes:WaitForChild("LobbyAction") :: RemoteEvent
local shopRemote = remotes:WaitForChild("ShopAction") :: RemoteEvent

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function corner(parent: Instance, r: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, r)
	c.Parent = parent
end

local function stroke(parent: Instance, col: Color3, thick: number)
	local s = Instance.new("UIStroke")
	s.Color = col
	s.Thickness = thick
	s.Parent = parent
end

local gui = Instance.new("ScreenGui")
gui.Name = "FoamArenaHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.Parent = localPlayer:WaitForChild("PlayerGui")

-- 1. TOP CENTER MATCH HEADER (Map Name, Clock, Mode, Score / Team Scores)
local topBar = Instance.new("Frame")
topBar.Size = UDim2.fromOffset(470, 58)
topBar.Position = UDim2.new(0.5, -235, 0, 12)
topBar.BackgroundColor3 = Color3.fromRGB(14, 18, 36)
topBar.BackgroundTransparency = 0.16
topBar.Parent = gui
corner(topBar, 12)
stroke(topBar, Color3.fromRGB(70, 180, 255), 2)

local mapTitleLbl = Instance.new("TextLabel")
mapTitleLbl.Size = UDim2.new(0.46, 0, 0.5, 0)
mapTitleLbl.Position = UDim2.new(0.03, 0, 0.06, 0)
mapTitleLbl.BackgroundTransparency = 1
mapTitleLbl.Font = Enum.Font.GothamBlack
mapTitleLbl.TextSize = 15
mapTitleLbl.TextXAlignment = Enum.TextXAlignment.Left
mapTitleLbl.TextColor3 = Color3.fromRGB(255, 212, 72)
mapTitleLbl.Text = "GRAND ATRIUM"
mapTitleLbl.Parent = topBar

local modeLbl = Instance.new("TextLabel")
modeLbl.Size = UDim2.new(0.46, 0, 0.4, 0)
modeLbl.Position = UDim2.new(0.03, 0, 0.54, 0)
modeLbl.BackgroundTransparency = 1
modeLbl.Font = Enum.Font.GothamBold
modeLbl.TextSize = 12
modeLbl.TextXAlignment = Enum.TextXAlignment.Left
modeLbl.TextColor3 = Color3.fromRGB(130, 220, 255)
modeLbl.Text = "FREE-FOR-ALL"
modeLbl.Parent = topBar

local clockLbl = Instance.new("TextLabel")
clockLbl.Size = UDim2.new(0.22, 0, 0.85, 0)
clockLbl.Position = UDim2.new(0.48, 0, 0.08, 0)
clockLbl.BackgroundTransparency = 1
clockLbl.Font = Enum.Font.GothamBlack
clockLbl.TextSize = 24
clockLbl.TextColor3 = Color3.fromRGB(255, 255, 255)
clockLbl.Text = "5:00"
clockLbl.Parent = topBar

local scoreSummaryLbl = Instance.new("TextLabel")
scoreSummaryLbl.Size = UDim2.new(0.28, 0, 0.85, 0)
scoreSummaryLbl.Position = UDim2.new(0.7, 0, 0.08, 0)
scoreSummaryLbl.BackgroundTransparency = 1
scoreSummaryLbl.Font = Enum.Font.GothamBlack
scoreSummaryLbl.TextSize = 15
scoreSummaryLbl.TextXAlignment = Enum.TextXAlignment.Right
scoreSummaryLbl.TextColor3 = Color3.fromRGB(115, 255, 190)
scoreSummaryLbl.Text = "#1 • 0 PTS"
scoreSummaryLbl.Parent = topBar

-- Server-wide active Robux boost pill directly below top header
local serverEventPill = Instance.new("TextLabel")
serverEventPill.Size = UDim2.fromOffset(420, 26)
serverEventPill.Position = UDim2.new(0.5, -210, 0, 74)
serverEventPill.BackgroundColor3 = Color3.fromRGB(28, 20, 56)
serverEventPill.BackgroundTransparency = 0.14
serverEventPill.Font = Enum.Font.GothamBlack
serverEventPill.TextSize = 13
serverEventPill.TextColor3 = Color3.fromRGB(255, 224, 72)
serverEventPill.Visible = false
serverEventPill.Parent = gui
corner(serverEventPill, 8)
stroke(serverEventPill, Color3.fromRGB(255, 212, 64), 1.5)

-- 2. TOP RIGHT SHOP + ARENA BUTTONS & KILLFEED
local shopBtn = Instance.new("TextButton")
shopBtn.Size = UDim2.fromOffset(112, 34)
shopBtn.Position = UDim2.new(1, -252, 0, 14)
shopBtn.BackgroundColor3 = Color3.fromRGB(48, 34, 16)
shopBtn.Font = Enum.Font.GothamBlack
shopBtn.TextSize = 13
shopBtn.TextColor3 = Color3.fromRGB(255, 216, 76)
shopBtn.Text = "🛒 SHOP (B)"
shopBtn.Parent = gui
corner(shopBtn, 9)
stroke(shopBtn, Color3.fromRGB(255, 198, 56), 1.8)

local menuBtn = Instance.new("TextButton")
menuBtn.Size = UDim2.fromOffset(118, 34)
menuBtn.Position = UDim2.new(1, -132, 0, 14)
menuBtn.BackgroundColor3 = Color3.fromRGB(26, 32, 58)
menuBtn.Font = Enum.Font.GothamBlack
menuBtn.TextSize = 13
menuBtn.TextColor3 = Color3.fromRGB(240, 246, 255)
menuBtn.Text = "☰ ARENAS (M)"
menuBtn.Parent = gui
corner(menuBtn, 9)
stroke(menuBtn, Color3.fromRGB(110, 150, 255), 1.5)

local killFeedBox = Instance.new("Frame")
killFeedBox.Size = UDim2.fromOffset(310, 150)
killFeedBox.Position = UDim2.new(1, -324, 0, 56)
killFeedBox.BackgroundTransparency = 1
killFeedBox.Parent = gui

local kfLayout = Instance.new("UIListLayout")
kfLayout.SortOrder = Enum.SortOrder.LayoutOrder
kfLayout.Padding = UDim.new(0, 4)
kfLayout.HorizontalAlignment = Enum.HorizontalAlignment.Right
kfLayout.Parent = killFeedBox

-- 3. CENTER CROSSHAIR + HITMARKER + ARCADE ANNOUNCEMENT BANNER
local crosshair = Instance.new("Frame")
crosshair.Size = UDim2.fromOffset(26, 26)
crosshair.Position = UDim2.new(0.5, -13, 0.5, -13)
crosshair.BackgroundTransparency = 1
crosshair.Parent = gui

local function makeCrossTick(size: UDim2, pos: UDim2): Frame
	local f = Instance.new("Frame")
	f.Size = size
	f.Position = pos
	f.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
	f.BorderSizePixel = 0
	f.Parent = crosshair
	return f
end
local cTop = makeCrossTick(UDim2.fromOffset(2, 7), UDim2.fromOffset(12, 1))
local cBot = makeCrossTick(UDim2.fromOffset(2, 7), UDim2.fromOffset(12, 18))
local cLeft = makeCrossTick(UDim2.fromOffset(7, 2), UDim2.fromOffset(1, 12))
local cRight = makeCrossTick(UDim2.fromOffset(7, 2), UDim2.fromOffset(18, 12))
local cDot = makeCrossTick(UDim2.fromOffset(2, 2), UDim2.fromOffset(12, 12))

local hitMarker = Instance.new("TextLabel")
hitMarker.Size = UDim2.fromOffset(44, 44)
hitMarker.Position = UDim2.new(0.5, -22, 0.5, -22)
hitMarker.BackgroundTransparency = 1
hitMarker.Font = Enum.Font.GothamBlack
hitMarker.TextSize = 28
hitMarker.TextColor3 = Color3.fromRGB(255, 255, 255)
hitMarker.Text = "✕"
hitMarker.Visible = false
hitMarker.Parent = gui

local bannerFrame = Instance.new("Frame")
bannerFrame.Size = UDim2.fromOffset(520, 74)
bannerFrame.Position = UDim2.new(0.5, -260, 0.16, 0)
bannerFrame.BackgroundColor3 = Color3.fromRGB(16, 14, 38)
bannerFrame.BackgroundTransparency = 0.18
bannerFrame.Visible = false
bannerFrame.Parent = gui
corner(bannerFrame, 12)
local bannerStroke = Instance.new("UIStroke")
bannerStroke.Thickness = 2
bannerStroke.Color = Color3.fromRGB(255, 212, 64)
bannerStroke.Parent = bannerFrame

local bannerTitle = Instance.new("TextLabel")
bannerTitle.Size = UDim2.new(0.96, 0, 0.56, 0)
bannerTitle.Position = UDim2.new(0.02, 0, 0.06, 0)
bannerTitle.BackgroundTransparency = 1
bannerTitle.Font = Enum.Font.GothamBlack
bannerTitle.TextScaled = true
bannerTitle.TextColor3 = Color3.fromRGB(255, 212, 64)
bannerTitle.Parent = bannerFrame

local bannerSub = Instance.new("TextLabel")
bannerSub.Size = UDim2.new(0.96, 0, 0.32, 0)
bannerSub.Position = UDim2.new(0.02, 0, 0.62, 0)
bannerSub.BackgroundTransparency = 1
bannerSub.Font = Enum.Font.GothamBold
bannerSub.TextScaled = true
bannerSub.TextColor3 = Color3.fromRGB(235, 240, 255)
bannerSub.Parent = bannerFrame

-- 4. BOTTOM LEFT: HEALTH, SHIELD & ACTIVE POWERUPS
local vitalsPanel = Instance.new("Frame")
vitalsPanel.Size = UDim2.fromOffset(250, 82)
vitalsPanel.Position = UDim2.new(0, 18, 1, -100)
vitalsPanel.BackgroundColor3 = Color3.fromRGB(14, 18, 36)
vitalsPanel.BackgroundTransparency = 0.18
vitalsPanel.Parent = gui
corner(vitalsPanel, 12)
stroke(vitalsPanel, Color3.fromRGB(255, 168, 48), 2)

local hpLabel = Instance.new("TextLabel")
hpLabel.Size = UDim2.fromOffset(100, 22)
hpLabel.Position = UDim2.fromOffset(12, 8)
hpLabel.BackgroundTransparency = 1
hpLabel.Font = Enum.Font.GothamBlack
hpLabel.TextSize = 16
hpLabel.TextXAlignment = Enum.TextXAlignment.Left
hpLabel.TextColor3 = Color3.fromRGB(255, 198, 64)
hpLabel.Text = "HP 100"
hpLabel.Parent = vitalsPanel

local shieldLabel = Instance.new("TextLabel")
shieldLabel.Size = UDim2.fromOffset(120, 22)
shieldLabel.Position = UDim2.fromOffset(118, 8)
shieldLabel.BackgroundTransparency = 1
shieldLabel.Font = Enum.Font.GothamBlack
shieldLabel.TextSize = 15
shieldLabel.TextXAlignment = Enum.TextXAlignment.Right
shieldLabel.TextColor3 = Color3.fromRGB(92, 220, 255)
shieldLabel.Text = "SHIELD 0"
shieldLabel.Parent = vitalsPanel

local hpBarBg = Instance.new("Frame")
hpBarBg.Size = UDim2.fromOffset(226, 16)
hpBarBg.Position = UDim2.fromOffset(12, 34)
hpBarBg.BackgroundColor3 = Color3.fromRGB(34, 38, 58)
hpBarBg.Parent = vitalsPanel
corner(hpBarBg, 6)

local hpBarFill = Instance.new("Frame")
hpBarFill.Size = UDim2.fromScale(1, 1)
hpBarFill.BackgroundColor3 = Color3.fromRGB(255, 174, 42)
hpBarFill.Parent = hpBarBg
corner(hpBarFill, 6)

local shBarBg = Instance.new("Frame")
shBarBg.Size = UDim2.fromOffset(226, 10)
shBarBg.Position = UDim2.fromOffset(12, 56)
shBarBg.BackgroundColor3 = Color3.fromRGB(28, 36, 56)
shBarBg.Parent = vitalsPanel
corner(shBarBg, 5)

local shBarFill = Instance.new("Frame")
shBarFill.Size = UDim2.fromScale(0, 1)
shBarFill.BackgroundColor3 = Color3.fromRGB(80, 214, 255)
shBarFill.Parent = shBarBg
corner(shBarFill, 5)

local powerupStrip = Instance.new("TextLabel")
powerupStrip.Size = UDim2.fromOffset(320, 28)
powerupStrip.Position = UDim2.new(0, 18, 1, -132)
powerupStrip.BackgroundTransparency = 1
powerupStrip.Font = Enum.Font.GothamBlack
powerupStrip.TextSize = 14
powerupStrip.TextXAlignment = Enum.TextXAlignment.Left
powerupStrip.TextColor3 = Color3.fromRGB(255, 224, 72)
powerupStrip.TextStrokeTransparency = 0.2
powerupStrip.Text = ""
powerupStrip.Parent = gui

-- 5. BOTTOM RIGHT: ACTIVE WEAPON & AMMO PANEL
local ammoPanel = Instance.new("Frame")
ammoPanel.Size = UDim2.fromOffset(230, 82)
ammoPanel.Position = UDim2.new(1, -248, 1, -100)
ammoPanel.BackgroundColor3 = Color3.fromRGB(14, 18, 36)
ammoPanel.BackgroundTransparency = 0.18
ammoPanel.Parent = gui
corner(ammoPanel, 12)
local ammoStroke = Instance.new("UIStroke")
ammoStroke.Color = Color3.fromRGB(255, 160, 32)
ammoStroke.Thickness = 2
ammoStroke.Parent = ammoPanel

local weaponNameLbl = Instance.new("TextLabel")
weaponNameLbl.Size = UDim2.new(0.92, 0, 0.36, 0)
weaponNameLbl.Position = UDim2.new(0.04, 0, 0.08, 0)
weaponNameLbl.BackgroundTransparency = 1
weaponNameLbl.Font = Enum.Font.GothamBlack
weaponNameLbl.TextSize = 15
weaponNameLbl.TextXAlignment = Enum.TextXAlignment.Right
weaponNameLbl.TextColor3 = Color3.fromRGB(255, 160, 32)
weaponNameLbl.Text = "SECRET SHOT"
weaponNameLbl.Parent = ammoPanel

local ammoCountLbl = Instance.new("TextLabel")
ammoCountLbl.Size = UDim2.new(0.92, 0, 0.52, 0)
ammoCountLbl.Position = UDim2.new(0.04, 0, 0.42, 0)
ammoCountLbl.BackgroundTransparency = 1
ammoCountLbl.Font = Enum.Font.GothamBlack
ammoCountLbl.TextSize = 30
ammoCountLbl.TextXAlignment = Enum.TextXAlignment.Right
ammoCountLbl.TextColor3 = Color3.fromRGB(255, 255, 255)
ammoCountLbl.Text = "∞"
ammoCountLbl.Parent = ammoPanel

-- Whomper Charge Bar above crosshair
local chargeBg = Instance.new("Frame")
chargeBg.Size = UDim2.fromOffset(140, 10)
chargeBg.Position = UDim2.new(0.5, -70, 0.5, 26)
chargeBg.BackgroundColor3 = Color3.fromRGB(24, 18, 42)
chargeBg.Visible = false
chargeBg.Parent = gui
corner(chargeBg, 5)
local chargeFill = Instance.new("Frame")
chargeFill.Size = UDim2.fromScale(0, 1)
chargeFill.BackgroundColor3 = Color3.fromRGB(255, 79, 160)
chargeFill.Parent = chargeBg
corner(chargeFill, 5)

-- 6. BOTTOM CENTER: 8-SLOT WEAPON HOTBAR (clickable + keys 1-8)
local hotbar = Instance.new("Frame")
hotbar.Size = UDim2.fromOffset(448, 48)
hotbar.Position = UDim2.new(0.5, -224, 1, -64)
hotbar.BackgroundTransparency = 1
hotbar.Parent = gui

local slotButtons: { [string]: { btn: TextButton, ammoLbl: TextLabel, stroke: UIStroke } } = {}
for i, wid in ipairs(Weapons.ORDER) do
	local def = Weapons.get(wid)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(52, 46)
	b.Position = UDim2.fromOffset((i - 1) * 56, 0)
	b.BackgroundColor3 = Color3.fromRGB(16, 20, 38)
	b.BackgroundTransparency = 0.2
	b.Text = ""
	b.Parent = hotbar
	corner(b, 8)
	local st = Instance.new("UIStroke")
	st.Color = rgb(def.color)
	st.Thickness = 1.5
	st.Transparency = 0.55
	st.Parent = b

	local numLbl = Instance.new("TextLabel")
	numLbl.Size = UDim2.fromOffset(18, 16)
	numLbl.Position = UDim2.fromOffset(4, 2)
	numLbl.BackgroundTransparency = 1
	numLbl.Font = Enum.Font.GothamBlack
	numLbl.TextSize = 11
	numLbl.TextXAlignment = Enum.TextXAlignment.Left
	numLbl.TextColor3 = rgb(def.color)
	numLbl.Text = tostring(def.slot)
	numLbl.Parent = b

	local shortLbl = Instance.new("TextLabel")
	shortLbl.Size = UDim2.new(1, -4, 0, 14)
	shortLbl.Position = UDim2.fromOffset(2, 16)
	shortLbl.BackgroundTransparency = 1
	shortLbl.Font = Enum.Font.GothamBold
	shortLbl.TextSize = 9
	shortLbl.TextColor3 = Color3.fromRGB(235, 240, 255)
	shortLbl.Text = string.sub(def.name, 1, 6)
	shortLbl.Parent = b

	local aLbl = Instance.new("TextLabel")
	aLbl.Size = UDim2.new(1, -4, 0, 14)
	aLbl.Position = UDim2.fromOffset(2, 30)
	aLbl.BackgroundTransparency = 1
	aLbl.Font = Enum.Font.GothamBlack
	aLbl.TextSize = 11
	aLbl.TextColor3 = Color3.fromRGB(255, 225, 110)
	aLbl.Text = if def.infiniteAmmo then "∞" else "—"
	aLbl.Parent = b

	b.Activated:Connect(function()
		ClientState.requestWeapon(wid)
	end)

	slotButtons[wid] = { btn = b, ammoLbl = aLbl, stroke = st }
end

-- 7. RESPAWN BANNER
local respawnOverlay = Instance.new("Frame")
respawnOverlay.Size = UDim2.fromOffset(400, 96)
respawnOverlay.Position = UDim2.new(0.5, -200, 0.42, 0)
respawnOverlay.BackgroundColor3 = Color3.fromRGB(36, 12, 24)
respawnOverlay.BackgroundTransparency = 0.12
respawnOverlay.Visible = false
respawnOverlay.Parent = gui
corner(respawnOverlay, 14)
stroke(respawnOverlay, Color3.fromRGB(255, 76, 98), 2.5)

local respawnTitle = Instance.new("TextLabel")
respawnTitle.Size = UDim2.new(0.94, 0, 0.5, 0)
respawnTitle.Position = UDim2.new(0.03, 0, 0.08, 0)
respawnTitle.BackgroundTransparency = 1
respawnTitle.Font = Enum.Font.GothamBlack
respawnTitle.TextScaled = true
respawnTitle.TextColor3 = Color3.fromRGB(255, 100, 120)
respawnTitle.Text = "BLASTED!"
respawnTitle.Parent = respawnOverlay

local respawnSub = Instance.new("TextLabel")
respawnSub.Size = UDim2.new(0.94, 0, 0.34, 0)
respawnSub.Position = UDim2.new(0.03, 0, 0.58, 0)
respawnSub.BackgroundTransparency = 1
respawnSub.Font = Enum.Font.GothamBold
respawnSub.TextScaled = true
respawnSub.TextColor3 = Color3.fromRGB(245, 245, 255)
respawnSub.Text = "RESPAWNING IN 3..."
respawnSub.Parent = respawnOverlay

-- 8. TAB SCOREBOARD OVERLAY
local scoreboardModal = Instance.new("Frame")
scoreboardModal.Size = UDim2.fromOffset(520, 360)
scoreboardModal.Position = UDim2.new(0.5, -260, 0.5, -180)
scoreboardModal.BackgroundColor3 = Color3.fromRGB(12, 16, 34)
scoreboardModal.BackgroundTransparency = 0.08
scoreboardModal.Visible = false
scoreboardModal.Parent = gui
corner(scoreboardModal, 14)
stroke(scoreboardModal, Color3.fromRGB(80, 200, 255), 2)

local sbHeader = Instance.new("TextLabel")
sbHeader.Size = UDim2.new(1, 0, 0, 42)
sbHeader.BackgroundColor3 = Color3.fromRGB(22, 28, 56)
sbHeader.Font = Enum.Font.GothamBlack
sbHeader.TextSize = 18
sbHeader.TextColor3 = Color3.fromRGB(255, 212, 72)
sbHeader.Text = "FOAM ARENA BLAST — SCOREBOARD"
sbHeader.Parent = scoreboardModal
corner(sbHeader, 14)

local sbRowsFrame = Instance.new("Frame")
sbRowsFrame.Size = UDim2.new(1, -24, 1, -54)
sbRowsFrame.Position = UDim2.fromOffset(12, 48)
sbRowsFrame.BackgroundTransparency = 1
sbRowsFrame.Parent = scoreboardModal

-- 9. ARENA LAUNCHER / MENU MODAL (Toggle with M or Menu Button)
local arenaMenu = Instance.new("Frame")
arenaMenu.Size = UDim2.new(0.94, 0, 0.76, 0)
arenaMenu.AnchorPoint = Vector2.new(0.5, 0.5)
arenaMenu.Position = UDim2.fromScale(0.5, 0.5)
arenaMenu.BackgroundColor3 = Color3.fromRGB(14, 18, 38)
arenaMenu.BackgroundTransparency = 0.04
arenaMenu.Visible = false
arenaMenu.Parent = gui
corner(arenaMenu, 16)
local menuLimit = Instance.new("UISizeConstraint")
menuLimit.MaxSize = Vector2.new(600, 560)
menuLimit.Parent = arenaMenu
stroke(arenaMenu, Color3.fromRGB(255, 198, 64), 2.5)

local amTitle = Instance.new("TextLabel")
amTitle.Size = UDim2.new(1, -60, 0, 46)
amTitle.Position = UDim2.fromOffset(18, 6)
amTitle.BackgroundTransparency = 1
amTitle.Font = Enum.Font.GothamBlack
amTitle.TextSize = 22
amTitle.TextXAlignment = Enum.TextXAlignment.Left
amTitle.TextColor3 = Color3.fromRGB(255, 212, 72)
amTitle.Text = "FOAM ARENA BLAST — QUICK LAUNCH"
amTitle.Parent = arenaMenu

local closeMenuBtn = Instance.new("TextButton")
closeMenuBtn.Size = UDim2.fromOffset(36, 36)
closeMenuBtn.Position = UDim2.new(1, -46, 0, 10)
closeMenuBtn.BackgroundColor3 = Color3.fromRGB(190, 48, 68)
closeMenuBtn.Font = Enum.Font.GothamBlack
closeMenuBtn.TextSize = 18
closeMenuBtn.TextColor3 = Color3.new(1, 1, 1)
closeMenuBtn.Text = "✕"
closeMenuBtn.Parent = arenaMenu
corner(closeMenuBtn, 8)

local modeToggleBtn = Instance.new("TextButton")
modeToggleBtn.Size = UDim2.new(0.5, -25, 0, 38)
modeToggleBtn.Position = UDim2.fromOffset(18, 56)
modeToggleBtn.BackgroundColor3 = Color3.fromRGB(30, 96, 138)
modeToggleBtn.Font = Enum.Font.GothamBlack
modeToggleBtn.TextSize = 14
modeToggleBtn.TextColor3 = Color3.new(1, 1, 1)
modeToggleBtn.Text = "MODE: FREE-FOR-ALL (CLICK TO SWITCH)"
modeToggleBtn.Parent = arenaMenu
corner(modeToggleBtn, 8)

local backAtriumBtn = Instance.new("TextButton")
backAtriumBtn.Size = UDim2.new(0.5, -25, 0, 38)
backAtriumBtn.Position = UDim2.new(0.5, 7, 0, 56)
backAtriumBtn.BackgroundColor3 = Color3.fromRGB(84, 52, 136)
backAtriumBtn.Font = Enum.Font.GothamBlack
backAtriumBtn.TextSize = 14
backAtriumBtn.TextColor3 = Color3.new(1, 1, 1)
backAtriumBtn.Text = "RETURN TO GRAND ATRIUM"
backAtriumBtn.Parent = arenaMenu
corner(backAtriumBtn, 8)

-- 9B. FULL ARCADE SHOP & SKINS LOCKER MODAL (Toggle with B or Shop Button)
local shopModal = Instance.new("Frame")
shopModal.Size = UDim2.fromOffset(580, 468)
shopModal.Position = UDim2.new(0.5, -290, 0.5, -234)
shopModal.BackgroundColor3 = Color3.fromRGB(14, 18, 38)
shopModal.BackgroundTransparency = 0.03
shopModal.Visible = false
shopModal.Parent = gui
corner(shopModal, 16)
stroke(shopModal, Color3.fromRGB(255, 206, 62), 2.5)

local shopHeader = Instance.new("TextLabel")
shopHeader.Size = UDim2.new(1, -60, 0, 44)
shopHeader.Position = UDim2.fromOffset(18, 6)
shopHeader.BackgroundTransparency = 1
shopHeader.Font = Enum.Font.GothamBlack
shopHeader.TextSize = 21
shopHeader.TextXAlignment = Enum.TextXAlignment.Left
shopHeader.TextColor3 = Color3.fromRGB(255, 214, 72)
shopHeader.Text = "🛒 FOAM ARENA SHOP & SKINS"
shopHeader.Parent = shopModal

local closeShopBtn = Instance.new("TextButton")
closeShopBtn.Size = UDim2.fromOffset(36, 36)
closeShopBtn.Position = UDim2.new(1, -46, 0, 10)
closeShopBtn.BackgroundColor3 = Color3.fromRGB(190, 48, 68)
closeShopBtn.Font = Enum.Font.GothamBlack
closeShopBtn.TextSize = 18
closeShopBtn.TextColor3 = Color3.new(1, 1, 1)
closeShopBtn.Text = "✕"
closeShopBtn.Parent = shopModal
corner(closeShopBtn, 8)

local shopTab = "passes" -- "passes" | "boosts" | "skins"
local shopTabBtns: { [string]: TextButton } = {}
local tabSpecs = {
	{ id = "passes", label = "★ GAMEPASSES" },
	{ id = "boosts", label = "⚡ SERVER BOOSTS" },
	{ id = "skins", label = "🎨 SKINS LOCKER" },
}
for i, ts in ipairs(tabSpecs) do
	local tb = Instance.new("TextButton")
	tb.Size = UDim2.fromOffset(176, 34)
	tb.Position = UDim2.fromOffset(18 + (i - 1) * 184, 54)
	tb.BackgroundColor3 = Color3.fromRGB(28, 34, 66)
	tb.Font = Enum.Font.GothamBlack
	tb.TextSize = 13
	tb.TextColor3 = Color3.fromRGB(220, 230, 255)
	tb.Text = ts.label
	tb.Parent = shopModal
	corner(tb, 9)
	shopTabBtns[ts.id] = tb
end

local shopScroll = Instance.new("ScrollingFrame")
shopScroll.Size = UDim2.fromOffset(544, 356)
shopScroll.Position = UDim2.fromOffset(18, 98)
shopScroll.BackgroundTransparency = 1
shopScroll.BorderSizePixel = 0
shopScroll.ScrollBarThickness = 6
shopScroll.CanvasSize = UDim2.fromOffset(0, 0)
shopScroll.Parent = shopModal

local shopListLayout = Instance.new("UIListLayout")
shopListLayout.Padding = UDim.new(0, 10)
shopListLayout.SortOrder = Enum.SortOrder.LayoutOrder
shopListLayout.Parent = shopScroll

local selectedForceMapIdx = 1
local function getForceMapChoices(): { string }
	return { "arena", "fortress", "asteroids", "canopy", "city", "orrery", "sanctum", "mycelium", "tidebreaker", "oldwest" }
end

local lastShopRenderKey = ""
local function renderShopContents(force: boolean?)
	local snap = ClientState.snapshot
	local ownedPasses = (snap and snap.self and snap.self.ownedPasses) or {}
	local eqSkin = (snap and snap.self and snap.self.equippedSkin) or "default"
	local choices = getForceMapChoices()
	local forceMapId = choices[((selectedForceMapIdx - 1) % #choices) + 1]

	local keyParts = { shopTab, eqSkin, forceMapId }
	for _, gp in ipairs(MonetizationConfig.GAMEPASSES) do
		table.insert(keyParts, gp.key .. ":" .. (if ownedPasses[gp.key] then "1" else "0"))
	end
	local key = table.concat(keyParts, "|")
	if not force and key == lastShopRenderKey then
		return
	end
	lastShopRenderKey = key

	for tid, tb in pairs(shopTabBtns) do
		local active = tid == shopTab
		tb.BackgroundColor3 = if active then Color3.fromRGB(255, 192, 48) else Color3.fromRGB(26, 32, 62)
		tb.TextColor3 = if active then Color3.fromRGB(16, 18, 34) else Color3.fromRGB(215, 226, 250)
	end

	for _, ch in ipairs(shopScroll:GetChildren()) do
		if not ch:IsA("UIListLayout") then
			ch:Destroy()
		end
	end

	local totalH = 0
	if shopTab == "passes" then
		for idx, gp in ipairs(MonetizationConfig.GAMEPASSES) do
			local owned = ownedPasses[gp.key] == true
			local card = Instance.new("Frame")
			card.LayoutOrder = idx
			card.Size = UDim2.new(1, -10, 0, 80)
			card.BackgroundColor3 = Color3.fromRGB(22, 28, 56)
			card.Parent = shopScroll
			corner(card, 11)
			stroke(card, rgb(gp.accent), 2)

			local badge = Instance.new("TextLabel")
			badge.Size = UDim2.fromOffset(72, 22)
			badge.Position = UDim2.fromOffset(12, 10)
			badge.BackgroundColor3 = rgb(gp.accent)
			badge.Font = Enum.Font.GothamBlack
			badge.TextSize = 11
			badge.TextColor3 = Color3.fromRGB(14, 16, 30)
			badge.Text = gp.badge
			badge.Parent = card
			corner(badge, 6)

			local title = Instance.new("TextLabel")
			title.Size = UDim2.new(0.56, 0, 0, 24)
			title.Position = UDim2.fromOffset(92, 9)
			title.BackgroundTransparency = 1
			title.Font = Enum.Font.GothamBlack
			title.TextSize = 16
			title.TextXAlignment = Enum.TextXAlignment.Left
			title.TextColor3 = rgb(gp.accent)
			title.Text = gp.name
			title.Parent = card

			local desc = Instance.new("TextLabel")
			desc.Size = UDim2.new(0.68, 0, 0, 38)
			desc.Position = UDim2.fromOffset(12, 36)
			desc.BackgroundTransparency = 1
			desc.Font = Enum.Font.Gotham
			desc.TextSize = 11
			desc.TextWrapped = true
			desc.TextXAlignment = Enum.TextXAlignment.Left
			desc.TextYAlignment = Enum.TextYAlignment.Top
			desc.TextColor3 = Color3.fromRGB(215, 226, 248)
			desc.Text = gp.description
			desc.Parent = card

			local buy = Instance.new("TextButton")
			buy.Size = UDim2.fromOffset(124, 46)
			buy.Position = UDim2.new(1, -136, 0.5, -23)
			buy.BackgroundColor3 = if owned then Color3.fromRGB(40, 148, 86) else Color3.fromRGB(255, 194, 44)
			buy.Font = Enum.Font.GothamBlack
			buy.TextSize = 15
			buy.TextColor3 = if owned then Color3.new(1, 1, 1) else Color3.fromRGB(16, 18, 34)
			buy.Text = if owned then "OWNED ✓" else ("R$ " .. tostring(gp.price))
			buy.Parent = card
			corner(buy, 10)
			buy.Activated:Connect(function()
				if not owned then
					shopRemote:FireServer({ action = "promptPass", key = gp.key })
				end
			end)
			totalH += 90
		end
	elseif shopTab == "boosts" then
		for idx, pr in ipairs(MonetizationConfig.PRODUCTS) do
			local isForce = pr.key == "FORCE_ARENA"
			local cardH = if isForce then 104 else 80
			local card = Instance.new("Frame")
			card.LayoutOrder = idx
			card.Size = UDim2.new(1, -10, 0, cardH)
			card.BackgroundColor3 = Color3.fromRGB(22, 28, 56)
			card.Parent = shopScroll
			corner(card, 11)
			stroke(card, rgb(pr.accent), 2)

			local badge = Instance.new("TextLabel")
			badge.Size = UDim2.fromOffset(72, 22)
			badge.Position = UDim2.fromOffset(12, 10)
			badge.BackgroundColor3 = rgb(pr.accent)
			badge.Font = Enum.Font.GothamBlack
			badge.TextSize = 11
			badge.TextColor3 = Color3.fromRGB(14, 16, 30)
			badge.Text = pr.badge
			badge.Parent = card
			corner(badge, 6)

			local title = Instance.new("TextLabel")
			title.Size = UDim2.new(0.56, 0, 0, 24)
			title.Position = UDim2.fromOffset(92, 9)
			title.BackgroundTransparency = 1
			title.Font = Enum.Font.GothamBlack
			title.TextSize = 16
			title.TextXAlignment = Enum.TextXAlignment.Left
			title.TextColor3 = rgb(pr.accent)
			title.Text = pr.name
			title.Parent = card

			local desc = Instance.new("TextLabel")
			desc.Size = UDim2.new(0.68, 0, 0, 36)
			desc.Position = UDim2.fromOffset(12, 36)
			desc.BackgroundTransparency = 1
			desc.Font = Enum.Font.Gotham
			desc.TextSize = 11
			desc.TextWrapped = true
			desc.TextXAlignment = Enum.TextXAlignment.Left
			desc.TextYAlignment = Enum.TextYAlignment.Top
			desc.TextColor3 = Color3.fromRGB(215, 226, 248)
			desc.Text = pr.description
			desc.Parent = card

			if isForce then
				local mapInfo = MapCatalog.get(forceMapId)
				local pickBtn = Instance.new("TextButton")
				pickBtn.Size = UDim2.fromOffset(320, 24)
				pickBtn.Position = UDim2.fromOffset(12, 72)
				pickBtn.BackgroundColor3 = Color3.fromRGB(34, 46, 86)
				pickBtn.Font = Enum.Font.GothamBlack
				pickBtn.TextSize = 12
				pickBtn.TextColor3 = rgb(mapInfo.accent)
				pickBtn.Text = "TARGET ARENA: " .. mapInfo.name .. "  ▸ (TAP TO CYCLE)"
				pickBtn.Parent = card
				corner(pickBtn, 6)
				pickBtn.Activated:Connect(function()
					selectedForceMapIdx = (selectedForceMapIdx % #choices) + 1
					local nextId = choices[selectedForceMapIdx]
					shopRemote:FireServer({ action = "setForceArenaTarget", mapId = nextId })
					renderShopContents(true)
				end)
			end

			local buy = Instance.new("TextButton")
			buy.Size = UDim2.fromOffset(124, 46)
			buy.Position = UDim2.new(1, -136, 0.5, -23)
			buy.BackgroundColor3 = Color3.fromRGB(64, 212, 134)
			buy.Font = Enum.Font.GothamBlack
			buy.TextSize = 15
			buy.TextColor3 = Color3.fromRGB(12, 22, 18)
			buy.Text = "R$ " .. tostring(pr.price)
			buy.Parent = card
			corner(buy, 10)
			buy.Activated:Connect(function()
				shopRemote:FireServer({
					action = "promptProduct",
					key = pr.key,
					mapId = if isForce then forceMapId else nil,
				})
			end)
			totalH += cardH + 10
		end
	else
		for idx, sk in ipairs(MonetizationConfig.SKINS) do
			local unlocked = MonetizationConfig.canEquipSkin(sk.id, ownedPasses)
			local equipped = eqSkin == sk.id
			local card = Instance.new("Frame")
			card.LayoutOrder = idx
			card.Size = UDim2.new(1, -10, 0, 56)
			card.BackgroundColor3 = Color3.fromRGB(22, 28, 56)
			card.Parent = shopScroll
			corner(card, 10)
			stroke(card, rgb(sk.trailColor), if equipped then 2.5 else 1.5)

			local swatch = Instance.new("Frame")
			swatch.Size = UDim2.fromOffset(36, 36)
			swatch.Position = UDim2.fromOffset(12, 10)
			swatch.BackgroundColor3 = rgb(sk.bodyColor)
			swatch.Parent = card
			corner(swatch, 8)
			stroke(swatch, rgb(sk.accentColor), 2.5)

			local title = Instance.new("TextLabel")
			title.Size = UDim2.new(0.55, 0, 0, 24)
			title.Position = UDim2.fromOffset(58, 8)
			title.BackgroundTransparency = 1
			title.Font = Enum.Font.GothamBlack
			title.TextSize = 15
			title.TextXAlignment = Enum.TextXAlignment.Left
			title.TextColor3 = rgb(sk.trailColor)
			title.Text = sk.name
			title.Parent = card

			local reqText = if sk.requiredPass == "VIP_ARENA"
				then "Included with VIP Arena Club"
				elseif sk.requiredPass == "NEON_SKINS" then "Included with Neon Skins & Trails Pack"
				else "Free Default Finish"
			local sub = Instance.new("TextLabel")
			sub.Size = UDim2.new(0.55, 0, 0, 18)
			sub.Position = UDim2.fromOffset(58, 32)
			sub.BackgroundTransparency = 1
			sub.Font = Enum.Font.Gotham
			sub.TextSize = 11
			sub.TextXAlignment = Enum.TextXAlignment.Left
			sub.TextColor3 = Color3.fromRGB(195, 210, 238)
			sub.Text = reqText
			sub.Parent = card

			local actionBtn = Instance.new("TextButton")
			actionBtn.Size = UDim2.fromOffset(124, 36)
			actionBtn.Position = UDim2.new(1, -136, 0.5, -18)
			actionBtn.BackgroundColor3 = if equipped
				then Color3.fromRGB(40, 148, 86)
				elseif unlocked then Color3.fromRGB(54, 152, 248)
				else Color3.fromRGB(255, 194, 44)
			actionBtn.Font = Enum.Font.GothamBlack
			actionBtn.TextSize = 13
			actionBtn.TextColor3 = if unlocked then Color3.new(1, 1, 1) else Color3.fromRGB(16, 18, 34)
			actionBtn.Text = if equipped then "EQUIPPED ✓" elseif unlocked then "EQUIP" else "UNLOCK"
			actionBtn.Parent = card
			corner(actionBtn, 8)
			actionBtn.Activated:Connect(function()
				if unlocked then
					shopRemote:FireServer({ action = "equipSkin", skinId = sk.id })
				elseif sk.requiredPass then
					shopRemote:FireServer({ action = "promptPass", key = sk.requiredPass })
				end
			end)
			totalH += 66
		end
	end
	shopScroll.CanvasSize = UDim2.fromOffset(0, totalH + 12)
end

for tid, tb in pairs(shopTabBtns) do
	tb.Activated:Connect(function()
		shopTab = tid
		renderShopContents(true)
	end)
end

local function toggleMenu(forceState: boolean?)
	local nextState = if forceState ~= nil then forceState else not arenaMenu.Visible
	arenaMenu.Visible = nextState
	if nextState then
		shopModal.Visible = false
	end
	ClientState.menuOpen = arenaMenu.Visible or shopModal.Visible
end

local function toggleShop(forceState: boolean?)
	local nextState = if forceState ~= nil then forceState else not shopModal.Visible
	shopModal.Visible = nextState
	if nextState then
		arenaMenu.Visible = false
		renderShopContents(true)
	end
	ClientState.menuOpen = arenaMenu.Visible or shopModal.Visible
end

shopBtn.Activated:Connect(function()
	toggleShop()
end)
closeShopBtn.Activated:Connect(function()
	toggleShop(false)
end)
menuBtn.Activated:Connect(function()
	toggleMenu()
end)
closeMenuBtn.Activated:Connect(function()
	toggleMenu(false)
end)
modeToggleBtn.Activated:Connect(function()
	lobbyRemote:FireServer({ action = "toggleMode" })
end)
backAtriumBtn.Activated:Connect(function()
	lobbyRemote:FireServer({ action = "backToAtrium" })
	toggleMenu(false)
end)

local maps = Instance.new("ScrollingFrame")
maps.Size = UDim2.new(1, -34, 1, -118)
maps.Position = UDim2.fromOffset(17, 108)
maps.BackgroundTransparency = 1
maps.BorderSizePixel = 0
maps.ScrollBarThickness = 5
maps.CanvasSize = UDim2.new()
maps.AutomaticCanvasSize = Enum.AutomaticSize.Y
maps.Active = true
maps.Parent = arenaMenu

local list = Instance.new("UIListLayout")
list.Padding = UDim.new(0, 7)
list.SortOrder = Enum.SortOrder.LayoutOrder
list.Parent = maps
local cards: { [string]: TextButton } = {}
for idx, mapId in ipairs(MapCatalog.ARENA_IDS) do
	local info = MapCatalog.get(mapId)
	local card = Instance.new("TextButton")
	card.Size = UDim2.new(1, -8, 0, 63)
	card.LayoutOrder = idx
	card.Visible = not info.secret
	cards[mapId] = card
	card.BackgroundColor3 = Color3.fromRGB(24, 30, 58)
	card.Text = ""
	card.Parent = maps
	corner(card, 10)
	stroke(card, rgb(info.accent), 2)

	local tLbl = Instance.new("TextLabel")
	tLbl.Size = UDim2.new(1, -28, 0, 25)
	tLbl.Position = UDim2.fromOffset(14, 4)
	tLbl.BackgroundTransparency = 1
	tLbl.Font = Enum.Font.GothamBlack
	tLbl.TextSize = 16
	tLbl.TextXAlignment = Enum.TextXAlignment.Left
	tLbl.TextColor3 = rgb(info.accent)
	tLbl.Text = info.name
	tLbl.Parent = card

	local dLbl = Instance.new("TextLabel")
	dLbl.Size = UDim2.new(1, -28, 0, 28)
	dLbl.TextWrapped = true
	dLbl.Position = UDim2.fromOffset(14, 27)
	dLbl.BackgroundTransparency = 1
	dLbl.Font = Enum.Font.Gotham
	dLbl.TextSize = 11
	dLbl.TextXAlignment = Enum.TextXAlignment.Left
	dLbl.TextColor3 = Color3.fromRGB(210, 222, 245)
	dLbl.Text = info.subtitle
	dLbl.Parent = card

	card.Activated:Connect(function()
		lobbyRemote:FireServer({ action = "launchMap", mapId = mapId })
		toggleMenu(false)
	end)
end

-- 10. MAP VOTE MODAL (10s after Podium)
local voteModal = Instance.new("Frame")
voteModal.Size = UDim2.fromOffset(520, 310)
voteModal.Position = UDim2.new(0.5, -260, 0.5, -155)
voteModal.BackgroundColor3 = Color3.fromRGB(14, 18, 38)
voteModal.BackgroundTransparency = 0.05
voteModal.Visible = false
voteModal.Parent = gui
corner(voteModal, 16)
stroke(voteModal, Color3.fromRGB(64, 224, 255), 2.5)

local voteHeader = Instance.new("TextLabel")
voteHeader.Size = UDim2.new(1, 0, 0, 48)
voteHeader.BackgroundTransparency = 1
voteHeader.Font = Enum.Font.GothamBlack
voteHeader.TextSize = 22
voteHeader.TextColor3 = Color3.fromRGB(255, 212, 72)
voteHeader.Text = "VOTE FOR THE NEXT ARENA!"
voteHeader.Parent = voteModal

local voteCardsFrame = Instance.new("Frame")
voteCardsFrame.Size = UDim2.new(1, -28, 1, -60)
voteCardsFrame.Position = UDim2.fromOffset(14, 52)
voteCardsFrame.BackgroundTransparency = 1
voteCardsFrame.Parent = voteModal

-- 11. MOBILE TOUCH CONTROLS (Auto-enabled on phones/tablets)
if UserInputService.TouchEnabled then
	local fireBtn = Instance.new("TextButton")
	fireBtn.Size = UDim2.fromOffset(92, 92)
	fireBtn.Position = UDim2.new(1, -118, 1, -210)
	fireBtn.BackgroundColor3 = Color3.fromRGB(255, 96, 36)
	fireBtn.BackgroundTransparency = 0.2
	fireBtn.Font = Enum.Font.GothamBlack
	fireBtn.TextSize = 18
	fireBtn.TextColor3 = Color3.new(1, 1, 1)
	fireBtn.Text = "FIRE"
	fireBtn.Parent = gui
	corner(fireBtn, 46)
	stroke(fireBtn, Color3.fromRGB(255, 220, 120), 2.5)
	fireBtn.MouseButton1Down:Connect(function()
		ClientState.mobileFiring = true
	end)
	fireBtn.MouseButton1Up:Connect(function()
		ClientState.mobileFiring = false
	end)
	fireBtn.MouseLeave:Connect(function()
		ClientState.mobileFiring = false
	end)

	local swapBtn = Instance.new("TextButton")
	swapBtn.Size = UDim2.fromOffset(68, 44)
	swapBtn.Position = UDim2.new(1, -200, 1, -180)
	swapBtn.BackgroundColor3 = Color3.fromRGB(36, 98, 214)
	swapBtn.BackgroundTransparency = 0.2
	swapBtn.Font = Enum.Font.GothamBlack
	swapBtn.TextSize = 14
	swapBtn.TextColor3 = Color3.new(1, 1, 1)
	swapBtn.Text = "SWAP"
	swapBtn.Parent = gui
	corner(swapBtn, 10)
	swapBtn.Activated:Connect(function()
		ClientState.cycleWeapon(1)
	end)
end

-- Dynamic event wiring: Announcements, Killfeed, Hitmarkers, Tab/M Hotkeys
local bannerHideAt = 0
local function showBanner(title: string, sub: string, colArr: { number }, soundName: string?)
	bannerTitle.Text = title
	bannerSub.Text = sub
	local col = rgb(colArr or { 255, 212, 64 })
	bannerTitle.TextColor3 = col
	bannerStroke.Color = col
	bannerFrame.Visible = true
	bannerHideAt = os.clock() + 3.0
	if soundName and soundName ~= "" then
		ClientState.playSound(soundName)
	end
end

announceRemote.OnClientEvent:Connect(function(data: any)
	if type(data) == "table" then
		showBanner(tostring(data.title or ""), tostring(data.subtitle or ""), data.color or { 255, 212, 64 }, data.sound)
	end
end)

local hitHideAt = 0
ClientState.onHitmarker(function(isHeadshot: boolean, _dmg: number)
	hitMarker.Visible = true
	hitMarker.TextColor3 = if isHeadshot then Color3.fromRGB(255, 56, 86) else Color3.fromRGB(255, 255, 255)
	hitHideAt = os.clock() + 0.16
end)

local kfSeq = 0
killFeedRemote.OnClientEvent:Connect(function(ev: any)
	if type(ev) ~= "table" then
		return
	end
	kfSeq += 1
	local item = Instance.new("TextLabel")
	item.LayoutOrder = kfSeq
	item.Size = UDim2.new(1, 0, 0, 24)
	item.BackgroundColor3 = Color3.fromRGB(16, 20, 40)
	item.BackgroundTransparency = 0.25
	item.Font = Enum.Font.GothamBold
	item.TextSize = 12
	item.TextColor3 = Color3.fromRGB(240, 246, 255)
	local tag = if ev.isHeadshot then " 🎯 " else " ▸ "
	item.Text = string.format(" %s%s%s [%s] ", tostring(ev.killerName or "?"), tag, tostring(ev.victimName or "?"), tostring(ev.weaponName or ""))
	item.Parent = killFeedBox
	corner(item, 6)

	if ev.killerId == localId then
		ClientState.playSound("kill")
	end
	if ev.victimId == localId then
		respawnTitle.Text = "BLASTED BY " .. string.upper(tostring(ev.killerName or "OPPONENT"))
		respawnSub.Text = "[" .. tostring(ev.weaponName or "BLASTER") .. "] • RESPAWNING..."
	end

	-- Keep max 5 killfeed rows
	local rows = {}
	for _, ch in ipairs(killFeedBox:GetChildren()) do
		if ch:IsA("TextLabel") then
			table.insert(rows, ch)
		end
	end
	if #rows > 5 then
		table.sort(rows, function(a, b)
			return a.LayoutOrder < b.LayoutOrder
		end)
		rows[1]:Destroy()
	end
	task.delay(6.5, function()
		if item.Parent then
			item:Destroy()
		end
	end)
end)

UserInputService.InputBegan:Connect(function(input: InputObject, gameProcessed: boolean)
	if input.KeyCode == Enum.KeyCode.Tab then
		scoreboardModal.Visible = true
	elseif input.KeyCode == Enum.KeyCode.M and not gameProcessed then
		toggleMenu()
	elseif input.KeyCode == Enum.KeyCode.B and not gameProcessed then
		toggleShop()
	end
end)

UserInputService.InputEnded:Connect(function(input: InputObject)
	if input.KeyCode == Enum.KeyCode.Tab then
		scoreboardModal.Visible = false
	end
end)

local lastVoteKey = ""
local function refreshVoteCards(snap: any)
	if snap.phase ~= "voting" then
		voteModal.Visible = false
		lastVoteKey = ""
		return
	end
	voteModal.Visible = true
	voteHeader.Text = string.format("VOTE FOR NEXT ARENA! (%ds)", snap.timeLeft or 0)

	local choices = snap.voteChoices or {}
	local counts = snap.voteCounts or {}
	local keyParts = {}
	for _, cid in ipairs(choices) do
		table.insert(keyParts, cid .. ":" .. tostring(counts[cid] or 0))
	end
	local key = table.concat(keyParts, "|")
	if key == lastVoteKey then
		return
	end
	lastVoteKey = key

	for _, ch in ipairs(voteCardsFrame:GetChildren()) do
		ch:Destroy()
	end

	for i, cid in ipairs(choices) do
		local info = MapCatalog.get(cid)
		local btn = Instance.new("TextButton")
		btn.Size = UDim2.new(1, 0, 0, 52)
		btn.Position = UDim2.fromOffset(0, (i - 1) * 58)
		btn.BackgroundColor3 = Color3.fromRGB(24, 30, 58)
		btn.Font = Enum.Font.GothamBlack
		btn.TextSize = 17
		btn.TextColor3 = rgb(info.accent)
		btn.Text = string.format("%s   —   %d VOTES", info.name, counts[cid] or 0)
		btn.Parent = voteCardsFrame
		corner(btn, 10)
		stroke(btn, rgb(info.accent), 2)
		btn.Activated:Connect(function()
			voteRemote:FireServer(cid)
			ClientState.playSound("pickup")
		end)
	end
end

local function refreshScoreboard(board: { any })
	for _, ch in ipairs(sbRowsFrame:GetChildren()) do
		ch:Destroy()
	end
	local maxRows = math.min(9, #board)
	for i = 1, maxRows do
		local r = board[i]
		local row = Instance.new("Frame")
		row.Size = UDim2.new(1, 0, 0, 30)
		row.Position = UDim2.fromOffset(0, (i - 1) * 33)
		row.BackgroundColor3 = if r.id == localId
			then Color3.fromRGB(42, 58, 98)
			elseif i % 2 == 1 then Color3.fromRGB(20, 26, 52)
			else Color3.fromRGB(16, 20, 42)
		row.Parent = sbRowsFrame
		corner(row, 6)

		local medal = if r.medal == "gold" then " ★3x" elseif r.medal == "silver" then " ★2x" else ""
		local vipTag = if r.isVip then "[★VIP] " else ""
		local lbl = Instance.new("TextLabel")
		lbl.Size = UDim2.new(0.96, 0, 1, 0)
		lbl.Position = UDim2.new(0.02, 0, 0, 0)
		lbl.BackgroundTransparency = 1
		lbl.Font = if r.id == localId then Enum.Font.GothamBlack else Enum.Font.GothamBold
		lbl.TextSize = 14
		lbl.TextXAlignment = Enum.TextXAlignment.Left
		lbl.TextColor3 = rgb(r.color or { 235, 240, 255 })
		lbl.Text = string.format("#%d  %s%-15s%s   %5d PTS   %d K / %d D", i, vipTag, tostring(r.name), medal, r.score or 0, r.kills or 0, r.deaths or 0)
		lbl.Parent = row
	end
end

-- Update HUD on every server StateSync snapshot
ClientState.onState(function(snap: any)
	if not snap then
		return
	end
	local tLeft = tonumber(snap.timeLeft) or 0
	local mins = math.floor(tLeft / 60)
	local secs = tLeft % 60
	clockLbl.Text = if snap.phase == "atrium" then "" else string.format("%d:%02d", mins, secs)
	for id, card in pairs(cards) do
		card.Visible = not MapCatalog.get(id).secret or (snap.unlockedSecrets and snap.unlockedSecrets[id] == true)
	end

	mapTitleLbl.Text = tostring(snap.mapName or "FOAM ARENA BLAST")
	modeLbl.Text = if snap.mode == "tdm" then "TEAM DEATHMATCH" else "FREE-FOR-ALL"
	modeToggleBtn.Text = if snap.mode == "tdm"
		then "MODE: TEAM DEATHMATCH (SWITCH)"
		else "MODE: FREE-FOR-ALL (SWITCH)"

	local me = snap.self
	if me then
		if snap.phase == "atrium" then
			scoreSummaryLbl.Text = "STEP IN PORTAL!"
			scoreSummaryLbl.TextColor3 = Color3.fromRGB(255, 212, 72)
		elseif snap.mode == "tdm" and snap.teamScores then
			scoreSummaryLbl.Text = string.format("BLU %d : %d RED", snap.teamScores.blue or 0, snap.teamScores.red or 0)
			scoreSummaryLbl.TextColor3 = Color3.fromRGB(110, 215, 255)
		else
			scoreSummaryLbl.Text = string.format("#%d • %d PTS", me.rank or 1, me.score or 0)
			scoreSummaryLbl.TextColor3 = Color3.fromRGB(115, 255, 190)
		end

		-- Health & Shield
		local hp = math.clamp(me.hp or 0, 0, 100)
		local sh = math.clamp(me.shield or 0, 0, 50)
		hpLabel.Text = "HP " .. tostring(hp)
		hpLabel.TextColor3 = if hp <= 25 then Color3.fromRGB(255, 76, 86) else Color3.fromRGB(255, 198, 64)
		hpBarFill.Size = UDim2.fromScale(hp / 100, 1)
		hpBarFill.BackgroundColor3 = if hp <= 25 then Color3.fromRGB(255, 64, 76) else Color3.fromRGB(255, 174, 42)
		shieldLabel.Text = "SHIELD " .. tostring(sh)
		shBarFill.Size = UDim2.fromScale(sh / 50, 1)

		-- Active Powerups strip
		local tags = {}
		if me.medalKind == "gold" then
			table.insert(tags, "★ GOLD 3× (" .. tostring(me.medalTimer) .. "s)")
		elseif me.medalKind == "silver" then
			table.insert(tags, "★ SILVER 2× (" .. tostring(me.medalTimer) .. "s)")
		end
		if (me.speedTimer or 0) > 0 then
			table.insert(tags, "⚡ SPEED (" .. tostring(me.speedTimer) .. "s)")
		end
		if (me.djumpTimer or 0) > 0 then
			table.insert(tags, "⬆ 2× JUMP (" .. tostring(me.djumpTimer) .. "s)")
		elseif me.ownedPasses and me.ownedPasses.EXO_BOOSTER then
			table.insert(tags, "⬆ EXO 2× JUMP")
		end
		if me.ownedPasses and me.ownedPasses.TURBO_BLASTER then
			table.insert(tags, "🔥 TURBO")
		end
		powerupStrip.Text = table.concat(tags, "   ")

		-- Active weapon + hotbar
		local wid = me.weapon or "blaster"
		local wdef = Weapons.get(wid)
		local wCol = rgb(wdef.color)
		weaponNameLbl.Text = wdef.name
		weaponNameLbl.TextColor3 = wCol
		ammoStroke.Color = wCol
		ammoCountLbl.Text = if wdef.infiniteAmmo then "∞" else tostring((me.ammo and me.ammo[wid]) or 0)

		for _, tick in ipairs({ cTop, cBot, cLeft, cRight, cDot }) do
			tick.BackgroundColor3 = wCol
		end

		for _, id in ipairs(Weapons.ORDER) do
			local slot = slotButtons[id]
			local d = Weapons.get(id)
			local owned = id == "blaster" or (me.owned and me.owned[id] == true)
			local ammoN = if d.infiniteAmmo then 999 else ((me.ammo and me.ammo[id]) or 0)
			local isActive = id == wid
			slot.ammoLbl.Text = if d.infiniteAmmo then "∞" elseif owned then tostring(ammoN) else "—"
			slot.btn.BackgroundColor3 = if isActive then Color3.fromRGB(46, 54, 96) else Color3.fromRGB(16, 20, 38)
			slot.btn.BackgroundTransparency = if isActive then 0.05 elseif owned then 0.2 else 0.58
			slot.stroke.Thickness = if isActive then 2.5 else 1.2
			slot.stroke.Transparency = if isActive then 0 else (if owned then 0.45 else 0.8)
		end

		-- Respawn overlay
		respawnOverlay.Visible = (snap.phase == "playing" and not me.alive)
		if respawnOverlay.Visible then
			respawnSub.Text = string.format("RESPAWNING IN %.1fs...", me.respawnLeft or 0)
		end
	end

	-- Active server-wide Robux event badges
	local ev = snap.serverEvents
	if ev and ((ev.doublePointsLeft or 0) > 0 or (ev.lowGravLeft or 0) > 0) then
		local parts = {}
		if (ev.doublePointsLeft or 0) > 0 then
			local m = math.floor(ev.doublePointsLeft / 60)
			local s = ev.doublePointsLeft % 60
			table.insert(parts, string.format("★ 2× POINTBLITZ %d:%02d", m, s))
		end
		if (ev.lowGravLeft or 0) > 0 then
			local m = math.floor(ev.lowGravLeft / 60)
			local s = ev.lowGravLeft % 60
			table.insert(parts, string.format("🌙 MOON GRAVITY %d:%02d", m, s))
		end
		serverEventPill.Text = table.concat(parts, "   •   ")
		serverEventPill.Visible = true
	else
		serverEventPill.Visible = false
	end

	if shopModal.Visible then
		renderShopContents(false)
	end

	crosshair.Visible = (snap.phase == "playing" or snap.phase == "atrium") and not ClientState.menuOpen and (me == nil or me.alive)
	refreshVoteCards(snap)
	if snap.scoreboard then
		refreshScoreboard(snap.scoreboard)
	end
end)

-- Smooth UI fade/charge updates per frame
RunService.RenderStepped:Connect(function()
	local now = os.clock()
	if bannerFrame.Visible and now >= bannerHideAt then
		bannerFrame.Visible = false
	end
	if hitMarker.Visible and now >= hitHideAt then
		hitMarker.Visible = false
	end
	if ClientState.chargeProgress > 0 then
		chargeBg.Visible = true
		chargeFill.Size = UDim2.fromScale(ClientState.chargeProgress, 1)
	else
		chargeBg.Visible = false
	end
end)
