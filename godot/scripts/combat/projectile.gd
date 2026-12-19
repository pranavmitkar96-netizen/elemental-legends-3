# projectile.gd — shared projectile for player skills, enemy casts and
# boss volleys. Glowing sphere + light, optional homing, pierce.
class_name Projectile
extends Node3D

var element: String = "physical"
var damage: float = 10.0
var source: Node = null
var team: String = "enemy"          # who it damages: "player" hits heroes
var speed: float = 20.0
var radius: float = 1.4
var pierce: bool = false
var homing: float = 0.0
var life: float = 4.0
var dir := Vector3.ZERO
var target: Node3D = null
var _t: float = 0.0
var _hit_ids: Array = []


func _ready() -> void:
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var mi := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = radius * 0.5
	sph.height = radius
	mi.mesh = sph
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.6
	m.roughness = 0.2
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	var light := OmniLight3D.new()
	light.light_color = col
	light.light_energy = 1.4
	light.omni_range = radius * 4.0
	add_child(light)

	# soft trail: a stretched quad behind the ball
	var trail := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(radius * 0.4, radius * 0.4, radius * 3.0)
	trail.mesh = box
	var tm := StandardMaterial3D.new()
	tm.albedo_color = Color(col.r, col.g, col.b, 0.35)
	tm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	tm.emission_enabled = true
	tm.emission = col
	tm.emission_energy_multiplier = 1.4
	tm.cull_mode = BaseMaterial3D.CULL_DISABLED
	trail.material_override = tm
	trail.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	trail.position.z = radius * 1.6
	add_child(trail)


func launch(t: Node3D) -> void:
	target = t
	if t and is_instance_valid(t):
		dir = (t.global_position + Vector3(0, 1.1, 0) - global_position).normalized()
	if dir == Vector3.ZERO:
		dir = Vector3.FORWARD


func _process(delta: float) -> void:
	_t += delta
	life -= delta
	if life <= 0.0:
		_pop()
		return

	if homing > 0.0 and target and is_instance_valid(target):
		var want: Vector3 = (target.global_position + Vector3(0, 1.1, 0) - global_position).normalized()
		dir = dir.lerp(want, minf(1.0, homing * delta)).normalized()

	global_position += dir * speed * delta
	rotation.y = atan2(dir.x, dir.z)
	rotation.x = -asin(clampf(dir.y, -1.0, 1.0))

	var w := _world()
	if w == null:
		return
	# ground check
	var gy := w.height_at(global_position.x, global_position.z)
	if global_position.y <= gy + 0.15:
		_pop()
		return

	if team == "player":
		for e in w.enemies:
			if not is_instance_valid(e) or not e.alive:
				continue
			if _hit_ids.has(e):
				continue
			var reach: float = radius + 0.9 * e.scale_mul
			if e.global_position.distance_to(global_position) <= reach:
				e.hurt(damage, element, source if source is Hero else null)
				_hit_ids.append(e)
				if not pierce:
					_pop()
					return
	else:
		var p := w.player
		if p and p.alive:
			if p.global_position.distance_to(global_position) <= radius + 0.6:
				p.hurt(damage, element, source)
				_pop()
				return


func _world() -> World:
	var n := get_parent()
	while n:
		if n is World:
			return n
		n = n.get_parent()
	return null


func _pop() -> void:
	if not is_inside_tree():
		queue_free()
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var flash := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = radius * 0.9
	sph.height = radius * 1.8
	flash.mesh = sph
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.7)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	flash.material_override = m
	flash.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	get_parent().add_child(flash)
	flash.global_position = global_position
	var tw := flash.create_tween()
	tw.tween_property(flash, "scale", Vector3(2.2, 2.2, 2.2), 0.22)
	tw.parallel().tween_property(m, "albedo_color:a", 0.0, 0.22)
	tw.tween_callback(flash.queue_free)
	queue_free()
