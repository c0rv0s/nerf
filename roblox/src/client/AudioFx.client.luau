--!strict
-- AudioFx — Arcade Blaster & Event Sound Effects Player
-- Uses built-in classic Roblox audio IDs with pitch & volume tuning so every shot,
-- ricochet, PointBlast orb pickup, jump pad, and kill feels crisp with zero errors!

local SoundService = game:GetService("SoundService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local ClientState = require(script.Parent:WaitForChild("ClientState"))

local SFX_PROFILES: { [string]: { id: string, vol: number, pitch: number } } = {
	blaster = { id = "rbxassetid://12222124", vol = 0.42, pitch = 1.45 },
	scatter = { id = "rbxassetid://12222058", vol = 0.52, pitch = 0.92 },
	pulsar = { id = "rbxassetid://12222124", vol = 0.34, pitch = 2.05 },
	sidewinder = { id = "rbxassetid://12222200", vol = 0.48, pitch = 1.55 },
	zooka = { id = "rbxassetid://12222084", vol = 0.62, pitch = 0.72 },
	hyper = { id = "rbxassetid://12222124", vol = 0.58, pitch = 2.55 },
	parasite = { id = "rbxassetid://12222124", vol = 0.48, pitch = 1.85 },
	whomper = { id = "rbxassetid://12222084", vol = 0.72, pitch = 0.52 },
	loophole = { id = "rbxassetid://12222084", vol = 0.60, pitch = 0.83 },
	refractor = { id = "rbxassetid://12222200", vol = 0.45, pitch = 2.10 },
	thunderbolt = { id = "rbxassetid://12222058", vol = 0.65, pitch = 0.76 },
	warning = { id = "rbxassetid://12222253", vol = 0.64, pitch = 0.68 },
	hit = { id = "rbxassetid://12221967", vol = 0.42, pitch = 1.8 },
	headshot = { id = "rbxassetid://12222253", vol = 0.65, pitch = 1.6 },
	kill = { id = "rbxassetid://12222253", vol = 0.6, pitch = 1.25 },
	coin = { id = "rbxassetid://12222253", vol = 0.55, pitch = 1.45 },
	star = { id = "rbxassetid://12222253", vol = 0.7, pitch = 1.15 },
	powerup = { id = "rbxassetid://12222253", vol = 0.62, pitch = 0.95 },
	pickup = { id = "rbxassetid://12221967", vol = 0.45, pitch = 1.35 },
	heal = { id = "rbxassetid://12221967", vol = 0.45, pitch = 1.15 },
	jumppad = { id = "rbxassetid://12222200", vol = 0.52, pitch = 1.2 },
	explosion = { id = "rbxassetid://12222084", vol = 0.55, pitch = 0.85 },
}

local function play(name: string)
	local prof = SFX_PROFILES[name] or SFX_PROFILES.pickup
	local s = Instance.new("Sound")
	s.SoundId = prof.id
	s.Volume = prof.vol
	s.PlaybackSpeed = prof.pitch * (0.96 + math.random() * 0.08)
	s.Parent = SoundService
	pcall(function()
		s:Play()
	end)
	task.delay(2.0, function()
		if s.Parent then
			s:Destroy()
		end
	end)
end

ClientState.onSound(play)

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local jumpPadFx = remotes:WaitForChild("JumpPadFx") :: RemoteEvent
jumpPadFx.OnClientEvent:Connect(function()
	play("jumppad")
end)
