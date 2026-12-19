# world.gd — procedural kingdom: terrain mesh, sky/fog, water, props,
# structures and enemy waves. Everything is generated from the data tables,
# so all 8 kingdoms come out of one script.
class_name World
extends Node3D

const WORLD_R := 240.0          # playable radius (metres)
const GRID := 110                # quads per axis


var kingdom: String = "fire"
var noise := FastNoiseLite.new()
var amp: float = 24.0
var water_level: float = -4.0
var palette: Dictionary = {}
var rng := RandomNumberGenerator.new()

var player: Hero = null
var rig: CameraRig = null
var enemies: Array = []
var structures: Array = []
var portals: Array = []
var pickups: Array = []
var hazards: Array = []
var npcs: Array = []
var near_npc = null                 # NPC the player stands next to (null = none)
var quest_log: QuestLog = null

var mode: String = "story"
var wave: int = 0
var wave_t: float = 0.0
var alive_count: int = 0
var spawn_t: float = 0.0
var run_t: float = 0.0
var _built: bool = false

signal wave_changed(wave: int)
signal enemies_changed(count: int)
signal talk_target_changed(npc)     # NPC or null — HUD shows/hides TALK


func _ready() -> void:
	pass


# ==============================================================
#  build
# ==============================================================
func build(kingdom_id: String, run_mode: String = "story") -> void:
	kingdom = kingdom_id
	mode = run_mode
	var kd: Dictionary = GameData.kingdom(kingdom_id)
	palette = kd.get("palette", {})
	var terrain_def: Dictionary = kd.get("terrain", {})
	amp = float(terrain_def.get("amplitude", 24))
	water_level = float(terrain_def.get("waterLevel", -4))
	rng.seed = hash(kingdom_id)

	noise.seed = int(abs(hash(kingdom_id + "_terrain")) % 100000)
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.006
	noise.fractal_octaves = 4
	noise.fractal_gain = 0.5

	_clear()
	_build_environment(kd)
	_build_terrain()
	_build_water()
	_build_props(kd)
	_build_structures(kd)
	_build_npcs(kd)
	_spawn_player()
	_spawn_initial_enemies(kd)

	# quest runtime (kill / boss / collect / reach / talk steps)
	quest_log = QuestLog.new()
	quest_log.name = "QuestLog"
	quest_log.world = self
	add_child(quest_log)
	quest_log.setup(kingdom)

	_built = true


func _clear() -> void:
	for c in get_children():
		if c == player or c == rig or (player != null and c == player.get("abilities")):
			continue          # keep the hero + camera between rebuilds
		c.queue_free()
	enemies.clear()
	structures.clear()
	portals.clear()
	pickups.clear()
	hazards.clear()
	npcs.clear()
	near_npc = null
	quest_log = null


# ---------------------------------------------------------- environment
func _build_environment(kd: Dictionary) -> void:
	var day: Dictionary = kd.get("dayCycle", {})
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color.html(String(palette.get("skyTop", "#0b1020")))
	sky_mat.sky_horizon_color = Color.html(String(palette.get("skyHorizon", "#6a7ba8")))
	sky_mat.ground_horizon_color = Color.html(String(palette.get("fog", "#20283c")))
	sky_mat.ground_bottom_color = Color.html(String(palette.get("ground", "#141828")))
	sky_mat.sun_angle_max = 20.0
	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.html(String(day.get("ambient", "#2a3350")))
	env.ambient_light_energy = float(day.get("ambientIntensity", 0.6))
	env.fog_enabled = true
	env.fog_light_color = Color.html(String(palette.get("fog", "#20283c")))
	env.fog_density = 0.0035
	env.fog_sky_affect = 0.2
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.1
	env.glow_enabled = true
	env.glow_intensity = 0.55
	env.glow_bloom = 0.1
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color.html(String(day.get("sunColor", "#fff2df")))
	sun.light_energy = float(day.get("sunIntensity", 1.3))
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	sun.rotation_degrees = Vector3(-46, 38, 0)
	add_child(sun)


# ---------------------------------------------------------------- terrain
func height_at(x: float, z: float) -> float:
	var n := noise.get_noise_2d(x, z) * 0.5 + 0.5      # 0..1
	var d := sqrt(x * x + z * z) / WORLD_R
	var falloff := smoothstep(1.0, 0.55, d)            # 1 inside, 0 at rim
	var h := n * amp * falloff
	# rim sinks below sea level so the world reads as an island
	h -= (1.0 - falloff) * (abs(water_level) + 10.0)
	# flatten a plateau around the spawn so the hero never starts on a cliff
	var ds := sqrt(x * x + z * z)
	if ds < 26.0:
		var k := smoothstep(26.0, 8.0, ds)
		h = lerpf(h, 1.5, k * 0.85)
	return h


func ground_height(x: float, z: float) -> float:
	return height_at(x, z)


func _build_terrain() -> void:
	var step := (WORLD_R * 2.0) / float(GRID)
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var uvs := PackedVector2Array()
	var indices := PackedInt32Array()

	var ground := Color.html(String(palette.get("ground", "#2b3a24")))
	var rock := Color.html(String(palette.get("rock", "#4a4a52")))
	var sand := Color.html(String(palette.get("accent", "#c9b487")))
	var snow := Color(0.92, 0.94, 0.98)

	for iz in range(GRID + 1):
		for ix in range(GRID + 1):
			var x := -WORLD_R + ix * step
			var z := -WORLD_R + iz * step
			var h := height_at(x, z)
			verts.append(Vector3(x, h, z))
			# normal from finite differences (matches height_at exactly)
			var e := 1.5
			var hx := height_at(x + e, z) - height_at(x - e, z)
			var hz := height_at(x, z + e) - height_at(x, z - e)
			var nrm := Vector3(-hx, 2.0 * e, -hz).normalized()
			norms.append(nrm)
			var slope := 1.0 - nrm.y
			var c := ground
			if h < water_level + 1.2:
				c = sand
			elif slope > 0.34:
				c = rock.lerp(ground, clampf(1.0 - (slope - 0.34) * 2.4, 0.0, 1.0))
			if h > amp * 0.78:
				c = c.lerp(snow, clampf((h - amp * 0.78) / (amp * 0.3), 0.0, 0.85))
			# subtle value noise so flat ground is not one flat colour
			var v := 0.92 + 0.16 * (noise.get_noise_2d(x * 3.1, z * 3.1) * 0.5 + 0.5)
			cols.append(Color(c.r * v, c.g * v, c.b * v, 1.0))
			uvs.append(Vector2(x, z) * 0.05)

	for iz in range(GRID):
		for ix in range(GRID):
			var i0 := iz * (GRID + 1) + ix
			var i1 := i0 + 1
			var i2 := i0 + (GRID + 1)
			var i3 := i2 + 1
			indices.append_array([i0, i2, i1, i1, i2, i3])

	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = norms
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_INDEX] = indices

	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var mi := MeshInstance3D.new()
	mi.name = "Terrain"
	mi.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.95
	mat.metallic = 0.0
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	add_child(mi)

	# Invisible collision from the exact same triangles. HeightMapShape3D is
	# locked to 1 m cells in Godot 4.8 (no cell_size), so a 480 m world would
	# only be solid inside +/-55 m — a trimesh covers the whole kingdom.
	var body := StaticBody3D.new()
	body.name = "TerrainBody"
	body.collision_layer = 1
	body.collision_mask = 0
	var shape := CollisionShape3D.new()
	var tri: ConcavePolygonShape3D = mesh.create_trimesh_shape()
	# the generated winding faces away from the camera; collide from both sides
	# so the hero never falls through the ground
	tri.backface_collision = true
	shape.shape = tri
	body.add_child(shape)
	add_child(body)


func _build_water() -> void:
	if not GameData.kingdom(kingdom).get("hasWater", true):
		return
	var plane := MeshInstance3D.new()
	var quad := PlaneMesh.new()
	quad.size = Vector2(WORLD_R * 2.4, WORLD_R * 2.4)
	plane.mesh = quad
	var m := StandardMaterial3D.new()
	var wc := Color.html(String(palette.get("water", "#2f6fa8")))
	m.albedo_color = Color(wc.r, wc.g, wc.b, 0.72)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.metallic = 0.55
	m.roughness = 0.15
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	plane.material_override = m
	plane.position = Vector3(0, water_level, 0)
	plane.name = "Water"
	plane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(plane)


# ----------------------------------------------------------------- props
func _build_props(kd: Dictionary) -> void:
	var accent := Color.html(String(palette.get("accent", "#f5d67b")))
	var rock := Color.html(String(palette.get("rock", "#4a4a52")))
	for i in range(64):
		var a := rng.randf_range(0.0, TAU)
		var r := rng.randf_range(30.0, WORLD_R * 0.92)
		var x := cos(a) * r
		var z := sin(a) * r
		var h := height_at(x, z)
		if h < water_level + 1.0:
			continue
		var kind := rng.randi() % 3
		var node: Node3D
		match kind:
			0:   # spire / dead tree
				node = _spire(rock, rng.randf_range(3.0, 9.0))
			1:   # boulder
				node = _boulder(rock, rng.randf_range(0.7, 2.2))
			_:   # glowing crystal
				node = _crystal(accent, rng.randf_range(0.8, 2.0))
		node.position = Vector3(x, h, z)
		node.rotation.y = rng.randf_range(0.0, TAU)
		add_child(node)


func _spire(col: Color, height: float) -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	var cone := CylinderMesh.new()
	cone.top_radius = 0.05
	cone.bottom_radius = 0.55
	cone.height = height
	mi.mesh = cone
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = 0.9
	mi.material_override = m
	mi.position.y = height * 0.5
	n.add_child(mi)
	return n


func _boulder(col: Color, size: float) -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = size
	s.height = size * 1.5
	mi.mesh = s
	var m := StandardMaterial3D.new()
	m.albedo_color = col.darkened(rng.randf_range(0.0, 0.25))
	m.roughness = 1.0
	mi.material_override = m
	mi.position.y = size * 0.45
	mi.scale = Vector3(1.0, rng.randf_range(0.55, 0.9), 1.0)
	n.add_child(mi)
	return n


func _crystal(col: Color, size: float) -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = size * 0.5
	s.height = size * 2.4
	mi.mesh = s
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.6
	m.roughness = 0.2
	mi.material_override = m
	mi.position.y = size * 1.1
	n.add_child(mi)
	return n


func _build_structures(kd: Dictionary) -> void:
	var stone := Color.html(String(palette.get("rock", "#4a4a52"))).lightened(0.12)
	var trim := Color.html(String(palette.get("accent", "#f5d67b")))
	var ids: Array = kd.get("structures", [])
	var n: int = ids.size() if not ids.is_empty() else 5
	for i in range(n):
		var a := TAU * float(i) / float(n) + rng.randf_range(-0.3, 0.3)
		var r := rng.randf_range(55.0, 130.0)
		var x := cos(a) * r
		var z := sin(a) * r
		var h := height_at(x, z)
		var tries := 0
		while h < water_level + 1.5 and tries < 10:
			tries += 1
			r += 9.0
			x = cos(a) * r
			z = sin(a) * r
			h = height_at(x, z)
		var s := _building(stone, trim, rng.randf_range(6.0, 12.0))
		s.position = Vector3(x, h, z)
		s.rotation.y = rng.randf_range(0, TAU)
		s.name = String(ids[i]) if i < ids.size() else "structure%d" % i
		add_child(s)
		structures.append(s)

	# one travel portal near spawn
	var pa := rng.randf_range(0, TAU)
	var px := cos(pa) * 34.0
	var pz := sin(pa) * 34.0
	var portal := _portal(trim)
	portal.position = Vector3(px, height_at(px, pz), pz)
	add_child(portal)
	portals.append(portal)


## one quest NPC per `talk` step of this kingdom, beside a structure
func _build_npcs(kd: Dictionary) -> void:
	var idx := 0
	for id in GameData.npcs:
		var nd: Dictionary = GameData.npcs[id]
		if String(nd.get("kingdom", "")) != kingdom:
			continue
		var base := Vector3.ZERO
		if not structures.is_empty():
			var si := int(nd.get("structure", 1))
			base = structures[si % structures.size()].position
		var ang := float(idx) * 2.4 + 0.8
		var rr := 7.0 + float(idx % 3) * 2.5
		var x := base.x + cos(ang) * rr
		var z := base.z + sin(ang) * rr
		var y := height_at(x, z)
		var npc := NPC.new()
		npc.setup(nd, self)
		npc.position = Vector3(x, y, z)
		add_child(npc)
		npcs.append(npc)
		idx += 1


func _building(stone: Color, trim: Color, height: float) -> Node3D:
	var n := Node3D.new()
	var base := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(7.0, height, 7.0)
	base.mesh = box
	var m := StandardMaterial3D.new()
	m.albedo_color = stone
	m.roughness = 0.9
	base.material_override = m
	base.position.y = height * 0.5
	n.add_child(base)

	var roof := MeshInstance3D.new()
	var cone := CylinderMesh.new()
	cone.top_radius = 0.1
	cone.bottom_radius = 5.4
	cone.height = 3.4
	roof.mesh = cone
	var rm := StandardMaterial3D.new()
	rm.albedo_color = trim
	rm.roughness = 0.6
	rm.metallic = 0.3
	roof.material_override = rm
	roof.position.y = height + 1.7
	n.add_child(roof)

	# door slab for scale
	var door := MeshInstance3D.new()
	var d := BoxMesh.new()
	d.size = Vector3(1.6, 2.6, 0.3)
	door.mesh = d
	var dm := StandardMaterial3D.new()
	dm.albedo_color = Color(0.1, 0.08, 0.06)
	door.material_override = dm
	door.position = Vector3(0, 1.3, 3.6)
	n.add_child(door)
	return n


func _portal(glow: Color) -> Node3D:
	var n := Node3D.new()
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 1.6
	torus.outer_radius = 2.1
	ring.mesh = torus
	var m := StandardMaterial3D.new()
	m.albedo_color = glow
	m.emission_enabled = true
	m.emission = glow
	m.emission_energy_multiplier = 2.0
	ring.material_override = m
	ring.position.y = 2.4
	ring.rotation_degrees = Vector3(90, 0, 0)
	n.add_child(ring)
	var light := OmniLight3D.new()
	light.light_color = glow
	light.light_energy = 2.4
	light.omni_range = 10.0
	light.position.y = 2.4
	n.add_child(light)
	return n


# --------------------------------------------------------------- entities
func _spawn_player() -> void:
	if player == null or not is_instance_valid(player):
		player = Hero.new()
		player.name = "Player"
		add_child(player)
		player.abilities = Abilities.new()
		player.abilities.name = "Abilities"
		add_child(player.abilities)
		player.died.connect(_on_player_died)
	if rig == null or not is_instance_valid(rig):
		rig = CameraRig.new()
		rig.name = "CameraRig"
		add_child(rig)
	var a := rng.randf_range(0, TAU)
	var p := Vector3(cos(a) * 12.0, 0, sin(a) * 12.0)
	p.y = height_at(p.x, p.z) + 0.2
	player.teleport(p)
	rig.set_target(player)


func notify_kill(enemy_id: String, is_boss: bool = false, tier: String = "common") -> void:
	if quest_log and is_instance_valid(quest_log):
		quest_log.notify_kill(enemy_id, is_boss, tier)


func notify_item(item_id: String, qty: int = 1) -> void:
	if quest_log and is_instance_valid(quest_log):
		quest_log.notify_item(item_id, qty)


func _on_player_died() -> void:
	Game.add_stat("deaths")


func _spawn_initial_enemies(kd: Dictionary) -> void:
	var list: Array = kd.get("enemies", [])
	if list.is_empty():
		return
	match mode:
		"training":
			for i in range(5):
				var id: String = list[0]
				var pos := _ring_pos(18.0 + float(i) * 4.0, float(i))
				spawn_enemy(id, pos, true)
		"arena", "dungeon", "challenge":
			_start_waves()
		"bossRush":
			spawn_boss(_boss_id(), _ring_pos(40.0, 0.0))
		"survival":
			_start_waves()
			wave_t = 0.0
		_:
			# story / exploration: spread the kingdom roster over the map
			for i in range(16):
				var id: String = list[i % list.size()]
				spawn_enemy(id, _ring_pos(rng.randf_range(45.0, 200.0), rng.randf_range(0, TAU)))
			if kd.has("boss"):
				spawn_boss(String(kd.get("boss")), _ring_pos(150.0, rng.randf_range(0, TAU)))
	enemies_changed.emit(enemies.size())


func _boss_id() -> String:
	var order: Array = GameData.boss_order
	if order.is_empty():
		return ""
	return String(order[0])


func _ring_pos(radius: float, angle: float) -> Vector3:
	var x := cos(angle) * radius
	var z := sin(angle) * radius
	return Vector3(x, height_at(x, z) + 0.2, z)


func spawn_enemy(id: String, pos: Vector3, passive: bool = false) -> Node:
	var def: Dictionary = GameData.enemy(id)
	if def.is_empty():
		return null
	var e := Enemy.new()
	e.def_id = id
	e.enemy_def = def
	e.world = self
	e.passive = passive
	add_child(e)
	e.global_position = pos
	enemies.append(e)
	return e


func spawn_boss(id: String, pos: Vector3) -> Node:
	var def: Dictionary = GameData.boss(id)
	if def.is_empty():
		return null
	var b := BossEnemy.new()
	b.def_id = id
	b.enemy_def = def
	b.world = self
	add_child(b)
	b.global_position = pos
	enemies.append(b)
	enemies_changed.emit(enemies.size())
	return b


# ------------------------------------------------------------- wave logic
func _start_waves() -> void:
	wave = 0
	_next_wave()


func _next_wave() -> void:
	wave += 1
	wave_changed.emit(wave)
	var kd: Dictionary = GameData.kingdom(kingdom)
	var list: Array = kd.get("enemies", [])
	if list.is_empty():
		return
	var count := 4 + int(wave * 1.4)
	if mode == "challenge":
		count = 3 + wave
	for i in range(count):
		var id: String = list[rng.randi() % list.size()]
		var pos := _ring_pos(rng.randf_range(26.0, 60.0), rng.randf_range(0, TAU))
		spawn_enemy(id, pos)
	if wave % 4 == 0 and mode != "challenge":
		spawn_boss(_boss_id(), _ring_pos(45.0, rng.randf_range(0, TAU)))
	enemies_changed.emit(enemies.size())


func _process(delta: float) -> void:
	if not _built:
		return
	run_t += delta

	# cull disposed enemies
	var changed := false
	for i in range(enemies.size() - 1, -1, -1):
		var e = enemies[i]
		if not is_instance_valid(e) or e.disposed:
			enemies.remove_at(i)
			changed = true
	if changed:
		enemies_changed.emit(enemies.size())

	for e in enemies:
		if is_instance_valid(e):
			e.think(delta)

	# quest runtime (reach checks every 0.5 s)
	if quest_log and is_instance_valid(quest_log):
		quest_log.tick(delta)

	# NPC proximity → HUD TALK button
	var new_near = null
	if not npcs.is_empty() and player and is_instance_valid(player):
		var best := 5.0
		for n in npcs:
			if not is_instance_valid(n):
				continue
			var d: float = n.global_position.distance_to(player.global_position)
			if d < best:
				best = d
				new_near = n
	if new_near != near_npc:
		near_npc = new_near
		talk_target_changed.emit(near_npc)

	alive_count = 0
	for e in enemies:
		if is_instance_valid(e) and e.alive:
			alive_count += 1

	# wave modes: refill when the floor is clear
	if mode in ["arena", "dungeon", "challenge", "survival"]:
		if alive_count == 0:
			wave_t += delta
			if wave_t > 1.6:
				wave_t = 0.0
				_next_wave()
		else:
			wave_t = 0.0
		Game.record(mode, wave)

	# passive training dummies respawn
	if mode == "training":
		spawn_t += delta
		if spawn_t > 2.0:
			spawn_t = 0.0
			if alive_count < 5:
				var kd: Dictionary = GameData.kingdom(kingdom)
				var list: Array = kd.get("enemies", [])
				if not list.is_empty():
					spawn_enemy(String(list[0]), _ring_pos(rng.randf_range(14.0, 26.0), rng.randf_range(0, TAU)), true)
					enemies_changed.emit(enemies.size())
