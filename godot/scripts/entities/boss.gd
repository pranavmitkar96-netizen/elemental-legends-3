# boss.gd — phased boss fights: cinematic intro, telegraphed moves,
# phase transitions with banners, enrage. Data-driven from bosses.js.
class_name BossEnemy
extends Enemy

signal intro_finished(boss: BossEnemy)
signal phase_changed(boss: BossEnemy, phase_name: String, banner: String)
signal boss_defeated(boss: BossEnemy)

var phase_index: int = 0
var phase: Dictionary = {}
var phase_moves: Array = []
var move_cd: Dictionary = {}
var intro_done: bool = false
var active: bool = false
var enraged: bool = false
var atk_mul: float = 1.0
var speed_mul: float = 1.0
var banner_t: float = 0.0
var _intro_started: bool = false
var _charging: Dictionary = {}


func _ready() -> void:
	super._ready()
	boss = true
	tier = "boss"
	var phases: Array = enemy_def.get("phases", [])
	if not phases.is_empty():
		phase = phases[0]
	phase_moves = phase.get("moves", [])
	intro_done = false
	active = false
	state = "intro"


func think(delta: float) -> void:
	if not alive:
		_update_dead(delta)
		return
	if banner_t > 0.0:
		banner_t -= delta

	# ---- intro cinematic triggers when the hero walks in ----
	if not intro_done:
		_t += delta
		_animate(delta, 0.0)
		_face_camera_bar()
		if not _intro_started and world != null and world.player != null and world.player.alive:
			if global_position.distance_to(world.player.global_position) < 46.0:
				_intro_started = true
				_start_intro()
		return

	_t += delta
	state_t += delta
	hit_flash = maxf(0.0, hit_flash - delta)
	for k in cooldowns.keys():
		if cooldowns[k] > 0:
			cooldowns[k] = maxf(0.0, cooldowns[k] - delta)
	for k in move_cd.keys():
		if move_cd[k] > 0:
			move_cd[k] = maxf(0.0, move_cd[k] - delta)
	if stagger_t > 0.0:
		stagger_t -= delta
		_animate(delta, 0.0)
		_face_camera_bar()
		return

	_check_phase()

	var p: Hero = null
	if world != null:
		p = world.player
	if p == null or not p.alive:
		_animate(delta, 0.0)
		return
	target = p
	var to: Vector3 = p.global_position - global_position
	to.y = 0.0
	var dist := to.length()

	if not active:
		# fight begins the moment the hero lands a hit
		_animate(delta, 0.0)
		_face_camera_bar()
		return

	_act_boss(delta, dist, to)


func _start_intro() -> void:
	state = "intro"
	active = true
	var intro: Dictionary = enemy_def.get("intro", {})
	var dur := float(intro.get("duration", 3.4))
	var kind := String(intro.get("camera", "orbit"))
	Synth.play("roar")
	if world and world.rig:
		world.rig.play_cinematic(kind, global_position + Vector3(0, 3.0, 0), dur,
			func() -> void:
				intro_done = true
				state = "chase"
				Synth.play("victory")
				if world and world.rig:
					world.rig.shake(0.9, 2.0)
				intro_finished.emit(self))
	# roar ring vfx
	var col := Color.html(String(enemy_def.get("vfx", {}).get("tint", "#ffffff")))
	var w := world
	if w:
		var ring := MeshInstance3D.new()
		var torus := TorusMesh.new()
		torus.inner_radius = 3.0
		torus.outer_radius = 3.6
		ring.mesh = torus
		var m := StandardMaterial3D.new()
		m.albedo_color = col
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = 2.0
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		ring.material_override = m
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		w.add_child(ring)
		ring.global_position = global_position + Vector3(0, 1.0, 0)
		var tw := ring.create_tween()
		tw.tween_property(ring, "scale", Vector3(6, 6, 6), 1.1)
		tw.parallel().tween_property(m, "albedo_color:a", 0.0, 1.1)
		tw.tween_callback(ring.queue_free)


func _check_phase() -> void:
	var phases: Array = enemy_def.get("phases", [])
	if phases.is_empty() or phase_index >= phases.size() - 1:
		# last phase: enrage check
		if not enraged and hp / max_hp < 0.15:
			enraged = true
			atk_mul *= 1.25
			speed_mul *= 1.2
			Synth.play("roar")
		return
	var frac := hp / max_hp
	var next_i := phase_index + 1
	var nxt: Dictionary = phases[next_i]
	if frac <= float(nxt.get("hpTo", 0.0)) + 0.001 or frac < float(nxt.get("hpFrom", 1.0)):
		phase_index = next_i
		phase = nxt
		phase_moves = phase.get("moves", [])
		atk_mul = float(phase.get("atkMul", 1.0))
		speed_mul = float(phase.get("speedMul", 1.0))
		if phase.get("enraged", false):
			enraged = true
		var banner := String(phase.get("banner", String(phase.get("name", "PHASE %d" % (phase_index + 1)))))
		banner_t = 2.4
		phase_changed.emit(self, String(phase.get("name", "Phase")), banner)
		Synth.play("roar")
		# transition shockwave
		if world:
			_area_boss(global_position, 12.0, atk * 0.5)


func _act_boss(delta: float, dist: float, to: Vector3) -> void:
	# pick a move when in range and off cooldown
	if not phase_moves.is_empty() and dist < 60.0 and state in ["chase", "idle"]:
		for move_id in phase_moves:
			var mv: Dictionary = _move_def(String(move_id))
			if mv.is_empty():
				continue
			if float(move_cd.get(String(move_id), 0.0)) > 0.0:
				continue
			if dist > float(mv.get("range", 12.0)) + 4.0 and String(mv.get("type")) in ["melee", "slam", "zone"]:
				continue
			_begin_move(String(move_id), mv, dist)
			return

	match state:
		"chase":
			var desired := attack_range * 0.8
			if dist > desired:
				var dir := to.normalized()
				_move(dir, speed * speed_mul, delta)
				_animate(delta, 1.0)
			else:
				_animate(delta, 0.0)
				if float(cooldowns.get("atk", 0.0)) <= 0.0:
					cooldowns["atk"] = 1.2
					state = "windup"
					state_t = 0.0
					cooldowns["windupEnd"] = 0.4
		"windup":
			_animate(delta, 0.0)
			if state_t >= float(cooldowns.get("windupEnd", 0.4)):
				if not _pending_move.is_empty():
					execute_move()
				else:
					state = "chase"
					if dist <= attack_range * 1.4 and target:
						target.hurt(atk * atk_mul, element, self)
						if world and world.rig:
							world.rig.shake(0.4, 4.0)
		_:
			state = "chase"


func _move_def(id: String) -> Dictionary:
	var moves: Dictionary = enemy_def.get("moves", {})
	return moves.get(id, {})


func _begin_move(id: String, mv: Dictionary, dist: float) -> void:
	move_cd[id] = float(mv.get("cd", 8.0)) / maxf(0.5, speed_mul)
	state = "windup"
	state_t = 0.0
	cooldowns["windupEnd"] = float(mv.get("windup", 0.8))
	_pending_move = {"id": id, "mv": mv}
	Synth.play("charge", -4.0)


var _pending_move: Dictionary = {}


func hurt(amount: float, element_id: String = "physical", source: Node = null) -> void:
	if not alive:
		return
	# hitting a boss that is still in its cinematic starts the fight early
	if not intro_done:
		intro_done = true
		state = "chase"
		intro_finished.emit(self)
	if not active:
		active = true
	super.hurt(amount, element_id, source)
	if not alive:
		boss_defeated.emit(self)


## boss move executor — runs when the windup finishes
func execute_move() -> void:
	if _pending_move.is_empty():
		return
	var id: String = _pending_move.get("id", "")
	var mv: Dictionary = _pending_move.get("mv", {})
	_pending_move = {}
	var p := target
	if p == null or not p.alive:
		state = "chase"
		return
	var type := String(mv.get("type", "melee"))
	var dmg := atk * atk_mul * float(mv.get("dmg", 1.5))
	var col := Color.html(String(enemy_def.get("vfx", {}).get("tint", "#ffffff")))
	match type:
		"melee":
			var reach := float(mv.get("range", 8.0))
			var arc := float(mv.get("arc", 2.4))
			var fwd: Vector3 = _facing_dir()
			for e_node in _targets_in_front(reach, arc):
				var h: Hero = e_node
				h.hurt(dmg, element, self)
				if world and world.rig:
					world.rig.shake(0.45, 3.5)
			_swing_vfx_boss(col, reach)
		"beam", "laser":
			_boss_beam(mv, dmg, col)
		"volley":
			var count := int(mv.get("count", 7))
			for i in range(count):
				_boss_projectile(p, dmg * 0.6, float(mv.get("speed", 26)), col,
					-0.5 + 1.0 * float(i) / float(maxi(count - 1, 1)))
		"slam":
			_area_boss(p.global_position, float(mv.get("radius", 11)), dmg)
			_mark_boss(p.global_position, float(mv.get("radius", 11)), col, float(mv.get("delay", 0.35)), dmg)
		"charge":
			_begin_charge(p, mv, dmg)
		"meteor":
			var count2 := int(mv.get("count", 7))
			for i in range(count2):
				var a := TAU * float(i) / float(maxi(count2, 1))
				var pos: Vector3 = p.global_position + Vector3(cos(a), 0, sin(a)) * randf_range(1.5, float(mv.get("radius", 4.5)))
				_mark_boss(pos, float(mv.get("radius", 4.5)) * 0.7, col, float(mv.get("delay", 0.6)) + float(i) * 0.1, dmg)
		"zone":
			_boss_zone(p.global_position, float(mv.get("radius", 9)), dmg, col, float(mv.get("duration", 6)))
		_:
			_area_boss(p.global_position, 8.0, dmg)
	state = "chase"


func _targets_in_front(reach: float, arc: float) -> Array:
	var out: Array = []
	var w := world
	if w == null or w.player == null:
		return out
	var fwd: Vector3 = _facing_dir()
	var to: Vector3 = w.player.global_position - global_position
	to.y = 0.0
	if to.length() <= reach + 1.0 and (to.length() < 0.2 or fwd.angle_to(to.normalized()) <= arc * 0.5):
		out.append(w.player)
	return out


func _facing_dir() -> Vector3:
	return Vector3(sin(rotation.y), 0, cos(rotation.y))


func _swing_vfx_boss(col: Color, reach: float) -> void:
	var w := world
	if w == null:
		return
	var arc_mesh := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = reach * 0.8
	torus.outer_radius = reach * 0.95
	arc_mesh.mesh = torus
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.7)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.8
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	arc_mesh.material_override = m
	arc_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	w.add_child(arc_mesh)
	arc_mesh.global_position = global_position + Vector3(0, 2.0, 0)
	arc_mesh.rotation = Vector3(PI * 0.5, rotation.y, 0)
	var tw := arc_mesh.create_tween()
	tw.tween_property(arc_mesh, "scale", Vector3(1.3, 1.3, 1.3), 0.3)
	tw.parallel().tween_property(m, "albedo_color:a", 0.0, 0.3)
	tw.tween_callback(arc_mesh.queue_free)
	Synth.play("swingHeavy", -4.0)


func _boss_beam(mv: Dictionary, dmg: float, col: Color) -> void:
	var w := world
	if w == null:
		return
	var range_m := float(mv.get("range", 34))
	var radius := float(mv.get("radius", 4.2))
	var beam := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(radius * 2.0, radius * 2.0, range_m)
	beam.mesh = box
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.55)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.6
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	beam.material_override = m
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	w.add_child(beam)
	var fwd := _facing_dir()
	beam.global_position = global_position + Vector3(0, 3.0, 0) + fwd * range_m * 0.5
	beam.rotation.y = atan2(fwd.x, fwd.z)
	var tw := beam.create_tween()
	tw.tween_interval(float(mv.get("dur", 1.2)))
	tw.tween_property(m, "albedo_color:a", 0.0, 0.3)
	tw.tween_callback(beam.queue_free)
	# lane damage
	var p := target
	if p:
		var to: Vector3 = p.global_position - global_position
		to.y = 0.0
		if to.length() <= range_m and fwd.angle_to(to.normalized()) <= deg_to_rad(30.0):
			p.hurt(dmg, element, self)
	Synth.play("beam", -4.0)
	if w.rig:
		w.rig.shake(0.3, 4.0)


func _boss_projectile(p: Hero, dmg: float, spd: float, col: Color, spread: float) -> void:
	var w := world
	if w == null:
		return
	var pr := Projectile.new()
	pr.element = element
	pr.damage = dmg
	pr.source = self
	pr.team = "enemy"
	pr.speed = spd
	pr.radius = 1.2
	w.add_child(pr)
	pr.global_position = global_position + Vector3(0, 4.0, 0)
	var dir: Vector3 = (p.global_position + Vector3(0, 1.2, 0) - global_position).normalized()
	dir = dir.rotated(Vector3.UP, spread * 0.9)
	pr.dir = dir
	Synth.play("cast", -6.0)


func _mark_boss(pos: Vector3, radius: float, col: Color, delay: float, dmg: float) -> void:
	var w := world
	if w == null:
		return
	var mark := MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = radius
	disc.bottom_radius = radius
	disc.height = 0.08
	mark.mesh = disc
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.45)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mark.material_override = m
	mark.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	w.add_child(mark)
	mark.global_position = Vector3(pos.x, w.height_at(pos.x, pos.z) + 0.1, pos.z)
	var tw := mark.create_tween()
	tw.tween_interval(delay)
	tw.tween_callback(func() -> void:
		_area_boss(mark.global_position, radius, dmg)
		var boom := MeshInstance3D.new()
		var sph := SphereMesh.new()
		sph.radius = radius * 0.8
		sph.height = radius * 1.6
		boom.mesh = sph
		var bm := StandardMaterial3D.new()
		bm.albedo_color = Color(col.r, col.g, col.b, 0.7)
		bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		bm.emission_enabled = true
		bm.emission = col
		bm.emission_energy_multiplier = 2.0
		bm.cull_mode = BaseMaterial3D.CULL_DISABLED
		boom.material_override = bm
		boom.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		w.add_child(boom)
		boom.global_position = mark.global_position
		var tw2 := boom.create_tween()
		tw2.tween_property(boom, "scale", Vector3(1.6, 1.2, 1.6), 0.3)
		tw2.parallel().tween_property(bm, "albedo_color:a", 0.0, 0.3)
		tw2.tween_callback(boom.queue_free)
		Synth.play("explosion", -5.0)
		if w.rig:
			w.rig.shake(0.5, 3.5))
	tw.tween_property(m, "albedo_color:a", 0.0, 0.4)
	tw.tween_callback(mark.queue_free)


func _area_boss(centre: Vector3, radius: float, dmg: float) -> void:
	var w := world
	if w == null or w.player == null:
		return
	if w.player.global_position.distance_to(centre) <= radius + 0.6:
		w.player.hurt(dmg, element, self)


func _begin_charge(p: Hero, mv: Dictionary, dmg: float) -> void:
	var dist := float(mv.get("distance", 44))
	var dir: Vector3 = (p.global_position - global_position)
	dir.y = 0.0
	dir = dir.normalized()
	_charging = {"dir": dir, "dist": dist, "dmg": dmg, "left": dist, "hit": false}
	state = "charge"
	Synth.play("roar", -6.0)


func _boss_zone(pos: Vector3, radius: float, dmg: float, col: Color, duration: float) -> void:
	var w := world
	if w == null:
		return
	var field := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = radius
	cyl.bottom_radius = radius
	cyl.height = 3.0
	field.mesh = cyl
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.25)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.5
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	field.material_override = m
	field.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	w.add_child(field)
	var centre := Vector3(pos.x, w.height_at(pos.x, pos.z), pos.z)
	field.global_position = centre + Vector3(0, 1.5, 0)
	var times := maxi(1, int(duration / 0.5))
	_arm_zone(field, 0.5, times, centre, radius, dmg)
	var tw := field.create_tween()
	tw.tween_interval(duration)
	tw.tween_callback(field.queue_free)


func _arm_zone(node: Node, interval: float, times: int, centre: Vector3, radius: float, dmg: float) -> void:
	if times <= 0 or not is_instance_valid(node):
		return
	var tree := node.get_tree()
	if tree == null:
		return
	tree.create_timer(interval, false).timeout.connect(func() -> void:
		if not is_instance_valid(node):
			return
		_area_boss(centre, radius, dmg * 0.5)
		_arm_zone(node, interval, times - 1, centre, radius, dmg))


# charge runs in think() through the base _move path
func _process_charge(delta: float) -> void:
	if _charging.is_empty():
		return
	var dir: Vector3 = _charging["dir"]
	var step: float = 26.0 * delta
	global_position += dir * step
	_charging["left"] = float(_charging["left"]) - step
	var w := world
	if w:
		global_position.y = w.height_at(global_position.x, global_position.z)
	rotation.y = atan2(dir.x, dir.z)
	var p := w.player if w else null
	if p and p.alive and not bool(_charging["hit"]):
		if p.global_position.distance_to(global_position) < 4.5:
			p.hurt(float(_charging["dmg"]), element, self)
			_charging["hit"] = true
			if w.rig:
				w.rig.shake(0.6, 3.0)
	if float(_charging["left"]) <= 0.0:
		_charging = {}
		state = "chase"


func _physics_process(delta: float) -> void:
	if not _charging.is_empty():
		_process_charge(delta)


func _die() -> void:
	if not alive:
		return
	super._die()
	boss_defeated.emit(self)
	Game.record("bossDefeat", 1)
