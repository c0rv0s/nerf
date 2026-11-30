--!strict

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage.Shared
local Physics = require(Shared.ArenaPhysics)
local Prim = require(script.Parent.MapData.MapPrimitives)
local Horse = require(script.Parent.MapData.HorseMount)
local S = Prim.S
local UP = Vector3.yAxis

local Movement = {}

function Movement.reset(actor: any)
	actor.ability = { fuel = 0, cooldown = 0, gallop = 15 }
	local char = actor.player and actor.player.Character
	if not char then return end
	Horse.remove(char)
	char:SetAttribute("ArenaUp", nil)
	char:SetAttribute("GrappleReady", nil)
	char:SetAttribute("ArenaDrive", nil)
	char:SetAttribute("ArenaBreath", nil)
	char:SetAttribute("ArenaHallucination", nil)
	char:SetAttribute("JetpackFuel", nil)
	local root = char:FindFirstChild("HumanoidRootPart")
	local force = root and root:FindFirstChild("ArenaForce")
	if force then force:Destroy() end
	local anchor = root and root:FindFirstChild("ArenaForceAnchor")
	if anchor then anchor:Destroy() end
	local rope = root and root:FindFirstChild("ArenaGrapple") :: Beam?
	if rope then
		local tip = rope.Attachment1 and rope.Attachment1.Parent
		rope:Destroy()
		if tip then tip:Destroy() end
	end
end

local function forceOn(root: BasePart, acceleration: Vector3)
	local force = root:FindFirstChild("ArenaForce") :: VectorForce?
	if acceleration.Magnitude < 0.01 and not force then return end
	if not force then
		local attachment = Instance.new("Attachment")
		attachment.Name = "ArenaForceAnchor"
		attachment.Parent = root
		force = Instance.new("VectorForce")
		force.Name = "ArenaForce"
		force.Attachment0 = attachment
		force.RelativeTo = Enum.ActuatorRelativeTo.World
		force.ApplyAtCenterOfMass = true
		force.Parent = root
	end
	force.Force = acceleration * root.AssemblyMass
end

function Movement.grapple(map: Prim.BuiltMap, root: BasePart, ability: any, direction: any)
	local rope = root:FindFirstChild("ArenaGrapple") :: Beam?
	if rope then
		local tip = rope.Attachment1 and rope.Attachment1.Parent
		rope:Destroy()
		if tip then tip:Destroy() end
	end
	if ability.anchor then
		ability.anchor = nil
		return
	end
	if typeof(direction) ~= "Vector3" or not (direction.Magnitude > 0.9 and direction.Magnitude < 1.1) then return end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { map.folder }
	local hit = workspace:Raycast(root.Position, direction.Unit * 112 * S, params)
	local distance, point = if hit then hit.Distance else 112 * S, if hit then hit.Position else nil
	for _, leaf in ipairs(map.layout.grappleFoliage or {}) do
		local center = Prim.v(table.unpack(leaf.center))
		local delta = center - root.Position
		local projected = delta:Dot(direction)
		local radius = leaf.radius * S
		local squared = radius ^ 2 - (delta:Dot(delta) - projected ^ 2)
		if squared > 0 then
			local near = projected - math.sqrt(squared)
			if near > 0.05 and near < distance then
				distance = near
				point = root.Position + direction * (near + math.min(S, 2 * math.sqrt(squared) - 0.02))
			end
		end
	end
	if not point then return end
	ability.anchor = point
	ability.rope = math.max(4.2 * S, (point - root.Position).Magnitude * 0.82)
	local tip = Instance.new("Part")
	tip.Name = "GrappleAnchor"
	tip.Size = Vector3.one * 0.25
	tip.Color = Color3.fromRGB(173, 247, 105)
	tip.Material = Enum.Material.Neon
	tip.Position = point
	tip.Anchored = true
	tip.CanCollide = false
	tip.CanQuery = false
	tip.CanTouch = false
	tip.Parent = map.folder
	local a = root:FindFirstChild("RootAttachment") or root:FindFirstChildWhichIsA("Attachment")
	if not a then
		a = Instance.new("Attachment")
		a.Parent = root
	end
	local b = Instance.new("Attachment")
	b.Parent = tip
	local beam = Instance.new("Beam")
	beam.Name = "ArenaGrapple"
	beam.Attachment0 = a :: Attachment
	beam.Attachment1 = b
	beam.Width0 = 0.11
	beam.Width1 = 0.055
	beam.Color = ColorSequence.new(Color3.fromRGB(173, 247, 105))
	beam.LightEmission = 0.8
	beam.FaceCamera = true
	beam.Parent = root
end

function Movement.carry(root: BasePart, model: Model, moves: { any }, extent: number)
	if #moves == 0 then return end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { model }
	params.RespectCanCollide = true
	local hit = workspace:Raycast(root.Position, -UP * extent, params)
	if not hit then return end
	for _, move in ipairs(moves) do
		if hit.Instance:IsDescendantOf(move.model) then
			root.CFrame = move.delta * root.CFrame
			break
		end
	end
end

function Movement.step(map: Prim.BuiltMap, actor: any, root: BasePart, dt: number, now: number): (Vector3, number, string?)
	local layout, state = map.layout, actor.ability
	local char = root.Parent :: Model
	local hum = char:FindFirstChildOfClass("Humanoid")
	local height = root.Size.Y / 2 + (hum and hum.HipHeight or 2)
	local position, vel = root.Position, root.AssemblyLinearVelocity
	local up = if map.id == "prism" then Physics.prismUp(position, state.up) else UP
	state.up = up
	local feet = position - up * height
	local gravity = Physics.gravity(layout, feet) * workspace.Gravity / map.robloxGravity
	local acceleration = UP * workspace.Gravity - up * gravity
	local drive = if map.id == "prism" then "wall" else nil
	local speed = layout.speed * S * (if actor.speedTimer > 0 then 1.45 else 1)
	local damage, cause = 0, nil

	if map.id == "bloom" then
		local factor = Physics.bloomCross(feet)
		local scale = Physics.bloomScale(feet)
		speed *= scale
		if factor ~= 1 then
			local destination = feet * factor
			root.CFrame += destination - feet
			root.AssemblyLinearVelocity *= factor
			feet = destination
		elseif vel.Y < -28 * S * scale then
			root.AssemblyLinearVelocity = Vector3.new(vel.X, math.max(vel.Y, -30 * S * scale), vel.Z)
		end
	end

	local water = Physics.water(layout, feet)
	local eyeY = feet.Y / S + 1.55
	local submerged = water and eyeY < water.surfaceY - 0.04
	if water then
		drive = "swim"
		speed *= if submerged then 0.68 else 0.76
		acceleration = UP * workspace.Gravity
		state.breath = if submerged then (state.breath or 0) + dt else 0
		if state.breath > 30 then
			damage, cause = 5 * dt, "Drowning"
		end
	else
		state.breath = 0
		for _, vine in ipairs(layout.climb or {}) do
			local p = feet / S
			if state.climb and p.Y >= vine.minY - 0.45 and p.Y <= vine.maxY + 0.2
				and Vector2.new(p.X - vine.x, p.Z - vine.z).Magnitude < (vine.grabR or vine.r or 1.28) then
				drive = "climb"
				acceleration = UP * workspace.Gravity
				break
			end
		end
	end

	if Physics.lava(layout, feet) then
		speed *= 0.54
		damage, cause = 34 * dt, "Lava"
	end
	for _, sphere in ipairs(layout.killSpheres or {}) do
		local center = Prim.v(table.unpack(sphere.center))
		if (feet - center).Magnitude <= sphere.radius * S then
			damage, cause = 10000, sphere.name or "Hazard"
		end
	end

	if layout.mounted then
		if hum and not state.legs then
			state.legs = Horse.attach(root, hum)
			root.CFrame += UP * 4.1
		end
		if state.legs and now >= (state.horsePose or 0) then
			Horse.animate(state.legs, now, Vector3.new(vel.X, 0, vel.Z).Magnitude)
			state.horsePose = now + 1/24
		end
		if state.galloping and state.gallop > 0 then
			speed = (layout.gallop or 20.5) * S
			state.gallop = math.max(0, state.gallop - dt)
		else
			state.gallop = math.min(15, state.gallop + dt * 0.65)
		end
		local bound = layout.rideBoundary
		if bound then
			local x, z = math.clamp(feet.X, -bound.halfX * S, bound.halfX * S),
				math.clamp(feet.Z, -bound.halfZ * S, bound.halfZ * S)
			if feet.X ~= x or feet.Z ~= z then root.CFrame += Vector3.new(x - feet.X, 0, z - feet.Z) end
		end
		local contacts = state.cactus or {}
		for i, cactus in ipairs(layout.cactus or {}) do
			local overlap = Vector2.new(feet.X / S - cactus.x, feet.Z / S - cactus.z).Magnitude < cactus.radius + 0.55
			if overlap and not contacts[i] then damage, cause = damage + 5, "Cactus" end
			contacts[i] = overlap or nil
		end
		state.cactus = contacts
	end

	for _, track in ipairs(map.tracks or {}) do
		local point, species = track.position, track.species
		if not point then continue end
		local distance = (point - feet).Magnitude
		if species == "toad" and distance < 3.5 and track.effect ~= "normal"
			and now >= (state.nextToad or 0) then
			state.nextToad = now + 20
			state.toadStarts = now + 3
			state.toadEffect = track.effect
		elseif ((species == "shark" and water and distance < 15)
			or (species == "gator" and water and distance < 7)) and now >= (state.lastBite or 0) then
			state.lastBite = now + 5
			damage, cause = if species == "shark" then 55 else 35, if species == "shark" then "Shark" else "Gator"
		end
	end
	if state.toadStarts and now >= state.toadStarts then
		local elapsed = now - state.toadStarts
		if state.toadEffect == "poison" and elapsed < 4 then
			damage, cause = damage + 5 * dt, "Toad Poison"
		elseif state.toadEffect == "hallucinogenic" and elapsed < 10 then
			char:SetAttribute("ArenaHallucination", math.min(1, elapsed, 10 - elapsed))
		else
			char:SetAttribute("ArenaHallucination", nil)
			state.toadStarts, state.toadEffect = nil, nil
		end
	end

	if map.id == "tidebreaker" then
		local surf = layout.water[2]
		local x, z = feet.X / S, feet.Z / S
		if surf.phase == "surge" and state.waveCycle ~= surf.cycle and feet.Y <= 4.6 * S
			and math.abs(x) <= 65 and math.abs(z) <= 35 and x * surf.dx + z * surf.dz < surf.front + 0.8 then
			local push = Vector3.new(surf.dx, 0, surf.dz)
			local shove = push * math.max(0, 13.5 * S - vel:Dot(push))
			root.AssemblyLinearVelocity = Vector3.new(vel.X, math.max(vel.Y, 6.6 * S), vel.Z) + shove
			state.waveCycle = surf.cycle
		end
	elseif map.id == "solar" then
		local time = now - (map.started or now)
		if time % 70 >= 34 and state.flare ~= math.floor(time / 70) then
			state.flare = math.floor(time / 70)
			if Physics.gravity(layout, feet) < map.robloxGravity then
				root.AssemblyLinearVelocity = Vector3.new(vel.X, math.max(vel.Y, 3.8 * S), vel.Z)
				damage, cause = 33, "Solar Flare"
			end
		end
	elseif map.id == "sanctum" and now >= (state.transitAt or 0) then
		for _, side in ipairs({ -1, 1 }) do
			if math.abs(feet.X / S - side * 28) < 3.3 and math.abs(feet.Z / S - side * 46) < 1.45
				and feet.Y < 6.5 * S then
				local destination = Prim.v(-side * 28, 0.1, -side * 44.5)
				root.CFrame += destination - feet
				root.AssemblyLinearVelocity = Vector3.zero
				feet = destination
				state.transitAt = now + 1.25
				break
			end
		end
	end

	if state.jetpack then
		if state.cooldown > 0 then
			state.cooldown -= dt
			if state.cooldown <= 0 then state.fuel = 8 end
		elseif state.thrust and state.fuel > 0 and not water then
			state.fuel = math.max(0, state.fuel - dt)
			if vel.Y < 12 * S then acceleration += UP * 40 * S end
			if state.fuel <= 0 then state.cooldown = 4 end
		end
	end
	if state.anchor and not water then
		local toward = state.anchor - position
		local distance = toward.Magnitude
		if distance > 0.6 then
			local direction = toward / distance
			state.rope = math.max(4.2 * S, math.min(state.rope, distance) - 8.5 * S * dt)
			local stretch = (distance - state.rope) / S
			local pulse = math.min(74, 26 + (if toward.Y > S then 7 else 0) + stretch * 5.5)
			acceleration += direction * pulse * S
			if stretch > 0.1 and vel:Dot(direction) < 0 then
				acceleration -= direction * vel:Dot(direction) * 11
			end
			if vel.Magnitude > 40 * S then root.AssemblyLinearVelocity = vel.Unit * 40 * S end
		end
	end

	forceOn(root, acceleration)
	if hum then
		hum.WalkSpeed = speed
		hum.JumpPower = layout.jump * S * (if map.id == "bloom" then Physics.bloomScale(feet) else 1)
	end
	char:SetAttribute("ArenaDrive", drive)
	char:SetAttribute("ArenaUp", if drive == "wall" then up else nil)
	if now >= (state.sync or 0) then
		state.sync = now + 0.2
		char:SetAttribute("ArenaBreath", if submerged then math.max(0, 30 - state.breath) else nil)
		char:SetAttribute("JetpackFuel", if state.jetpack then state.fuel else nil)
	end
	return feet, damage, cause
end

return Movement
