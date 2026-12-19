# abilities.gd — executes every ability in the data tables. The 90 abilities
# are data-driven: each has a `type` and this script implements the 23 types
# (melee, projectile, spread, beam, aoe, groundAoe, dash, buff, summon, wall,
# turret, meteor, chain, heal, clone, pull, field, transform, shield, blink,
# rain, charge, meleeDash).
class_name Abilities
extends Node

const TYPES_MELEE := ["melee", "meleeDash"]

var _fields: Array = []

## transient VFX / projectile / aura nodes get an FX name so a test (or a
## world rebuild) can clear everything the ability sweep left behind
var _fx_seq: int = 0


func _fx(parent: Node, node: Node) -> void:
	_fx_seq += 1
	node.name = "FX_%d" % _fx_seq
	parent.add_child(node)




func cast(hero: Hero, ab: Dictionary, mul: float = 1.0) -> void:
	if hero == null or not hero.alive:
		return
	var type: String = String(ab.get("type", "melee"))
	var element: String = hero.element
	var dmg := hero.attack * float(ab.get("dmg", 1.0)) * mul
	match type:
		"melee", "meleeDash":
			if String(ab.get("type")) == "meleeDash":
				hero.dash_dir = hero._facing_dir()
				hero.dash_t = 0.16
			_melee_arc(hero, ab, dmg, element)
		"projectile":
			_spawn_projectile(hero, ab, dmg, element, 1)
		"spread":
			_spawn_projectile(hero, ab, dmg, element, int(ab.get("count", 5)), deg_to_rad(float(ab.get("arc", 60))))
		"beam":
			_beam(hero, ab, dmg, element)
		"aoe":
			_area(hero, hero.global_position, float(ab.get("radius", 5)), dmg, element, true)
		"groundAoe", "meteor", "rain":
			_delayed_barrage(hero, ab, dmg, element, type)
		"dash":
			hero.dash_dir = hero._facing_dir()
			hero.dash_t = 0.28
			_melee_arc(hero, ab, dmg, element, float(ab.get("range", 4.5)))
		"buff":
			_buff(hero, ab, dmg, element)
		"summon", "turret", "wall":
			_summon(hero, ab, dmg, element, type)
		"chain":
			_chain(hero, ab, dmg, element)
		"heal":
			hero.heal(hero.max_hp * float(ab.get("pct", 0.25)) + float(ab.get("amount", 0)))
		"clone":
			_clone(hero, ab, dmg, element)
		"pull":
			_pull(hero, ab, dmg, element)
		"field":
			_field(hero, ab, dmg, element)
		"transform":
			_transform(hero, ab, dmg, element)
		"shield":
			_buff(hero, ab, dmg, element)
			hero.buffs.append({"t": float(ab.get("duration", 6)), "dmgTaken": 0.45})
		"blink":
			_blink(hero, ab, dmg, element)
		"charge":
			_area(hero, hero.global_position + hero._facing_dir() * 3.0,
				float(ab.get("radius", 6)), dmg * 1.6, element, true)
		_:
			_melee_arc(hero, ab, dmg, element)


# ------------------------------------------------------------- helpers
func _enemies() -> Array:
	var w := _world()
	return w.enemies if w else []


func _world() -> World:
	var n := get_parent()
	while n:
		if n is World:
			return n
		n = n.get_parent()
	return null


func _alive_enemies() -> Array:
	var out: Array = []
	for e in _enemies():
		if is_instance_valid(e) and e.alive and not e.passive:
			out.append(e)
	return out


func _nearest(from: Vector3, max_dist: float = 60.0) -> Node:
	var best = null
	var bd := max_dist * max_dist
	for e in _alive_enemies():
		var d: float = e.global_position.distance_squared_to(from)
		if d < bd:
			bd = d
			best = e
	return best


func _roll(hero: Hero, ab: Dictionary, base: float) -> float:
	var dmg := base
	if randf() < hero.crit:
		dmg *= hero.crit_dmg
	return dmg


# ------------------------------------------------------------ melee arc
func _melee_arc(hero: Hero, ab: Dictionary, dmg: float, element: String, reach: float = -1.0) -> void:
	var range_m := reach if reach > 0.0 else float(ab.get("range", 2.6)) * hero.reach
	var arc := float(ab.get("arc", 1.9))
	var fwd: Vector3 = hero._facing_dir()
	for e in _alive_enemies():
		var to: Vector3 = e.global_position - hero.global_position
		to.y = 0.0
		var d := to.length()
		if d > range_m + e.scale_mul * 0.6:
			continue
		if d > 0.1 and fwd.angle_to(to.normalized()) > arc * 0.5:
			continue
		e.hurt(dmg, element, hero)
		var kb: float = float(ab.get("knock", 0))
		if kb > 0.0 and to.length_squared() > 0.01:
			e.global_position += to.normalized() * kb * 0.12
	_swing_vfx(hero, element, range_m, arc)


func _swing_vfx(hero: Hero, element: String, range_m: float, arc: float) -> void:
	var w := _world()
	if w == null:
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var arc_mesh := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = range_m * 0.82
	torus.outer_radius = range_m * 0.95
	arc_mesh.mesh = torus
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.75)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.6
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	arc_mesh.material_override = m
	arc_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, arc_mesh)
	arc_mesh.global_position = hero.global_position + Vector3(0, 1.1, 0)
	arc_mesh.rotation = Vector3(PI * 0.5, hero.facing, 0)
	var tw := arc_mesh.create_tween()
	tw.tween_property(arc_mesh, "scale", Vector3(1.35, 1.35, 1.35), 0.22)
	tw.parallel().tween_property(m, "albedo_color:a", 0.0, 0.22)
	tw.tween_callback(arc_mesh.queue_free)


# ----------------------------------------------------------- projectiles
func _spawn_projectile(hero: Hero, ab: Dictionary, dmg: float, element: String, count: int = 1, arc: float = 0.0) -> void:
	var w := _world()
	if w == null:
		return
	var aim := _nearest(hero.global_position, 70.0)
	var base_dir: Vector3
	if aim:
		base_dir = (aim.global_position - hero.global_position).normalized()
	else:
		base_dir = hero._facing_dir()
	base_dir.y = 0.0
	var speed := float(ab.get("speed", 26))
	for i in range(count):
		var off := 0.0
		if count > 1:
			off = -arc * 0.5 + arc * float(i) / float(count - 1)
		var dir := base_dir.rotated(Vector3.UP, off)
		var pr := Projectile.new()
		pr.element = element
		pr.damage = dmg
		pr.source = hero
		pr.team = "player"
		pr.speed = speed
		pr.radius = float(ab.get("radius", 1.6))
		pr.pierce = bool(ab.get("pierce", false))
		pr.homing = float(ab.get("homing", 0))
		_fx(w, pr)
		pr.global_position = hero.global_position + Vector3(0, 1.35, 0) + dir * 0.7
		pr.dir = dir
		Synth.play(String(ab.get("sfx", "cast")), -6.0)


func _beam(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var w := _world()
	if w == null:
		return
	var range_m := float(ab.get("range", 20))
	var radius := float(ab.get("radius", 3.5))
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var fwd: Vector3 = hero._facing_dir()

	# visible beam
	var beam := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(radius * 2.0, radius * 2.0, range_m)
	beam.mesh = box
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.6)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.4
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	beam.material_override = m
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, beam)
	beam.global_position = hero.global_position + Vector3(0, 1.4, 0) + fwd * range_m * 0.5
	beam.rotation.y = atan2(fwd.x, fwd.z)
	var tw := beam.create_tween()
	tw.tween_interval(0.35)
	tw.tween_property(m, "albedo_color:a", 0.0, 0.25)
	tw.tween_callback(beam.queue_free)

	# damage everything in the lane
	for e in _alive_enemies():
		var to: Vector3 = e.global_position - hero.global_position
		to.y = 0.0
		if to.length() > range_m:
			continue
		if fwd.angle_to(to.normalized()) > deg_to_rad(32.0):
			continue
		e.hurt(dmg, element, hero)
	Synth.play("beam", -4.0)
	world_shake()


func world_shake() -> bool:
	var w := _world()
	if w and w.rig:
		w.rig.shake(0.3, 4.0)
		return true
	return false


# ------------------------------------------------------- delayed strikes
func _delayed_barrage(hero: Hero, ab: Dictionary, dmg: float, element: String, type: String) -> void:
	var w := _world()
	if w == null:
		return
	var count := int(ab.get("count", 5))
	var radius := float(ab.get("radius", 3.4))
	var delay := float(ab.get("delay", 0.5))
	var spread := float(ab.get("spread", 8))
	var anchor: Vector3 = hero.global_position
	var aim := _nearest(hero.global_position, 50.0)
	if aim:
		anchor = aim.global_position
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	Synth.play(String(ab.get("sfx", "meteor")), -4.0)

	for i in range(count):
		var p: Vector3
		if type == "rain":
			p = anchor + Vector3(randf_range(-spread, spread), 0, randf_range(-spread, spread))
		elif type == "meteor":
			var a := TAU * float(i) / float(maxi(count, 1))
			p = anchor + Vector3(cos(a), 0, sin(a)) * randf_range(spread * 0.35, spread)
		else:
			p = hero.global_position + hero._facing_dir() * (2.0 + float(i) * 2.2)
		p.y = w.height_at(p.x, p.z)
		_mark_and_strike(p, radius, dmg, element, hero, delay + float(i) * 0.09, col, type == "meteor")


func _mark_and_strike(p: Vector3, radius: float, dmg: float, element: String, hero: Hero, delay: float, col: Color, from_above: bool) -> void:
	var w := _world()
	if w == null:
		return
	# ground marker
	var mark := MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = radius
	disc.bottom_radius = radius
	disc.height = 0.06
	mark.mesh = disc
	var mm := StandardMaterial3D.new()
	mm.albedo_color = Color(col.r, col.g, col.b, 0.5)
	mm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mm.emission_enabled = true
	mm.emission = col
	mm.emission_energy_multiplier = 1.2
	mm.cull_mode = BaseMaterial3D.CULL_DISABLED
	mark.material_override = mm
	mark.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, mark)
	mark.global_position = p + Vector3(0, 0.08, 0)
	var tw := mark.create_tween()
	tw.tween_interval(delay)
	tw.tween_callback(_strike_at.bind(p, radius, dmg, element, hero, col, from_above))
	tw.tween_property(mm, "albedo_color:a", 0.0, 0.3)
	tw.tween_callback(mark.queue_free)


func _strike_at(p: Vector3, radius: float, dmg: float, element: String, hero: Hero, col: Color, from_above: bool) -> void:
	var w := _world()
	if w == null or hero == null:
		return
	# impact vfx
	var boom := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = radius
	sph.height = radius * 2.0
	boom.mesh = sph
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.7)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	boom.material_override = m
	boom.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, boom)
	boom.global_position = p + Vector3(0, radius * 0.6, 0)
	var tw := boom.create_tween()
	tw.tween_property(boom, "scale", Vector3(1.5, 1.1, 1.5), 0.3)
	tw.parallel().tween_property(m, "albedo_color:a", 0.0, 0.3)
	tw.tween_callback(boom.queue_free)
	if from_above:
		Synth.play("explosion", -6.0)
	if w.rig:
		w.rig.shake(0.35, 4.5)
	_area(w.player, p, radius, dmg, element, true)


# ---------------------------------------------------------------- areas
func _area(hero: Hero, centre: Vector3, radius: float, dmg: float, element: String, hurt_all: bool) -> void:
	for e in _alive_enemies():
		if e.global_position.distance_to(centre) <= radius + e.scale_mul * 0.5:
			e.hurt(dmg, element, hero)
	var w := _world()
	if w and w.rig:
		w.rig.shake(0.2, 5.0)


# ----------------------------------------------------------------- buffs
func _buff(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var dur := float(ab.get("duration", 8))
	var kind := String(ab.get("buff", "atk"))
	var b := {"t": dur, "kind": kind}
	match kind:
		"speed":
			b["speedMul"] = float(ab.get("speedMul", 1.3))
		"atk":
			b["atkMul"] = float(ab.get("atkMul", 1.4))
		"defense":
			b["dmgTaken"] = float(ab.get("dmgMul", 0.6))
		_:
			b["atkMul"] = 1.3
			b["speedMul"] = 1.15
	hero.buffs.append(b)
	# vfx ring
	var w := _world()
	if w == null:
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 1.2
	torus.outer_radius = 1.5
	ring.mesh = torus
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	ring.material_override = m
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, ring)
	ring.global_position = hero.global_position
	var tw := ring.create_tween()
	tw.tween_property(ring, "scale", Vector3(4, 4, 4), 0.5)
	tw.parallel().tween_property(m, "albedo_color:a", 0.0, 0.5)
	tw.tween_callback(ring.queue_free)
	Synth.play("shield", -6.0)


# ------------------------------------------------------- summons / turrets
func _summon(hero: Hero, ab: Dictionary, dmg: float, element: String, kind: String) -> void:
	var w := _world()
	if w == null:
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var node := Node3D.new()
	node.name = "Summon_" + kind        # named so tests/tools can clear leftovers
	var body := MeshInstance3D.new()
	match kind:
		"wall":
			var box := BoxMesh.new()
			box.size = Vector3(7.0, 4.0, 1.0)
			body.mesh = box
		"turret":
			var cyl := CylinderMesh.new()
			cyl.top_radius = 0.4
			cyl.bottom_radius = 0.9
			cyl.height = 2.4
			body.mesh = cyl
		_:
			var sph := SphereMesh.new()
			sph.radius = 0.8
			sph.height = 1.6
			body.mesh = sph
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.4
	body.material_override = m
	node.add_child(body)
	w.add_child(node)
	var at := hero.global_position + hero._facing_dir() * 4.0
	at.y = w.height_at(at.x, at.z)
	node.global_position = at
	if kind == "wall":
		node.rotation.y = hero.facing
	Synth.play("summon", -6.0)

	var duration := float(ab.get("duration", 10))
	var tick := float(ab.get("tick", 0.8))
	var state := {"remaining": duration}
	var times := maxi(1, int(duration / tick))
	_arm(node, tick, times, func() -> void:
		if not is_instance_valid(node):
			return
		state["remaining"] = float(state["remaining"]) - tick
		if kind == "turret" or kind == "summon":
			var t = _nearest(node.global_position, 30.0)
			if t:
				t.hurt(dmg * 0.55, element, hero)
				_shot_vfx(node.global_position, t.global_position, col)
		elif kind == "wall":
			for e in _alive_enemies():
				if e.global_position.distance_to(node.global_position) < 5.0:
					e.hurt(dmg * 0.4, element, hero)
		if float(state["remaining"]) <= 0.0 and is_instance_valid(node):
			var tw := node.create_tween()
			tw.tween_property(node, "scale", Vector3(0.05, 0.05, 0.05), 0.35)
			tw.tween_callback(node.queue_free))
	if kind == "wall":
		# walls also block pathing visually; give them a life bar look
		body.scale = Vector3(1, 1, 1)


func _shot_vfx(from: Vector3, to: Vector3, col: Color) -> void:
	var w := _world()
	if w == null:
		return
	var beam := MeshInstance3D.new()
	var box := BoxMesh.new()
	var mid := (from + to) * 0.5
	var len := from.distance_to(to)
	box.size = Vector3(0.16, 0.16, len)
	beam.mesh = box
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.5
	beam.material_override = m
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, beam)
	beam.global_position = mid + Vector3(0, 1.2, 0)
	var dir := (to - from).normalized()
	beam.rotation.y = atan2(dir.x, dir.z)
	var tw := beam.create_tween()
	tw.tween_interval(0.1)
	tw.tween_callback(beam.queue_free)


# ----------------------------------------------------------------- chain
func _chain(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var jumps := int(ab.get("jumps", 4))
	var range_m := float(ab.get("range", 12))
	var from: Vector3 = hero.global_position
	var hit: Array = []
	var t = _nearest(from, range_m)
	Synth.play("chain", -5.0)
	for i in range(jumps):
		if t == null:
			break
		t.hurt(dmg * pow(0.85, float(i)), element, hero)
		hit.append(t)
		_shot_vfx(from, t.global_position, Color.html(String(GameData.element(element).get("color", "#fff"))))
		from = t.global_position
		var next = null
		var bd := range_m * range_m
		for e in _alive_enemies():
			if hit.has(e):
				continue
			var d: float = e.global_position.distance_squared_to(from)
			if d < bd:
				bd = d
				next = e
		t = next


# ----------------------------------------------------------------- pull
func _pull(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var radius := float(ab.get("radius", 8))
	var centre: Vector3 = hero.global_position + hero._facing_dir() * 5.0
	for e in _alive_enemies():
		var d: float = e.global_position.distance_to(centre)
		if d <= radius:
			var dir: Vector3 = (centre - e.global_position)
			dir.y = 0.0
			e.global_position += dir.normalized() * minf(d, 4.0)
			e.hurt(dmg * 0.6, element, hero)


# ---------------------------------------------------------------- field
func _field(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var w := _world()
	if w == null:
		return
	var radius := float(ab.get("radius", 5))
	var duration := float(ab.get("duration", 5))
	var tick := float(ab.get("tick", 0.35))
	var pull := float(ab.get("pull", 0))
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))

	var field := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = radius
	cyl.bottom_radius = radius
	cyl.height = 2.6
	field.mesh = cyl
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.28)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 1.6
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	field.material_override = m
	field.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	field.name = "Field"               # named so tests/tools can clear leftovers
	w.add_child(field)
	var centre := hero.global_position + hero._facing_dir() * 4.0
	centre.y = w.height_at(centre.x, centre.z)
	field.global_position = centre + Vector3(0, 1.3, 0)

	var times := maxi(1, int(duration / tick))
	_arm(field, tick, times, func() -> void:
		if not is_instance_valid(field):
			return
		for e in _alive_enemies():
			if e.global_position.distance_to(centre) <= radius:
				e.hurt(dmg, element, hero)
				if pull > 0.0:
					var dir: Vector3 = (centre - e.global_position)
					dir.y = 0.0
					e.global_position += dir.normalized() * pull * tick
		var tw := field.create_tween()
		tw.tween_property(field, "rotation:y", field.rotation.y + 1.4, tick))
	var tw2 := field.create_tween()
	tw2.tween_interval(duration)
	tw2.tween_property(m, "albedo_color:a", 0.0, 0.5)
	tw2.tween_callback(field.queue_free)
	Synth.play("cast2", -6.0)


# ------------------------------------------------------------- transform
func _transform(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var dur := float(ab.get("duration", 10))
	hero.buffs.append({
		"t": dur, "atkMul": float(ab.get("atkMul", 1.75)),
		"speedMul": float(ab.get("speedMul", 1.6)), "dmgTaken": 0.7, "transform": true,
	})
	var w := _world()
	if w == null:
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var aura := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = float(ab.get("radius", 7)) * 0.5
	sph.height = float(ab.get("radius", 7))
	aura.mesh = sph
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.25)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 2.2
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	aura.material_override = m
	aura.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx(w, aura)
	var times := maxi(1, int(dur / 0.4))
	_arm(aura, 0.4, times, func() -> void:
		if not is_instance_valid(aura) or hero == null:
			return
		aura.global_position = hero.global_position + Vector3(0, 1.4, 0)
		for e in _alive_enemies():
			if e.global_position.distance_to(hero.global_position) <= float(ab.get("radius", 7)):
				e.hurt(dmg * 0.35, element, hero))
	var tw := aura.create_tween()
	tw.tween_interval(dur)
	tw.tween_callback(aura.queue_free)


# ---------------------------------------------------------------- blink
func _blink(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var dist := float(ab.get("distance", 9))
	var w := _world()
	var from: Vector3 = hero.global_position
	var to: Vector3 = from + hero._facing_dir() * dist
	if w:
		to.y = w.height_at(to.x, to.z) + 0.2
	hero.teleport(to)
	hero.iframes = maxf(hero.iframes, 0.3)
	if dmg > 0.0:
		_area(hero, to, float(ab.get("radius", 4)), dmg, element, true)
	Synth.play("dash", -5.0)


# ---------------------------------------------------------------- clone
func _clone(hero: Hero, ab: Dictionary, dmg: float, element: String) -> void:
	var w := _world()
	if w == null:
		return
	var col := Color.html(String(GameData.element(element).get("color", "#ffffff")))
	var decoy := Node3D.new()
	var mi := MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.42
	cap.height = 1.8
	mi.mesh = cap
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col.r, col.g, col.b, 0.55)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = col
	mi.material_override = m
	decoy.add_child(mi)
	_fx(w, decoy)
	var at: Vector3 = hero.global_position - hero._facing_dir() * 3.0
	at.y = w.height_at(at.x, at.z) + 0.9
	decoy.global_position = at
	var life := float(ab.get("duration", 4))
	var tw := decoy.create_tween()
	tw.tween_interval(life)
	tw.tween_callback(func() -> void:
		if is_instance_valid(decoy):
			_area(hero, decoy.global_position, float(ab.get("radius", 6)), dmg, element, true)
			decoy.queue_free())


# ------------------------------------------------------- chained helpers
## re-arms a callback every `interval` seconds, `times` total
func _arm(node: Node, interval: float, times: int, cb: Callable) -> void:
	if times <= 0 or not is_instance_valid(node):
		return
	var tree := node.get_tree()
	if tree == null:
		return
	# capture the instance id, not the node: a freed object capture makes the
	# engine log "Lambda capture ... was freed" on every tick even though the
	# is_instance_valid guard below would handle it
	var nid := node.get_instance_id()
	tree.create_timer(interval, false).timeout.connect(func() -> void:
		var n := instance_from_id(nid) as Node
		if n == null:
			return
		cb.call()
		_arm(n, interval, times - 1, cb))
