--!strict

local S = require(script.Parent:WaitForChild("Constants")).SCALE
local Physics = {}

function Physics.inPolygon(points: { { number } }, x: number, z: number): boolean
	local inside = false
	local previous = points[#points]
	for _, point in ipairs(points) do
		if (point[2] > z) ~= (previous[2] > z)
			and x < (previous[1] - point[1]) * (z - point[2]) / (previous[2] - point[2]) + point[1] then
			inside = not inside
		end
		previous = point
	end
	return inside
end

function Physics.inZone(zone: any, x: number, z: number): boolean
	if zone.minX and (x < zone.minX or x > zone.maxX or z < zone.minZ or z > zone.maxZ) then return false end
	if zone.points and not Physics.inPolygon(zone.points, x, z) then return false end
	for _, hole in ipairs(zone.holes or {}) do
		if Physics.inPolygon(hole, x, z) then return false end
	end
	return true
end

function Physics.water(layout: any, feet: Vector3): any?
	local x, y, z = feet.X / S, feet.Y / S, feet.Z / S
	for _, zone in ipairs(layout.water or {}) do
		if y < zone.surfaceY - 0.12 and y >= zone.bottomY - 0.65 and Physics.inZone(zone, x, z) then
			return zone
		end
	end
	return nil
end

function Physics.lava(layout: any, feet: Vector3): boolean
	local x, y, z = feet.X / S, feet.Y / S, feet.Z / S
	for _, zone in ipairs(layout.hazards or {}) do
		if y < zone.maxY and y >= (zone.minY or -10000) and Physics.inZone(zone, x, z) then return true end
	end
	return false
end

function Physics.gravity(layout: any, pos: Vector3): number
	local regions = layout.gravityRegions
	if regions then
		local x, y, z = pos.X / S, pos.Y / S, pos.Z / S
		local row = layout.gravityGrid[math.floor(y / 2) * 1000 + math.floor(z / 2)]
		for _, span in ipairs(row or {}) do
			if x >= span[1] and x <= span[2] then return layout.gravity * S end
		end
		return regions.outside * S
	end
	return layout.gravity * S
end

function Physics.prismUp(pos: Vector3, previous: Vector3?): Vector3
	local delta = pos - Vector3.new(0, 24 * S, 0)
	local x, y, z = math.abs(delta.X), math.abs(delta.Y), math.abs(delta.Z)
	local axes = { Vector3.xAxis, Vector3.yAxis, Vector3.zAxis }
	if previous and delta:Dot(previous) <= 0
		and -delta:Dot(previous) + 1.8 >= math.max(x, y, z) then return previous end
	local axis = if x > y and x > z then axes[1] elseif z > y then axes[3] else axes[2]
	return axis * -math.sign(if delta:Dot(axis) == 0 then -1 else delta:Dot(axis))
end

local inner, outer = 7 * S, 36 * S
local ratio = outer / inner
local function norm(pos: Vector3): number
	return math.max(math.abs(pos.X), math.abs(pos.Y), math.abs(pos.Z))
end

function Physics.bloomCross(pos: Vector3): number
	local mag = norm(pos)
	if mag < inner - 0.015 then return ratio end
	if mag > outer + 0.07 then return 1 / ratio end
	return 1
end

function Physics.bloomScale(pos: Vector3): number
	local t = math.clamp((norm(pos) - inner) / (8 * S), 0, 1)
	return 1 / ratio + (1 - 1 / ratio) * t * t * (3 - 2 * t)
end

function Physics.bloomBoundary(origin: Vector3, direction: Vector3, distance: number): (number?, number?)
	local enter, exit = -math.huge, math.huge
	local outerExit = math.huge
	for _, axis in ipairs({ "X", "Y", "Z" }) do
		local o = (origin :: any)[axis]
		local d = (direction :: any)[axis]
		if math.abs(d) < 0.000001 then
			if math.abs(o) >= inner then enter = math.huge end
		else
			local a, b = (-inner - o) / d, (inner - o) / d
			enter = math.max(enter, math.min(a,b))
			exit = math.min(exit, math.max(a,b))
			outerExit = math.min(outerExit, ((if d > 0 then outer else -outer) - o) / d)
		end
	end
	if enter >= -0.01 and enter <= exit and enter <= distance then return math.max(enter, 0), ratio end
	if outerExit >= -0.01 and outerExit <= distance then return math.max(outerExit, 0), 1 / ratio end
	return nil, nil
end

function Physics.padContains(pad: any, foot: Vector3): boolean
	local delta = foot - pad.pos
	if delta.X ^ 2 + delta.Z ^ 2 > pad.radius ^ 2 then return false end
	if pad.minY and pad.maxY then return foot.Y + 5.4 >= pad.minY and foot.Y <= pad.maxY end
	return math.abs(delta.Y) < 3.25
end

return Physics
