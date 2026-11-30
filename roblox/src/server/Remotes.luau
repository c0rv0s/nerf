--!strict
-- Remotes — Centralized RemoteEvents container in ReplicatedStorage.Remotes

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = {}

local folder = ReplicatedStorage:FindFirstChild("Remotes") :: Folder?
if not folder then
	local f = Instance.new("Folder")
	f.Name = "Remotes"
	f.Parent = ReplicatedStorage
	folder = f
end

local function ensureEvent(name: string): RemoteEvent
	local existing = (folder :: Folder):FindFirstChild(name)
	if existing and existing:IsA("RemoteEvent") then
		return existing
	end
	local ev = Instance.new("RemoteEvent")
	ev.Name = name
	ev.Parent = folder
	return ev
end

Remotes.FireWeapon = ensureEvent("FireWeapon")
Remotes.WeaponCharge = ensureEvent("WeaponCharge")
Remotes.SwitchWeapon = ensureEvent("SwitchWeapon")
Remotes.Traverse = ensureEvent("Traverse")
Remotes.DoubleJump = ensureEvent("DoubleJump")
Remotes.VoteMap = ensureEvent("VoteMap")
Remotes.LobbyAction = ensureEvent("LobbyAction")
Remotes.ShopAction = ensureEvent("ShopAction")

Remotes.StateSync = ensureEvent("StateSync")
Remotes.ProjectileFx = ensureEvent("ProjectileFx")
Remotes.ImpactFx = ensureEvent("ImpactFx")
Remotes.KillFeed = ensureEvent("KillFeed")
Remotes.Announcement = ensureEvent("Announcement")
Remotes.HallOfFameUpdate = ensureEvent("HallOfFameUpdate")
Remotes.JumpPadFx = ensureEvent("JumpPadFx")

return Remotes
