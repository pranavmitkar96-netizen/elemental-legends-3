# player.gd — the hero: movement, dodge/block, combo attacks, abilities.
# Procedural body (capsules/boxes) so no external models are needed.
class_name Hero
extends CharacterBody3D

signal died
signal hp_changed(hp: float, max_hp: float)
signal resources_changed(stamina: float, mana: float, ult: float)

const SPEED_WALK := 5.4
const ACCEL := 14.0
const JUMP_VELOCITY := 12.6
const DASH_SPEED := 17.0
const DASH_TIME := 0.34
const IFRAMES := 0.55
const DODGE_COST := 22.0

var hero_id: String = "kael"
var element: String = "fire"
var level: int = 1
var max_hp: float = 300.0
var hp: float = 300.0
var attack: float = 30.0
var defense: float = 10.0
var crit: float = 0.1
var max_stamina: float = 100.0
var stamina: float = 100.0
var max_mana: float = 100.0
var mana: float = 100.0
var ult_charge: float = 0.0
var walk_speed: float = 6.0
var crit_dmg: float = 1.8
var reach: float = 1.0

var alive: bool = true
var busy_t: float = 0.0            # >0 while an action locks movement
var iframes: float = 0.0
var blocking: bool = false
var dash_t: float = 0.0
var dash_dir := Vector3.ZERO
var grounded: bool = true
var move_input := Vector2.ZERO     # set by the joystick (x = strafe, y = forward)
var facing: float = 0.0
var combo_index: int = 0
var combo_window: float = 0.0
var swing_t: float = 0.0
var swing_sign: float = -1.0
var cooldowns: Dictionary = {}
var buffs: Array = []

var body: Node3D = null
var weapon: MeshInstance3D = null
var _t: float = 0.0
var _gravity: float = -22.0

# ability state filled by Abilities
var abilities: Node = null


func _ready() -> void:
	_gravity = float(ProjectSettings.get_setting("physics/3d/default_gravity", 22.0))
	add_to_group("player")
	collision_layer = 2
	collision_mask = 1 | 4 | 8
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.42
	cap.height = 1.8
	col.shape = cap
	col.position = Vector3(0, 0.9, 0)
	add_child(col)
	_build_body()
	_setup_hero(Game.hero_id())


func _setup_hero(id: String) -> void:
	hero_id = id
	var h: Dictionary = GameData.hero(id)
	element = String(h.get("element", "fire"))
	var stats: Dictionary = GameData.hero_stats_at(h, Game.hero_level(id))
	_apply_stats(stats)
	_tint()


## swap the equipped hero at runtime (menu "hero switching" + skill wheel)
func set_hero(id: String) -> void:
	if id == hero_id:
		refresh_stats()
		return
	_setup_hero(id)
	refresh_stats()
	Game.select_hero(id)
	hp_changed.emit(hp, max_hp)
	resources_changed.emit(stamina, mana, ult_charge)
	Synth.play("select")


func refresh_stats() -> void:
	var h: Dictionary = GameData.hero(hero_id)
	var stats: Dictionary = GameData.hero_stats_at(h, Game.hero_level(hero_id))
	_apply_stats(stats)
	hp = minf(hp, max_hp)
	hp_changed.emit(hp, max_hp)


func _apply_stats(stats: Dictionary) -> void:
	max_hp = float(stats.get("hp", 300))
	hp = max_hp
	attack = float(stats.get("atk", 30))
	defense = float(stats.get("def", 10))
	crit = float(stats.get("crit", 0.1))
	crit_dmg = float(stats.get("critDmg", 1.8))
	walk_speed = float(stats.get("spd", 6.0))
	reach = float(stats.get("reach", 1.0))
	max_mana = float(stats.get("mp", 70))
	mana = max_mana
	max_stamina = float(stats.get("stamina", 100))
	stamina = max_stamina


# ------------------------------------------------------------- visuals
func _build_body() -> void:
	body = Node3D.new()
	add_child(body)

	var el: Dictionary = GameData.element(element)
	var main_col := _col(el.get("color", "#ffffff"))
	var dark_col := _col(el.get("color2", "#888888"))

	var torso := _mesh(CapsuleMesh.new(), main_col)
	(torso.mesh as CapsuleMesh).radius = 0.32
	(torso.mesh as CapsuleMesh).height = 1.1
	torso.position = Vector3(0, 1.05, 0)
	body.add_child(torso)

	var head := _mesh(SphereMesh.new(), Color(0.92, 0.78, 0.66))
	(head.mesh as SphereMesh).radius = 0.24
	(head.mesh as SphereMesh).height = 0.48
	head.position = Vector3(0, 1.78, 0)
	body.add_child(head)

	var helm := _mesh(CylinderMesh.new(), dark_col)
	(helm.mesh as CylinderMesh).top_radius = 0.26
	(helm.mesh as CylinderMesh).bottom_radius = 0.28
	(helm.mesh as CylinderMesh).height = 0.2
	helm.position = Vector3(0, 1.94, 0)
	body.add_child(helm)

	for side in [-1.0, 1.0]:
		var arm := _mesh(CapsuleMesh.new(), dark_col)
		(arm.mesh as CapsuleMesh).radius = 0.11
		(arm.mesh as CapsuleMesh).height = 0.72
		arm.position = Vector3(0.44 * side, 1.16, 0)
		arm.rotation_degrees = Vector3(0, 0, 12.0 * side)
		arm.name = "arm" + ("L" if side < 0 else "R")
		body.add_child(arm)
		var leg := _mesh(CapsuleMesh.new(), Color(0.16, 0.16, 0.2))
		(leg.mesh as CapsuleMesh).radius = 0.14
		(leg.mesh as CapsuleMesh).height = 0.8
		leg.position = Vector3(0.17 * side, 0.42, 0)
		leg.name = "leg" + ("L" if side < 0 else "R")
		body.add_child(leg)

	weapon = _mesh(BoxMesh.new(), Color(0.85, 0.87, 0.92))
	(weapon.mesh as BoxMesh).size = Vector3(0.09, 1.1, 0.16)
	weapon.position = Vector3(0.5, 1.2, 0.35)
	weapon.rotation_degrees = Vector3(-30, 0, 0)
	weapon.name = "weapon"
	body.add_child(weapon)

	# soft blob shadow (cheap, works on the mobile renderer)
	var shadow := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(1.3, 1.3)
	shadow.mesh = quad
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0, 0, 0, 0.35)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	shadow.material_override = m
	shadow.rotation_degrees = Vector3(-90, 0, 0)
	shadow.position = Vector3(0, 0.04, 0)
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	shadow.name = "blob"
	add_child(shadow)


func _mesh(mesh: Mesh, col: Color) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = 0.75
	m.metallic = 0.15
	mi.material_override = m
	return mi


func _col(hex: String) -> Color:
	return Color.html(hex) if Color.html_is_valid(hex) else Color.WHITE


func _tint() -> void:
	if body == null:
		return
	var el: Dictionary = GameData.element(element)
	var c := _col(el.get("color", "#ffffff"))
	var torso := body.get_child(0)
	if torso is MeshInstance3D:
		var m := (torso as MeshInstance3D).material_override as StandardMaterial3D
		if m:
			m.albedo_color = c


# ------------------------------------------------------------- update
func _physics_process(delta: float) -> void:
	if not alive:
		velocity = Vector3.ZERO
		return
	_t += delta

	# timers
	iframes = maxf(0.0, iframes - delta)
	busy_t = maxf(0.0, busy_t - delta)
	combo_window = maxf(0.0, combo_window - delta)
	if combo_window == 0.0:
		combo_index = 0
	for k in cooldowns.keys():
		if cooldowns[k] > 0:
			cooldowns[k] = maxf(0.0, cooldowns[k] - delta)
	stamina = minf(max_stamina, stamina + 18.0 * delta)
	mana = minf(max_mana, mana + 4.0 * delta)
	for b in buffs.duplicate():
		b["t"] = float(b["t"]) - delta
		if float(b["t"]) <= 0.0:
			buffs.erase(b)

	# horizontal movement
	var wish := Vector3.ZERO
	if not blocking and busy_t <= 0.0 and dash_t <= 0.0:
		var yaw := _cam_yaw()
		var dir := Vector3(move_input.x, 0, -move_input.y).rotated(Vector3.UP, yaw)
		wish = dir.limit_length(1.0)
	var speed := walk_speed
	for b in buffs:
		if b.has("speedMul"):
			speed *= float(b["speedMul"])
	if blocking:
		speed *= 0.5
	if busy_t > 0.0:
		speed *= 0.42
	var v := velocity
	v.x = lerpf(v.x, wish.x * speed, minf(1.0, ACCEL * delta))
	v.z = lerpf(v.z, wish.z * speed, minf(1.0, ACCEL * delta))

	# dash overrides
	if dash_t > 0.0:
		dash_t -= delta
		v.x = dash_dir.x * DASH_SPEED
		v.z = dash_dir.z * DASH_SPEED

	# gravity / jump
	if not is_on_floor():
		v.y -= _gravity * delta
	if is_on_floor():
		grounded = true
	velocity = Vector3(v.x, v.y, v.z)
	move_and_slide()
	if is_on_floor():
		grounded = true

	# facing
	var flat := Vector3(v.x, 0, v.z)
	if wish.length_squared() > 0.04:
		var want := atan2(wish.x, wish.z)
		facing = lerp_angle(facing, want, minf(1.0, 12.0 * delta))
	rotation.y = facing

	_animate(delta, wish.length())
	hp_changed.emit(hp, max_hp)
	resources_changed.emit(stamina, mana, ult_charge)


func _cam_yaw() -> float:
	var rig := get_tree().get_first_node_in_group("cameraRig")
	if rig:
		return float(rig.get("yaw"))
	return 0.0


func _animate(delta: float, speed01: float) -> void:
	if body == null:
		return
	var run := _t * 11.0
	body.position.y = sin(run) * 0.05 * speed01
	body.rotation.z = sin(run * 0.5) * 0.03 * speed01
	var arm_l := body.get_node_or_null("armL")
	var arm_r := body.get_node_or_null("armR")
	var leg_l := body.get_node_or_null("legL")
	var leg_r := body.get_node_or_null("legR")
	if leg_l:
		leg_l.rotation.x = sin(run) * 0.7 * speed01
	if leg_r:
		leg_r.rotation.x = -sin(run) * 0.7 * speed01
	if arm_l:
		arm_l.rotation.x = -sin(run) * 0.5 * speed01
	if arm_r and busy_t <= 0.0:
		arm_r.rotation.x = sin(run) * 0.5 * speed01
	# blocking pose
	if arm_r:
		arm_r.rotation.x = lerpf(arm_r.rotation.x, -1.6 if blocking else 0.0, minf(1.0, 10.0 * delta))

	# weapon swing arc (stands in for skeletal animation)
	swing_t = maxf(0.0, swing_t - delta)
	if weapon:
		var arc := 0.0
		if swing_t > 0.0:
			var k := 1.0 - (swing_t / 0.4)
			arc = sin(k * PI) * swing_sign * 2.4
		weapon.rotation.x = lerpf(weapon.rotation.x, -0.5 + arc, minf(1.0, 22.0 * delta))


# ------------------------------------------------------------- actions
func can_act() -> bool:
	return alive and not blocking and busy_t <= 0.0


func try_attack() -> void:
	if not alive or blocking or busy_t > 0.0:
		return
	combo_index = (combo_index + 1) % 3 if combo_window > 0.0 else 0
	combo_window = 0.7
	var ab: Dictionary = GameData.ability(element, "basic")
	busy_t = float(ab.get("windup", 0.1)) + float(ab.get("dur", 0.2)) + float(ab.get("recover", 0.16))
	swing_t = 0.32
	swing_sign = -1.0 if combo_index != 1 else 1.0
	abilities_attack(ab, 1.0 + 0.15 * float(combo_index))
	Synth.play("swing")


func try_heavy() -> void:
	if not alive or blocking or busy_t > 0.0:
		return
	if float(cooldowns.get("heavy", 0.0)) > 0.0:
		Synth.play("error")
		return
	var ab: Dictionary = GameData.ability(element, "heavy")
	cooldowns["heavy"] = float(ab.get("cd", 1.6))
	busy_t = float(ab.get("windup", 0.26)) + float(ab.get("dur", 0.3)) + float(ab.get("recover", 0.3))
	dash_dir = _facing_dir()
	dash_t = 0.18
	swing_t = 0.4
	swing_sign = -1.0
	abilities_attack(ab, 1.0)
	Synth.play("swingHeavy")


func try_skill(slot: int) -> void:
	if not alive or blocking or busy_t > 0.0:
		return
	var key := "s%d" % slot
	var ab: Dictionary = GameData.ability(element, key)
	if ab.is_empty():
		return
	var cd := float(ab.get("cd", 3.0))
	if float(cooldowns.get(key, 0.0)) > 0.0:
		Synth.play("error")
		return
	var cost := float(ab.get("cost", 0))
	if mana < cost:
		Synth.play("error")
		return
	mana -= cost
	cooldowns[key] = cd
	abilities_attack(ab, 1.0)
	Synth.play(String(ab.get("sfx", "cast")))


func try_ultimate() -> void:
	if not alive or blocking or busy_t > 0.0:
		return
	if ult_charge < 100.0:
		Synth.play("error")
		return
	var ab: Dictionary = GameData.ability(element, "ult")
	ult_charge = 0.0
	cooldowns["ult"] = float(ab.get("cd", 40))
	busy_t = 0.6
	abilities_attack(ab, 1.0)
	Synth.play("ultimate")


func abilities_attack(ab: Dictionary, mul: float) -> void:
	if abilities and abilities.has_method("cast"):
		abilities.cast(self, ab, mul)


func try_dodge() -> void:
	if not alive or blocking or iframes > 0.0 or stamina < DODGE_COST:
		if alive:
			Synth.play("error")
		return
	stamina -= DODGE_COST
	iframes = IFRAMES
	busy_t = 0.2
	dash_dir = _facing_dir() if move_input.length() < 0.1 else Vector3(move_input.x, 0, -move_input.y).rotated(Vector3.UP, _cam_yaw()).normalized()
	dash_t = DASH_TIME
	Synth.play("dodge")


func toggle_block(on: bool) -> void:
	if not alive:
		return
	blocking = on and not (busy_t > 0.0)


func jump() -> void:
	if not alive or not grounded or busy_t > 0.0 or blocking:
		return
	velocity.y = JUMP_VELOCITY
	grounded = false
	Synth.play("jump")


func _facing_dir() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


# ------------------------------------------------------------- damage
func hurt(amount: float, element_id: String = "physical", source: Node = null) -> void:
	if not alive or iframes > 0.0:
		return
	var dmg := amount
	if blocking:
		dmg *= 0.35
		Synth.play("block")
	dmg = maxf(1.0, dmg - defense * 0.4)
	hp -= dmg
	hp_changed.emit(hp, max_hp)
	Game.add_stat("damage", int(dmg))
	if hp <= 0.0:
		hp = 0.0
		alive = false
		Game.add_stat("deaths")
		Synth.play("death")
		died.emit()
	else:
		Synth.play("hurt")
		if blocking:
			return
		busy_t = maxf(busy_t, 0.18)


func heal(amount: float) -> void:
	if not alive:
		return
	hp = minf(max_hp, hp + amount)
	hp_changed.emit(hp, max_hp)
	Synth.play("heal")


func add_ult_charge(n: float) -> void:
	ult_charge = minf(100.0, ult_charge + n)
	resources_changed.emit(stamina, mana, ult_charge)


func teleport(to: Vector3) -> void:
	global_position = to
	velocity = Vector3.ZERO
