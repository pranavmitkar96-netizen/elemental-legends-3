# enemy.gd — procedural creature + AI state machine. Eight archetypes
# (rusher / caster / brute / flyer / ranged / sniper / shielded / swarm)
# share this script and differ by data + behaviour branch.
class_name Enemy
extends Node3D

var def_id: String = ""
var enemy_def: Dictionary = {}
var world: World = null
var passive: bool = false
var boss: bool = false
var tier: String = "common"
var element: String = "physical"

var alive: bool = true
var disposed: bool = false
var hp: float = 60.0
var max_hp: float = 60.0
var atk: float = 9.0
var speed: float = 4.0
var attack_range: float = 2.0
var aggro_range: float = 16.0
var xp: int = 20
var gold: int = 6
var ai: String = "rusher"
var scale_mul: float = 1.0

var state: String = "idle"
var state_t: float = 0.0
var cooldowns: Dictionary = {}
var target: Hero = null
var home := Vector3.ZERO
var vel := Vector3.ZERO
var stagger_t: float = 0.0
var hit_flash: float = 0.0
var aggro_said: bool = false
var _t: float = 0.0
var _rng := RandomNumberGenerator.new()

var body: Node3D = null
var leg_l: Node3D = null
var leg_r: Node3D = null
var arm_l: Node3D = null
var arm_r: Node3D = null
var hp_bar: Node3D = null
var hp_fill: MeshInstance3D = null
var glow_light: OmniLight3D = null


func _ready() -> void:
	_rng.randomize()
	var stats: Dictionary = enemy_def.get("stats", {})
	max_hp = float(stats.get("hp", 60))
	hp = max_hp
	atk = float(stats.get("dmg", 9))
	speed = float(stats.get("speed", 4))
	attack_range = float(stats.get("attackRange", 2))
	aggro_range = float(stats.get("aggroRange", 16))
	xp = int(stats.get("xp", 20))
	gold = int(stats.get("gold", 6))
	ai = String(enemy_def.get("ai", "rusher"))
	tier = String(enemy_def.get("tier", "common"))
	element = String(enemy_def.get("element", "physical"))
	var model: Dictionary = enemy_def.get("model", {})
	scale_mul = float(model.get("scale", 1.0))
	home = global_position
	_build()
	_build_hp_bar()


# --------------------------------------------------------------- visuals
func _build() -> void:
	var model: Dictionary = enemy_def.get("model", {})
	var c1 := Color.html(String(model.get("color1", "#aa4444")))
	var c2 := Color.html(String(model.get("color2", "#331111")))
	var glow := Color.html(String(model.get("glow", "#ffaa55")))
	var s := scale_mul

	body = Node3D.new()
	body.scale = Vector3(s, s, s)
	add_child(body)

	var torso := _mesh(CapsuleMesh.new(), c1)
	(torso.mesh as CapsuleMesh).radius = 0.36
	(torso.mesh as CapsuleMesh).height = 0.95
	torso.position.y = 1.0
	body.add_child(torso)

	var head := _mesh(SphereMesh.new(), c2)
	(head.mesh as SphereMesh).radius = 0.3
	(head.mesh as SphereMesh).height = 0.55
	head.position.y = 1.68
	body.add_child(head)

	if model.get("horns", false):
		for side in [-1.0, 1.0]:
			var horn := _mesh(CylinderMesh.new(), Color(0.9, 0.86, 0.78))
			(horn.mesh as CylinderMesh).top_radius = 0.0
			(horn.mesh as CylinderMesh).bottom_radius = 0.08
			(horn.mesh as CylinderMesh).height = 0.5
			horn.position = Vector3(0.16 * side, 1.95, 0)
			horn.rotation_degrees = Vector3(0, 0, -28.0 * side)
			body.add_child(horn)

	if model.get("wings", false):
		for side in [-1.0, 1.0]:
			var wing := _mesh(BoxMesh.new(), c2)
			(wing.mesh as BoxMesh).size = Vector3(1.5, 0.06, 0.9)
			wing.position = Vector3(0.75 * side, 1.35, -0.3)
			wing.rotation_degrees = Vector3(0, 0, 18.0 * side)
			wing.name = "wing" + ("L" if side < 0 else "R")
			body.add_child(wing)

	if model.get("tail", false):
		var tail := _mesh(CapsuleMesh.new(), c2)
		(tail.mesh as CapsuleMesh).radius = 0.12
		(tail.mesh as CapsuleMesh).height = 1.1
		tail.position = Vector3(0, 0.7, -0.7)
		tail.rotation_degrees = Vector3(75, 0, 0)
		body.add_child(tail)

	for side in [-1.0, 1.0]:
		var leg := _mesh(CapsuleMesh.new(), c2)
		(leg.mesh as CapsuleMesh).radius = 0.13
		(leg.mesh as CapsuleMesh).height = 0.7
		leg.position = Vector3(0.18 * side, 0.36, 0)
		leg.name = "leg" + ("L" if side < 0 else "R")
		body.add_child(leg)
		var arm := _mesh(CapsuleMesh.new(), c1)
		(arm.mesh as CapsuleMesh).radius = 0.11
		(arm.mesh as CapsuleMesh).height = 0.66
		arm.position = Vector3(0.42 * side, 1.05, 0)
		arm.name = "arm" + ("L" if side < 0 else "R")
		body.add_child(arm)
		if side < 0:
			leg_l = leg
			arm_l = arm
		else:
			leg_r = leg
			arm_r = arm

	# glow core so elites read at a distance
	glow_light = OmniLight3D.new()
	glow_light.light_color = glow
	glow_light.light_energy = 1.2 if tier != "common" else 0.5
	glow_light.omni_range = 6.0 * s
	glow_light.position.y = 1.1 * s
	add_child(glow_light)

	# blob shadow
	var shadow := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(1.4 * s, 1.4 * s)
	shadow.mesh = quad
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0, 0, 0, 0.32)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	shadow.material_override = m
	shadow.rotation_degrees = Vector3(-90, 0, 0)
	shadow.position.y = 0.04
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(shadow)


func _mesh(mesh: Mesh, col: Color) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = 0.8
	mi.material_override = m
	return mi


func _build_hp_bar() -> void:
	hp_bar = Node3D.new()
	hp_bar.position.y = 2.15 * scale_mul
	add_child(hp_bar)

	var bg := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(1.5, 0.16)
	bg.mesh = q
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color(0.05, 0.05, 0.08, 0.85)
	bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bm.cull_mode = BaseMaterial3D.CULL_DISABLED
	bg.material_override = bm
	bg.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	hp_bar.add_child(bg)

	hp_fill = MeshInstance3D.new()
	var q2 := QuadMesh.new()
	q2.size = Vector2(1.44, 0.11)
	hp_fill.mesh = q2
	var fm := StandardMaterial3D.new()
	fm.albedo_color = _bar_color()
	fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fm.cull_mode = BaseMaterial3D.CULL_DISABLED
	hp_fill.material_override = fm
	hp_fill.position.z = 0.01
	hp_fill.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	hp_bar.add_child(hp_fill)


func _bar_color() -> Color:
	if tier == "boss":
		return Color(1.0, 0.24, 0.35)
	if tier == "elite" or tier == "miniboss":
		return Color(1.0, 0.72, 0.3)
	return Color(0.45, 0.9, 0.5)


# ------------------------------------------------------------------- AI
func think(delta: float) -> void:
	if not alive:
		_update_dead(delta)
		return
	_t += delta
	state_t += delta
	hit_flash = maxf(0.0, hit_flash - delta)
	for k in cooldowns.keys():
		if cooldowns[k] > 0:
			cooldowns[k] = maxf(0.0, cooldowns[k] - delta)
	if stagger_t > 0.0:
		stagger_t -= delta
		_animate(delta, 0.0)
		_face_camera_bar()
		return

	var p: Hero = null
	if world != null:
		p = world.player
	if p == null or not p.alive:
		target = null
	else:
		target = p

	var dist := INF
	var to_target := Vector3.ZERO
	if target:
		to_target = target.global_position - global_position
		to_target.y = 0.0
		dist = to_target.length()

	if passive:
		state = "idle"
	elif target == null or dist > aggro_range * 1.9:
		state = "return"

	if not passive and target and dist <= aggro_range:
		if not aggro_said:
			aggro_said = true
			Synth.play("chain", -6.0)
		if state not in ["windup", "cast", "stagger"]:
			state = "chase"

	_act(delta, dist, to_target)
	_face_camera_bar()


func dist_to_home() -> float:
	return Vector2(global_position.x - home.x, global_position.z - home.z).length()


func _act(delta: float, dist: float, to_target: Vector3) -> void:
	match state:
		"idle":
			_animate(delta, 0.0)
			# small idle sway
			body.rotation.y = sin(_t * 1.4) * 0.12
		"return":
			var back := home - global_position
			back.y = 0.0
			if back.length() < 2.0 or (target != null and dist_to_home() < aggro_range):
				state = "idle"
				hp = max_hp
			else:
				_move(back.normalized(), speed * 0.9, delta)
				_animate(delta, 1.0)
		"chase":
			if target == null:
				state = "idle"
				return
			var desired := attack_range * 0.85
			var keep := ai in ["caster", "sniper", "ranged"]
			if keep:
				desired = clampf(attack_range * 0.8, 8.0, 18.0)
			if dist > desired + 0.3:
				var dir := to_target.normalized()
				if keep and dist < desired - 2.0:
					dir = -dir
				_move(dir, speed, delta)
				_animate(delta, 1.0)
			else:
				_animate(delta, 0.0)
				if float(cooldowns.get("atk", 0.0)) <= 0.0:
					_begin_attack(dist)
		"windup":
			_animate(delta, 0.0)
			if state_t >= float(cooldowns.get("windupEnd", 0.5)):
				state = "chase"
				_strike(dist)
		"cast":
			_animate(delta, 0.0)
			if state_t >= float(cooldowns.get("windupEnd", 0.8)):
				state = "chase"
				_strike(dist)
		"stagger":
			state = "chase"


func _begin_attack(dist: float) -> void:
	state_t = 0.0
	if ai in ["caster", "sniper", "ranged", "flyer"]:
		state = "cast"
		cooldowns["windupEnd"] = 0.7
		cooldowns["atk"] = _atk_cd()
		Synth.play("cast", -8.0)
	else:
		state = "windup"
		cooldowns["windupEnd"] = 0.35
		cooldowns["atk"] = _atk_cd()
		if arm_r:
			arm_r.rotation.x = -2.2


func _atk_cd() -> float:
	var base := 1.7
	if tier == "elite":
		base = 1.35
	if tier == "miniboss":
		base = 1.1
	if tier == "boss":
		base = 0.9
	return base * _rng.randf_range(0.85, 1.2)


func _strike(dist: float) -> void:
	if not alive or target == null or not target.alive:
		return
	if ai in ["caster", "sniper", "ranged", "flyer"]:
		_fire_projectile()
		return
	var reach := attack_range * 1.3
	if dist <= reach:
		target.hurt(atk, element, self)
		if world and world.rig:
			world.rig.shake(0.25, 5.0)


func _fire_projectile() -> void:
	if target == null:
		return
	var pr := Projectile.new()
	pr.element = element
	pr.damage = atk
	pr.source = self
	pr.speed = 26.0 if ai == "sniper" else 18.0
	pr.radius = 0.5
	world.add_child(pr)
	pr.global_position = global_position + Vector3(0, 1.3 * scale_mul, 0)
	pr.launch(target)
	Synth.play("cast2", -8.0)


func _move(dir: Vector3, spd: float, delta: float) -> void:
	vel = vel.lerp(dir * spd, minf(1.0, 8.0 * delta))
	global_position += vel * delta
	# stay on the terrain, keep inside the world
	var p := global_position
	var r := sqrt(p.x * p.x + p.z * p.z)
	if r > World.WORLD_R - 6.0:
		p.x *= (World.WORLD_R - 6.0) / r
		p.z *= (World.WORLD_R - 6.0) / r
	var gy := world.height_at(p.x, p.z) if world else 0.0
	var hover := 0.0
	if ai == "flyer":
		hover = 2.4 + sin(_t * 2.0) * 0.4
	p.y = lerpf(p.y, gy + hover, minf(1.0, 10.0 * delta))
	global_position = p
	if dir.length_squared() > 0.01:
		var want := atan2(dir.x, dir.z)
		rotation.y = lerp_angle(rotation.y, want, minf(1.0, 9.0 * delta))


func _animate(delta: float, speed01: float) -> void:
	if body == null:
		return
	var run := _t * 10.0
	body.position.y = sin(run) * 0.05 * speed01
	if leg_l:
		leg_l.rotation.x = sin(run) * 0.75 * speed01
	if leg_r:
		leg_r.rotation.x = -sin(run) * 0.75 * speed01
	if arm_l:
		arm_l.rotation.x = -sin(run) * 0.55 * speed01
	if arm_r and state == "chase":
		arm_r.rotation.x = lerpf(arm_r.rotation.x, sin(run) * 0.55 * speed01, minf(1.0, 8.0 * delta))
	# hit flash
	if hit_flash > 0.0 and body:
		body.scale = Vector3(scale_mul * (1.0 + hit_flash * 0.08), scale_mul, scale_mul * (1.0 + hit_flash * 0.08))


func _face_camera_bar() -> void:
	if hp_bar == null or world == null or world.rig == null:
		return
	var cam: Camera3D = world.rig.cam
	if cam == null:
		return
	var d := cam.global_position - hp_bar.global_position
	hp_bar.rotation.y = atan2(d.x, d.z)
	var frac := clampf(hp / max_hp, 0.0, 1.0)
	if hp_fill:
		hp_fill.scale.x = maxf(0.001, frac)
		hp_fill.position.x = -(1.44 * (1.0 - frac)) * 0.5
	hp_bar.visible = hp < max_hp or tier in ["elite", "miniboss", "boss"]


func _update_dead(delta: float) -> void:
	if disposed:
		return
	# sink and fade out, then hand back to the world for culling
	var s := maxf(0.0, scale_mul - delta * 1.6)
	body.scale = Vector3(s, s, s) if body else Vector3.ONE
	global_position.y -= delta * 0.6
	if s <= 0.02:
		disposed = true


# -------------------------------------------------------------- damage
func hurt(amount: float, element_id: String = "physical", source: Node = null) -> void:
	if not alive:
		return
	var dmg := amount
	# elemental weakness / resist (bosses carry both)
	var weak := String(enemy_def.get("weakness", ""))
	var resist := String(enemy_def.get("resist", ""))
	if weak != "" and element_id == weak:
		dmg *= 1.4
	if resist != "" and element_id == resist:
		dmg *= 0.6
	hp -= dmg
	hit_flash = 0.18
	_flash_material()
	if source is Hero:
		(source as Hero).add_ult_charge(2.0)
		Game.add_stat("damage", int(dmg))
	if hp <= 0.0:
		_die()
	else:
		if _rng.randf() < 0.35 and tier != "boss":
			stagger_t = 0.25
			state = "stagger"
		Synth.play("hit", -8.0)


func _flash_material() -> void:
	if body == null:
		return
	for c in body.get_children():
		if c is MeshInstance3D:
			var m := (c as MeshInstance3D).material_override as StandardMaterial3D
			if m:
				m.emission_enabled = true
				m.emission = Color(1, 1, 1)
				m.emission_energy_multiplier = 1.4
				var tw := create_tween()
				tw.tween_property(m, "emission_energy_multiplier", 0.0, 0.18)
				tw.tween_callback(func() -> void: m.emission_enabled = false)


func stagger(seconds: float = 1.0) -> void:
	if not alive or tier == "boss":
		return
	stagger_t = seconds
	state = "stagger"
	Synth.play("stagger", -6.0)


func _die() -> void:
	if not alive:
		return
	alive = false
	state = "dead"
	Game.add_stat("kills")
	Game.add_xp(xp)
	Game.add_gold(gold)
	if world != null:
		world.notify_kill(def_id, boss, tier)
	if world != null and world.player != null:
		world.player.add_ult_charge(6.0 if not boss else 20.0)
	Synth.play("death", -6.0)
	if boss:
		Game.add_stat("bosses")
		if world and world.rig:
			world.rig.shake(1.0, 2.0)
		Synth.play("victory")
	# loot burst
	for i in range(3):
		var gold_node := MeshInstance3D.new()
		var sph := SphereMesh.new()
		sph.radius = 0.16
		sph.height = 0.32
		gold_node.mesh = sph
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(1.0, 0.84, 0.35)
		m.emission_enabled = true
		m.emission = Color(1.0, 0.8, 0.3)
		m.emission_energy_multiplier = 1.2
		gold_node.material_override = m
		world.add_child(gold_node)
		gold_node.global_position = global_position + Vector3(
			_rng.randf_range(-1, 1), 0.6, _rng.randf_range(-1, 1))
		var tw := gold_node.create_tween()
		tw.tween_property(gold_node, "global_position",
			gold_node.global_position + Vector3(_rng.randf_range(-1, 1), 1.6, _rng.randf_range(-1, 1)), 0.4)
		tw.tween_property(gold_node, "global_position:y", 0.1, 0.5)
		tw.tween_callback(gold_node.queue_free)
