--!strict
-- WeaponController — First-Person Camera, 3D Blaster Viewmodels, Input,
-- Whomper Charge Warmup, Double-Jump Input, and 60 FPS Client Projectile/Impact FX!

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Weapons = require(Shared:WaitForChild("Weapons"))
local BlasterModel = require(Shared:WaitForChild("BlasterModel"))
local MonetizationConfig = require(Shared:WaitForChild("MonetizationConfig"))
local ClientState = require(script.Parent:WaitForChild("ClientState"))

local localPlayer = Players.LocalPlayer
local localId = "p_" .. tostring(localPlayer.UserId)
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local chargeRemote = remotes:WaitForChild("WeaponCharge") :: RemoteEvent
local fireRemote = remotes:WaitForChild("FireWeapon") :: RemoteEvent
local switchRemote = remotes:WaitForChild("SwitchWeapon") :: RemoteEvent
local djumpRemote = remotes:WaitForChild("DoubleJump") :: RemoteEvent
local stateSync = remotes:WaitForChild("StateSync") :: RemoteEvent
local projFxRemote = remotes:WaitForChild("ProjectileFx") :: RemoteEvent
local impactFxRemote = remotes:WaitForChild("ImpactFx") :: RemoteEvent
local Debris = game:GetService("Debris")
local hofRemote = remotes:WaitForChild("HallOfFameUpdate") :: RemoteEvent

-- Client weapon state
local activeWeapon = "blaster"
local activeSkin: string? = nil
local isFiringMouse = false
local lastShotTime = 0
local recoilOffset = 0
local recoilPitch = 0
local equipLift = 0
local bobPhase = 0
local whomperCharging = false
local whomperChargeStart = 0

-- Viewmodel state
local viewmodel: Model? = nil
local leftViewmodel: Model? = nil
local leftMuzzleFlash: Part? = nil
local leftShot = false
local viewmodelKey = ""
local muzzleFlashPart: Part? = nil
local muzzleFlashTimer = 0

-- Client-side visual projectiles
type VisualProj = {
	id: number,
	part: Part,
	pos: Vector3,
	vel: Vector3,
	gravity: number,
	disc: boolean,
	age: number,
	maxAge: number,
}
local fxFolder = Instance.new("Folder")
fxFolder.Name = "ClientFoamFX"
fxFolder.Parent = workspace

local visualProjs: { [number]: VisualProj } = {}

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function syncCameraMode()
	local snap = ClientState.snapshot
	local phase = if snap then snap.phase else "atrium"
	local alive = if snap and snap.self then snap.self.alive else true
	local lockFP = (phase == "playing" or phase == "atrium") and alive and not ClientState.menuOpen

	if lockFP then
		localPlayer.CameraMode = Enum.CameraMode.LockFirstPerson
		UserInputService.MouseIconEnabled = false
	else
		localPlayer.CameraMode = Enum.CameraMode.Classic
		UserInputService.MouseIconEnabled = true
	end
end

local function rebuildViewmodel()
	local snap = ClientState.snapshot
	local dual = activeWeapon == "blaster" and snap and snap.self and snap.self.dualBlaster == true
	local key = activeWeapon .. ":" .. (activeSkin or "none") .. (if dual then ":dual" else "")
	if viewmodelKey == key and viewmodel then
		return
	end
	if viewmodel then
		viewmodel:Destroy()
		viewmodel = nil
	end
	if leftViewmodel then
		leftViewmodel:Destroy()
		leftViewmodel, leftMuzzleFlash = nil, nil
	end
	viewmodelKey = key
	leftShot = false
	local m = BlasterModel.build(activeWeapon, activeSkin)
	m.Name = "FPS_Viewmodel"
	for _, c in ipairs(m:GetChildren()) do
		if c:IsA("BasePart") and c ~= m.PrimaryPart then
			c:SetAttribute("LocalOffset", c.CFrame)
		end
	end
	m.Parent = workspace.CurrentCamera
	viewmodel = m
	equipLift = 1.0

	-- Attach invisible flash sphere at muzzle
	local muzzle = m:FindFirstChild("Muzzle") :: Part?
	if muzzle then
		local flash = Instance.new("Part")
		flash.Name = "MuzzleFlash"
		flash.Shape = Enum.PartType.Ball
		flash.Size = Vector3.new(0.9, 0.9, 0.9)
		flash.Color = rgb(Weapons.get(activeWeapon).color)
		flash.Material = Enum.Material.Neon
		flash.Transparency = 1
		flash.Anchored = true
		flash.CanCollide = false
		flash.CanQuery = false
		flash.CastShadow = false
		flash.Parent = m
		flash:SetAttribute("LocalOffset", muzzle.CFrame)
		muzzleFlashPart = flash
	end
	if dual then
		leftViewmodel = m:Clone()
		leftViewmodel.Name = "FPS_LeftBlaster"
		leftViewmodel.Parent = workspace.CurrentCamera
		leftMuzzleFlash = leftViewmodel:FindFirstChild("MuzzleFlash") :: Part?
	end
end

local function canUseWeapon(wid: string): boolean
	local snap = ClientState.snapshot
	if not snap or not snap.self then
		return wid == "blaster"
	end
	if wid == "blaster" then
		return true
	end
	local owned = snap.self.owned
	local ammo = snap.self.ammo
	return owned and owned[wid] == true and ammo and (ammo[wid] or 0) > 0
end

local function selectWeapon(wid: string)
	if not canUseWeapon(wid) then
		return
	end
	if wid ~= activeWeapon then
		activeWeapon = wid
		whomperCharging = false
		ClientState.chargeProgress = 0
		rebuildViewmodel()
		switchRemote:FireServer(wid)
		ClientState.playSound("pickup")
	end
end

local function cycleWeapon(delta: number)
	local idx = 1
	for i, id in ipairs(Weapons.ORDER) do
		if id == activeWeapon then
			idx = i
			break
		end
	end
	local n = #Weapons.ORDER
	for step = 1, n - 1 do
		local nextIdx = ((idx - 1 + step * delta) % n + n) % n + 1
		local cand = Weapons.ORDER[nextIdx]
		if canUseWeapon(cand) then
			selectWeapon(cand)
			return
		end
	end
end

ClientState.registerWeaponHandlers(selectWeapon, cycleWeapon)

-- Sync server snapshots & Hall of Fame
stateSync.OnClientEvent:Connect(function(snap: any)
	ClientState.setSnapshot(snap)
	if snap and snap.self then
		if snap.self.weapon and snap.self.weapon ~= activeWeapon and canUseWeapon(snap.self.weapon) then
			activeWeapon = snap.self.weapon
		end
		activeSkin = snap.self.medalKind or snap.self.equippedSkin
		rebuildViewmodel()
	end
	syncCameraMode()
end)

hofRemote.OnClientEvent:Connect(function(entries: { any })
	ClientState.setHallOfFame(entries)
end)

-- Spawn glowing damage starburst popup in 3D space
local function spawnDamageNumber(pos: Vector3, damage: number, isHeadshot: boolean)
	local p = Instance.new("Part")
	p.Size = Vector3.new(0.2, 0.2, 0.2)
	p.Position = pos + Vector3.new((math.random() - 0.5) * 1.6, 1.5, (math.random() - 0.5) * 1.6)
	p.Transparency = 1
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.Parent = fxFolder

	local bb = Instance.new("BillboardGui")
	bb.Size = if isHeadshot then UDim2.fromOffset(110, 48) else UDim2.fromOffset(78, 36)
	bb.AlwaysOnTop = true
	bb.Parent = p

	local lbl = Instance.new("TextLabel")
	lbl.Size = UDim2.fromScale(1, 1)
	lbl.BackgroundTransparency = 1
	lbl.Font = Enum.Font.GothamBlack
	lbl.TextScaled = true
	lbl.TextColor3 = if isHeadshot then Color3.fromRGB(255, 64, 96) else Color3.fromRGB(255, 224, 72)
	lbl.TextStrokeTransparency = 0.05
	lbl.TextStrokeColor3 = Color3.fromRGB(28, 12, 48)
	lbl.Text = if isHeadshot then tostring(damage) .. "!" else tostring(damage)
	lbl.Parent = bb

	task.spawn(function()
		local start = os.clock()
		while os.clock() - start < 0.85 do
			local dt = RunService.RenderStepped:Wait()
			p.Position = p.Position + Vector3.new(0, 7.5 * dt, 0)
			lbl.TextTransparency = math.clamp((os.clock() - start) / 0.85, 0, 1)
		end
		p:Destroy()
	end)
end

-- Client-side visual projectile stream
projFxRemote.OnClientEvent:Connect(function(data: any)
	if type(data) ~= "table" then return end
	local col = rgb(data.color or { 255, 160, 32 })
	if data.segments then
		local life = data.life or 0.2
		for _, segment in ipairs(data.segments) do
			local a, b = segment[1], segment[2]
			local part = Instance.new("Part")
			local width = math.max(0.12, data.size or 0.2) * (1 + (segment[3] or 0) * 0.2)
			part.Name = "EnergyBeam"
			part.Size = Vector3.new(width, width, (b - a).Magnitude)
			part.CFrame = CFrame.lookAt((a + b) / 2, b)
			part.Anchored = true
			part.CanCollide = false
			part.CanTouch = false
			part.CanQuery = false
			part.CastShadow = false
			part.Color = col
			part.Material = Enum.Material.Neon
			part.Parent = fxFolder
			Debris:AddItem(part, life)
		end
		return
	end
	if not data.id then return end
	local existing = visualProjs[data.id]
	if existing and existing.part.Parent then
		existing.pos = data.pos
		existing.vel = data.vel
		existing.gravity = data.gravity or existing.gravity
		return
	end

	local p = Instance.new("Part")
	p.Name = "FoamProj_" .. tostring(data.id)
	p.Color = col
	p.Material = Enum.Material.Neon
	p.Anchored = true
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.CastShadow = false

	local r = math.max(0.28, tonumber(data.size) or 0.4)
	if data.disc then
		p.Shape = Enum.PartType.Cylinder
		p.Size = Vector3.new(0.26, r * 2.6, r * 2.6)
	elseif data.weaponId == "zooka" or data.weaponId == "loophole" or data.weaponId == "whomper" or data.isChild then
		p.Shape = Enum.PartType.Ball
		p.Size = Vector3.new(r * 2.1, r * 2.1, r * 2.1)
	else
		-- Sleek elongated foam dart bolt!
		p.Size = Vector3.new(r * 1.0, r * 1.0, r * 5.2)
	end

	-- Crisp glowing trail for signature weapons
	local a0 = Instance.new("Attachment")
	a0.Position = Vector3.new(0, r * 0.45, 0)
	a0.Parent = p
	local a1 = Instance.new("Attachment")
	a1.Position = Vector3.new(0, -r * 0.45, 0)
	a1.Parent = p
	local trail = Instance.new("Trail")
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Color = ColorSequence.new(col)
	trail.Lifetime = if data.weaponId == "hyper" then 0.22 else 0.14
	trail.Transparency = NumberSequence.new(0.15, 1)
	trail.LightEmission = 1
	trail.Parent = p

	p.CFrame = CFrame.lookAt(data.pos, data.pos + data.vel)
	p.Parent = fxFolder

	visualProjs[data.id] = {
		id = data.id,
		part = p,
		pos = data.pos,
		vel = data.vel,
		gravity = tonumber(data.gravity) or 0,
		disc = data.disc == true,
		age = 0,
		maxAge = data.life or 4.8,
	}
end)

impactFxRemote.OnClientEvent:Connect(function(data: any)
	if type(data) ~= "table" then
		return
	end
	if data.id and visualProjs[data.id] then
		local vp = visualProjs[data.id]
		if vp.part.Parent then
			vp.part:Destroy()
		end
		visualProjs[data.id] = nil
	end

	local pos = data.pos
	if typeof(pos) ~= "Vector3" then
		return
	end
	local col = rgb(data.color or { 255, 200, 64 })

	-- Expanding neon impact / splash shockwave sphere!
	local ring = Instance.new("Part")
	ring.Shape = Enum.PartType.Ball
	ring.Position = pos
	ring.Color = col
	ring.Material = Enum.Material.Neon
	ring.Transparency = 0.25
	ring.Anchored = true
	ring.CanCollide = false
	ring.CanQuery = false
	ring.CastShadow = false
	ring.Size = Vector3.new(1.2, 1.2, 1.2)
	ring.Parent = fxFolder

	local maxDia = if data.isSplash then math.max(8, (tonumber(data.radius) or 12) * 1.4) else 3.8
	if data.isSplash then
		ClientState.playSound("explosion")
	end

	task.spawn(function()
		local start = os.clock()
		local dur = if data.isSplash then 0.34 else 0.16
		while os.clock() - start < dur do
			RunService.RenderStepped:Wait()
			local a = math.clamp((os.clock() - start) / dur, 0, 1)
			local s = 1.2 + (maxDia - 1.2) * (1 - (1 - a) * (1 - a))
			ring.Size = Vector3.new(s, s, s)
			ring.Transparency = 0.25 + a * 0.75
		end
		ring:Destroy()
	end)

	-- Hitmarker + floating arcade damage number for local shooter!
	if data.isHit and data.attackerId == localId and (tonumber(data.damage) or 0) > 0 then
		ClientState.triggerHitmarker(data.isHeadshot == true, tonumber(data.damage) or 0)
		ClientState.playSound(if data.isHeadshot then "headshot" else "hit")
		spawnDamageNumber(pos, tonumber(data.damage) or 0, data.isHeadshot == true)
	end
end)

local function executeShot()
	local cam = workspace.CurrentCamera
	if not cam then
		return
	end
	local def = Weapons.get(activeWeapon)
	local now = os.clock()
	local snap = ClientState.snapshot
	local hasTurbo = snap and snap.self and snap.self.ownedPasses and snap.self.ownedPasses.TURBO_BLASTER == true
	local effRof = def.rof
	if activeWeapon == "blaster" then
		if hasTurbo then effRof *= MonetizationConfig.TURBO_ROF_MULT end
		if snap and snap.self and snap.self.dualBlaster then effRof *= 2 end
	end
	if now - lastShotTime < (1 / math.max(0.2, effRof)) then
		return
	end
	if not canUseWeapon(activeWeapon) then
		selectWeapon("blaster")
		return
	end
	lastShotTime = now
	if leftViewmodel then leftShot = not leftShot end

	-- Compute exact muzzle origin & aim direction straight through screen center
	local origin = cam.CFrame.Position + cam.CFrame.LookVector * 2.2
	local dir = cam.CFrame.LookVector

	fireRemote:FireServer({
		weaponId = activeWeapon,
		origin = origin,
		dir = dir,
	})

	-- Crisp local recoil, muzzle flash & blaster sound!
	recoilOffset = math.min(1.6, recoilOffset + def.recoil * 0.42)
	recoilPitch = math.min(0.14, recoilPitch + def.cameraKick)
	muzzleFlashTimer = 0.055
	ClientState.playSound(def.id)
end

-- Input bindings (Mouse, 1-8, Scroll, Q/E, Space Double-Jump, Gamepad)
UserInputService.InputBegan:Connect(function(input: InputObject, gameProcessed: boolean)
	if gameProcessed then
		return
	end
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.KeyCode == Enum.KeyCode.ButtonR2 then
		if not ClientState.menuOpen then
			isFiringMouse = true
		end
	elseif input.KeyCode == Enum.KeyCode.Q or input.KeyCode == Enum.KeyCode.ButtonL1 then
		cycleWeapon(-1)
	elseif input.KeyCode == Enum.KeyCode.E or input.KeyCode == Enum.KeyCode.ButtonR1 then
		cycleWeapon(1)
	elseif input.KeyCode == Enum.KeyCode.Space or input.KeyCode == Enum.KeyCode.ButtonA then
		local char = localPlayer.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		local snap = ClientState.snapshot
		local hasExo = snap and snap.self and snap.self.ownedPasses and snap.self.ownedPasses.EXO_BOOSTER == true
		if hum and snap and snap.self and ((snap.self.djumpTimer or 0) > 0 or hasExo) then
			local st = hum:GetState()
			if st == Enum.HumanoidStateType.Freefall or st == Enum.HumanoidStateType.Jumping then
				djumpRemote:FireServer()
			end
		end
	else
		-- Number keys 1..8 switch blasters directly!
		local slotMap: { [Enum.KeyCode]: number } = {
			[Enum.KeyCode.One] = 1,
			[Enum.KeyCode.Two] = 2,
			[Enum.KeyCode.Three] = 3,
			[Enum.KeyCode.Four] = 4,
			[Enum.KeyCode.Five] = 5,
			[Enum.KeyCode.Six] = 6,
			[Enum.KeyCode.Seven] = 7,
			[Enum.KeyCode.Eight] = 8,
			[Enum.KeyCode.Nine] = 9,
		}
		local slot = slotMap[input.KeyCode]
		local snap = ClientState.snapshot
		local inventory = snap and snap.self
		if slot and inventory then
			local blaster = Weapons.loadedInSlot(slot, inventory.owned or {}, inventory.ammo or {})
			if blaster then selectWeapon(blaster) end
		end
	end
end)

UserInputService.InputEnded:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.KeyCode == Enum.KeyCode.ButtonR2 then
		isFiringMouse = false
	end
end)

UserInputService.InputChanged:Connect(function(input: InputObject, gameProcessed: boolean)
	if gameProcessed or ClientState.menuOpen then
		return
	end
	if input.UserInputType == Enum.UserInputType.MouseWheel then
		if input.Position.Z > 0 then
			cycleWeapon(-1)
		elseif input.Position.Z < 0 then
			cycleWeapon(1)
		end
	end
end)

-- Main 60 FPS RenderStepped loop: Viewmodel animation, Firing/Charge, & Client Projectile Motion!
rebuildViewmodel()

RunService.RenderStepped:Connect(function(dt: number)
	local now = os.clock()
	syncCameraMode()

	-- 1. Step client visual projectiles smoothly at 60 FPS
	for id, vp in pairs(visualProjs) do
		vp.age += dt
		if vp.age >= vp.maxAge or not vp.part.Parent then
			if vp.part.Parent then
				vp.part:Destroy()
			end
			visualProjs[id] = nil
			continue
		end
		if vp.gravity ~= 0 then
			vp.vel = vp.vel + Vector3.new(0, -vp.gravity * dt, 0)
		end
		vp.pos = vp.pos + vp.vel * dt
		if vp.disc then
			vp.part.CFrame = CFrame.new(vp.pos) * CFrame.Angles(0, now * 16, math.rad(90))
		else
			vp.part.CFrame = CFrame.lookAt(vp.pos, vp.pos + vp.vel)
		end
	end

	-- 2. Trigger firing & Whomper charge-up
	local snap = ClientState.snapshot
	local phase = if snap then snap.phase else "atrium"
	local alive = if snap and snap.self then snap.self.alive else true
	local canFire = (phase == "playing" or phase == "atrium") and alive and not ClientState.menuOpen
	local wantsFire = (isFiringMouse or ClientState.mobileFiring) and canFire

	local def = Weapons.get(activeWeapon)
	if def.warmup and def.warmup > 0 then
		if wantsFire and not whomperCharging and now - lastShotTime >= (1 / def.rof) then
			whomperCharging = true
			whomperChargeStart = now
			chargeRemote:FireServer(true)
			ClientState.playSound("powerup")
		end
		if whomperCharging then
			local progress = math.clamp((now - whomperChargeStart) / def.warmup, 0, 1)
			ClientState.chargeProgress = progress
			if not wantsFire then
				chargeRemote:FireServer(false)
				whomperCharging = false
				ClientState.chargeProgress = 0
			elseif progress >= 1 then
				whomperCharging = false
				ClientState.chargeProgress = 0
				executeShot()
			end
		else
			ClientState.chargeProgress = 0
		end
	else
		if whomperCharging then chargeRemote:FireServer(false) end
		whomperCharging = false
		ClientState.chargeProgress = 0
		if wantsFire then
			executeShot()
		end
	end

	-- 3. Position 3D First-Person Viewmodel cleanly in front of Camera!
	local cam = workspace.CurrentCamera
	if not cam then
		return
	end
	if not viewmodel or not viewmodel.PrimaryPart then
		rebuildViewmodel()
	end
	local vm = viewmodel
	if vm and vm.PrimaryPart then
		local showVM = canFire
		if not showVM then
			vm.Parent = nil
			if leftViewmodel then leftViewmodel.Parent = nil end
		else
			if vm.Parent ~= cam then
				vm.Parent = cam
			end
			recoilOffset = math.max(0, recoilOffset - dt * 6.5)
			recoilPitch = math.max(0, recoilPitch - dt * 0.45)
			equipLift = math.max(0, equipLift - dt * 5.2)

			local char = localPlayer.Character
			local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
			local speed = if hrp then Vector3.new(hrp.AssemblyLinearVelocity.X, 0, hrp.AssemblyLinearVelocity.Z).Magnitude else 0
			if speed > 3 then
				bobPhase += dt * 11.5
			else
				bobPhase += dt * 1.8
			end
			local bobX = math.cos(bobPhase * 0.5) * (if speed > 3 then 0.055 else 0.008)
			local bobY = math.abs(math.sin(bobPhase)) * (if speed > 3 then 0.055 else 0.008)
			local chargeShake = if whomperCharging then (math.random() - 0.5) * 0.05 * ClientState.chargeProgress else 0

			local offset = CFrame.new(
				0.98 + bobX + chargeShake,
				-0.78 - bobY - equipLift * 0.55 + chargeShake,
				-1.45 + recoilOffset * 0.42
			) * CFrame.Angles(recoilPitch + recoilOffset * 0.14, math.rad(-2), 0)

			local baseCF = cam.CFrame * offset
			vm.PrimaryPart.CFrame = baseCF
			for _, child in ipairs(vm:GetChildren()) do
				if child:IsA("BasePart") and child ~= vm.PrimaryPart then
					local rel = child:GetAttribute("LocalOffset")
					if typeof(rel) == "CFrame" then
						child.CFrame = baseCF * rel
					end
				end
			end

			if leftViewmodel and leftViewmodel.PrimaryPart then
				leftViewmodel.Parent = cam
				local left = cam.CFrame * CFrame.new(-0.98 - bobX, -0.78 - bobY - equipLift * 0.55,
					-1.45 + (if leftShot then recoilOffset * 0.42 else 0)) * CFrame.Angles(recoilPitch, 0.035, 0)
				leftViewmodel.PrimaryPart.CFrame = left
				for _, part in ipairs(leftViewmodel:GetChildren()) do
					local rel = part:GetAttribute("LocalOffset")
					if part:IsA("BasePart") and typeof(rel) == "CFrame" then part.CFrame = left * rel end
				end
			end

			-- Muzzle flash decay
			if muzzleFlashPart then
				if muzzleFlashTimer > 0 then
					muzzleFlashTimer = math.max(0, muzzleFlashTimer - dt)
					muzzleFlashPart.Transparency = if leftShot then 1 else 0.15
					if leftMuzzleFlash then leftMuzzleFlash.Transparency = if leftShot then 0.15 else 1 end
					local sc = 0.9 + (muzzleFlashTimer / 0.055) * 0.8
					muzzleFlashPart.Size = Vector3.new(sc, sc, sc)
					if leftMuzzleFlash then leftMuzzleFlash.Size = muzzleFlashPart.Size end
				else
					muzzleFlashPart.Transparency = 1
					if leftMuzzleFlash then leftMuzzleFlash.Transparency = 1 end
				end
			end
		end
	end
end)
