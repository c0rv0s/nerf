--!strict
-- ClientState — Shared client-side reactive store linking WeaponController, AudioFx, and HudController

local ClientState = {}

ClientState.snapshot = nil :: any
ClientState.hallOfFame = {} :: { any }
ClientState.menuOpen = false
ClientState.mobileFiring = false
ClientState.chargeProgress = 0 -- 0..1 for Whomper charge warmup

local stateListeners: { (any) -> () } = {}
local hofListeners: { ({ any }) -> () } = {}
local soundListeners: { (string) -> () } = {}
local hitListeners: { (boolean, number) -> () } = {}
local switchWeaponCb: ((string) -> ())? = nil
local cycleWeaponCb: ((number) -> ())? = nil

function ClientState.setSnapshot(snap: any)
	ClientState.snapshot = snap
	for _, fn in ipairs(stateListeners) do
		fn(snap)
	end
end

function ClientState.onState(fn: (any) -> ())
	table.insert(stateListeners, fn)
	if ClientState.snapshot then
		fn(ClientState.snapshot)
	end
end

function ClientState.setHallOfFame(list: { any })
	ClientState.hallOfFame = list
	for _, fn in ipairs(hofListeners) do
		fn(list)
	end
end

function ClientState.onHallOfFame(fn: ({ any }) -> ())
	table.insert(hofListeners, fn)
	if #ClientState.hallOfFame > 0 then
		fn(ClientState.hallOfFame)
	end
end

function ClientState.playSound(name: string)
	for _, fn in ipairs(soundListeners) do
		fn(name)
	end
end

function ClientState.onSound(fn: (string) -> ())
	table.insert(soundListeners, fn)
end

function ClientState.triggerHitmarker(isHeadshot: boolean, dmg: number)
	for _, fn in ipairs(hitListeners) do
		fn(isHeadshot, dmg)
	end
end

function ClientState.onHitmarker(fn: (boolean, number) -> ())
	table.insert(hitListeners, fn)
end

function ClientState.registerWeaponHandlers(onSelect: (string) -> (), onCycle: (number) -> ())
	switchWeaponCb = onSelect
	cycleWeaponCb = onCycle
end

function ClientState.requestWeapon(weaponId: string)
	if switchWeaponCb then
		switchWeaponCb(weaponId)
	end
end

function ClientState.cycleWeapon(delta: number)
	if cycleWeaponCb then
		cycleWeaponCb(delta)
	end
end

return ClientState
