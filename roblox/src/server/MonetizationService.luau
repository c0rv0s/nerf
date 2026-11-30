--!strict
-- MonetizationService — Official Roblox MarketplaceService Gamepasses & Developer Products
-- Handles ownership checks, instant post-purchase unlocks, idempotent ProcessReceipt,
-- equipped blaster skins, Force-Arena selection, and server-wide event timers!

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local MonetizationConfig = require(ReplicatedStorage.Shared.MonetizationConfig)
local MapCatalog = require(ReplicatedStorage.Shared.MapCatalog)
local Remotes = require(script.Parent.Remotes)

export type ProductCallbacks = {
	onDoublePoints: (buyer: Player, durationSec: number) -> (),
	onLowGravity: (buyer: Player, durationSec: number) -> (),
	onMythicSupply: (buyer: Player) -> (),
	onForceArena: (buyer: Player, mapId: string) -> (),
	onPassesChanged: (player: Player) -> (),
}

local MonetizationService = {}

local ownedPassesByUser: { [number]: { [string]: boolean } } = {}
local equippedSkinByUser: { [number]: string } = {}
local pendingArenaByUser: { [number]: string } = {}
local processedReceipts: { [string]: boolean } = {}

local doublePointsEndsAt = 0
local lowGravEndsAt = 0
local callbacks: ProductCallbacks? = nil

function MonetizationService.configure(cbs: ProductCallbacks)
	callbacks = cbs
end

function MonetizationService.getOwnedPasses(player: Player): { [string]: boolean }
	local map = ownedPassesByUser[player.UserId]
	if not map then
		map = {}
		ownedPassesByUser[player.UserId] = map
	end
	return map
end

function MonetizationService.hasPass(player: Player, passKey: string): boolean
	return MonetizationService.getOwnedPasses(player)[passKey] == true
end

function MonetizationService.getEquippedSkin(player: Player): string
	local sk = equippedSkinByUser[player.UserId] or "default"
	if not MonetizationConfig.canEquipSkin(sk, MonetizationService.getOwnedPasses(player)) then
		return "default"
	end
	return sk
end

function MonetizationService.getSkinTrailColor(player: Player): { number }?
	local sk = MonetizationService.getEquippedSkin(player)
	if sk == "default" then
		return nil
	end
	local def = MonetizationConfig.SKIN_BY_ID[sk]
	return if def then def.trailColor else nil
end

function MonetizationService.getPendingForceArena(player: Player): string
	local m = pendingArenaByUser[player.UserId]
	if m and MapCatalog.MAPS[m] and m ~= "atrium" then
		return m
	end
	return "city"
end

function MonetizationService.isDoublePointsActive(now: number): boolean
	return now < doublePointsEndsAt
end

function MonetizationService.isLowGravActive(now: number): boolean
	return now < lowGravEndsAt
end

function MonetizationService.getServerEventTimers(now: number): { doublePointsLeft: number, lowGravLeft: number }
	return {
		doublePointsLeft = math.max(0, math.ceil(doublePointsEndsAt - now)),
		lowGravLeft = math.max(0, math.ceil(lowGravEndsAt - now)),
	}
end

function MonetizationService.loadPlayerPasses(player: Player)
	local owned = MonetizationService.getOwnedPasses(player)
	for _, gp in ipairs(MonetizationConfig.GAMEPASSES) do
		if gp.id > 0 then
			local ok, owns = pcall(function()
				return MarketplaceService:UserOwnsGamePassAsync(player.UserId, gp.id)
			end)
			if ok and owns then
				owned[gp.key] = true
			end
		end
	end
	if callbacks then
		callbacks.onPassesChanged(player)
	end
end

function MonetizationService.onPlayerRemoving(player: Player)
	ownedPassesByUser[player.UserId] = nil
	equippedSkinByUser[player.UserId] = nil
	pendingArenaByUser[player.UserId] = nil
end

-- Instant unlock when a Gamepass purchase completes in-session!
MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player: Player, passId: number, wasPurchased: boolean)
	if not wasPurchased then
		return
	end
	local gp = MonetizationConfig.PASS_BY_ID[passId]
	if not gp then
		return
	end
	local owned = MonetizationService.getOwnedPasses(player)
	owned[gp.key] = true
	-- Auto-equip VIP Gold-Chrome or Cyber Synth when first unlocked!
	if gp.key == "VIP_ARENA" and MonetizationService.getEquippedSkin(player) == "default" then
		equippedSkinByUser[player.UserId] = "vip_gold"
	elseif gp.key == "NEON_SKINS" and MonetizationService.getEquippedSkin(player) == "default" then
		equippedSkinByUser[player.UserId] = "cyber"
	end
	Remotes.Announcement:FireClient(player, {
		title = "UNLOCKED: " .. string.upper(gp.name) .. "!",
		subtitle = "PERKS ACTIVE IMMEDIATELY!",
		color = gp.accent,
		sound = "star",
	})
	if callbacks then
		callbacks.onPassesChanged(player)
	end
end)

-- Official ProcessReceipt for all 4 Repeatable Developer Products
MarketplaceService.ProcessReceipt = function(receiptInfo: any)
	local purchaseId = tostring(receiptInfo.PurchaseId or "")
	if purchaseId ~= "" and processedReceipts[purchaseId] then
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end

	local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	local prod = MonetizationConfig.PRODUCT_BY_ID[receiptInfo.ProductId]
	if not prod then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	local now = os.clock()
	if prod.key == "SERVER_DOUBLE_POINTS" then
		doublePointsEndsAt = math.max(doublePointsEndsAt, now) + MonetizationConfig.DOUBLE_POINTS_DURATION
		if callbacks then
			callbacks.onDoublePoints(player, MonetizationConfig.DOUBLE_POINTS_DURATION)
		end
	elseif prod.key == "SERVER_LOW_GRAV" then
		lowGravEndsAt = math.max(lowGravEndsAt, now) + MonetizationConfig.LOW_GRAV_DURATION
		if callbacks then
			callbacks.onLowGravity(player, MonetizationConfig.LOW_GRAV_DURATION)
		end
	elseif prod.key == "MYTHIC_SUPPLY" then
		if callbacks then
			callbacks.onMythicSupply(player)
		end
	elseif prod.key == "FORCE_ARENA" then
		local targetMap = MonetizationService.getPendingForceArena(player)
		if callbacks then
			callbacks.onForceArena(player, targetMap)
		end
	end

	if purchaseId ~= "" then
		processedReceipts[purchaseId] = true
	end
	return Enum.ProductPurchaseDecision.PurchaseGranted
end

-- Client ShopAction handler (Prompt Pass / Prompt Product / Equip Skin / Set Force Arena Target)
Remotes.ShopAction.OnServerEvent:Connect(function(player: Player, payload: any)
	if type(payload) ~= "table" then
		return
	end
	local action = payload.action
	if action == "promptPass" and type(payload.key) == "string" then
		local gp = MonetizationConfig.PASS_BY_KEY[payload.key]
		if not gp then
			return
		end
		if MonetizationService.hasPass(player, gp.key) then
			return
		end
		if gp.id > 0 then
			pcall(function()
				MarketplaceService:PromptGamePassPurchase(player, gp.id)
			end)
		else
			Remotes.Announcement:FireClient(player, {
				title = "STORE SYNCING...",
				subtitle = "Pass ID activating shortly!",
				color = { 255, 212, 64 },
				sound = "pickup",
			})
		end
	elseif action == "promptProduct" and type(payload.key) == "string" then
		local prod = MonetizationConfig.PRODUCT_BY_KEY[payload.key]
		if not prod then
			return
		end
		if prod.key == "FORCE_ARENA" and type(payload.mapId) == "string" then
			if MapCatalog.MAPS[payload.mapId] and payload.mapId ~= "atrium" then
				pendingArenaByUser[player.UserId] = payload.mapId
			end
		end
		if prod.id > 0 then
			pcall(function()
				MarketplaceService:PromptProductPurchase(player, prod.id)
			end)
		end
	elseif action == "equipSkin" and type(payload.skinId) == "string" then
		if MonetizationConfig.canEquipSkin(payload.skinId, MonetizationService.getOwnedPasses(player)) then
			equippedSkinByUser[player.UserId] = payload.skinId
			local sk = MonetizationConfig.SKIN_BY_ID[payload.skinId]
			Remotes.Announcement:FireClient(player, {
				title = "EQUIPPED: " .. string.upper(if sk then sk.name else payload.skinId),
				subtitle = "BLASTER FINISH & TRAIL UPDATED",
				color = if sk then sk.trailColor else { 255, 160, 32 },
				sound = "pickup",
			})
			if callbacks then
				callbacks.onPassesChanged(player)
			end
		end
	elseif action == "setForceArenaTarget" and type(payload.mapId) == "string" then
		if MapCatalog.MAPS[payload.mapId] and payload.mapId ~= "atrium" then
			pendingArenaByUser[player.UserId] = payload.mapId
			if callbacks then
				callbacks.onPassesChanged(player)
			end
		end
	end
end)

return MonetizationService
