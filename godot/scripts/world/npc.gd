# npc.gd — a quest NPC standing beside one of its kingdom's structures.
# Procedural humanoid (robed figure), floating quest marker that turns gold
# when the NPC's talk step is the current objective, and proximity logic so
# the HUD can offer a TALK button. Data comes from data/game-data.json → npcs.
class_name NPC
extends Node3D

var def: Dictionary = {}
var world: World = null
var marker: MeshInstance3D = null
var marker_ring: MeshInstance3D = null
var body_root: Node3D = null

var near: bool = false
var _t: float = 0.0
var _face_t: float = 0.0


func setup(d: Dictionary, w: World) -> void:
	def = d
	world = w
	_face_t = randf() * TAU
	rotation.y = _face_t
	_build()
	set_process(true)


func npc_id() -> String:
	return String(def.get("id", ""))


func _build() -> void:
	var b: Dictionary = def.get("build", {})
	var c_primary := Color.html(String(b.get("primary", "#4a4a52")))
	var c_secondary := Color.html(String(b.get("secondary", "#241a2a")))
	var c_accent := Color.html(String(b.get("accent", "#ffd76a")))
	var bulk := float(b.get("bulk", 1.0))
	var height := float(b.get("height", 1.0))

	body_root = Node3D.new()
	body_root.name = "body"
	add_child(body_root)

	# robe / torso
	var torso := MeshInstance3D.new()
	var capsule := CapsuleMesh.new()
	capsule.radius = 0.34 * bulk
	capsule.height = 1.15 * height
	torso.mesh = capsule
	torso.material_override = _mat(c_primary, 0.75, 0.05)
	body_root.add_child(torso)
	torso.position = Vector3(0, 0.95 * height, 0)

	# shoulders / mantle
	var mantle := MeshInstance3D.new()
	var mbox := BoxMesh.new()
	mbox.size = Vector3(0.78 * bulk, 0.2, 0.4 * bulk)
	mantle.mesh = mbox
	mantle.material_override = _mat(c_secondary, 0.7, 0.1)
	body_root.add_child(mantle)
	mantle.position = Vector3(0, 1.45 * height, 0)

	# head
	var head := MeshInstance3D.new()
	var hs := SphereMesh.new()
	hs.radius = 0.19 * bulk
	hs.height = 0.38 * bulk
	head.mesh = hs
	head.material_override = _mat(Color.html(String(b.get("skin", "#d8b48c"))), 0.8, 0.0)
	body_root.add_child(head)
	head.position = Vector3(0, 1.72 * height, 0)

	# arms
	for side in [-1.0, 1.0]:
		var arm := MeshInstance3D.new()
		var ac := CapsuleMesh.new()
		ac.radius = 0.09 * bulk
		ac.height = 0.72 * height
		arm.mesh = ac
		arm.material_override = _mat(c_primary, 0.75, 0.05)
		body_root.add_child(arm)
		arm.position = Vector3(side * 0.42 * bulk, 1.12 * height, 0)
		arm.rotation.z = side * 0.18

	# accent sash so the NPC reads as quest-givers
	var sash := MeshInstance3D.new()
	var sbox := BoxMesh.new()
	sbox.size = Vector3(0.14 * bulk, 0.9 * height, 0.05)
	sash.mesh = sbox
	sash.material_override = _mat(c_accent, 0.5, 0.2, true)
	body_root.add_child(sash)
	sash.position = Vector3(0, 1.05 * height, 0.3 * bulk)

	# floating quest marker (gem + ring), bobbed in _process
	marker = MeshInstance3D.new()
	var gem := SphereMesh.new()
	gem.radius = 0.14
	gem.height = 0.28
	marker.mesh = gem
	var mm := StandardMaterial3D.new()
	mm.albedo_color = Color.html(String(b.get("accent", "#ffd76a")))
	mm.emission_enabled = true
	mm.emission = Color.html(String(b.get("accent", "#ffd76a")))
	mm.emission_energy_multiplier = 1.6
	marker.material_override = mm
	add_child(marker)
	marker.position = Vector3(0, 2.45 * height, 0)

	marker_ring = MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.2
	tor.outer_radius = 0.27
	marker_ring.mesh = tor
	var rm := StandardMaterial3D.new()
	rm.albedo_color = Color.html(String(b.get("accent", "#ffd76a")))
	rm.emission_enabled = true
	rm.emission = Color.html(String(b.get("accent", "#ffd76a")))
	rm.emission_energy_multiplier = 1.2
	marker_ring.material_override = rm
	add_child(marker_ring)
	marker_ring.position = Vector3(0, 2.45 * height, 0)
	marker_ring.rotation.x = PI / 2.0


func _mat(c: Color, rough: float, metal: float, emissive: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	if emissive:
		m.emission_enabled = true
		m.emission = c
		m.emission_energy_multiplier = 0.8
	return m


func _process(delta: float) -> void:
	_t += delta

	# gentle idle sway of the body
	if body_root:
		body_root.rotation.z = sin(_t * 1.4) * 0.03
		body_root.position.y = sin(_t * 1.9) * 0.02

	# marker bob + spin
	if marker:
		marker.position.y = 2.45 + sin(_t * 2.2) * 0.1
	if marker_ring:
		marker_ring.position.y = marker.position.y if marker else 2.45
		marker_ring.rotation.z += delta * 1.7

	# gold when this NPC's talk step is the current objective
	var ready := false
	if world and world.quest_log:
		ready = world.quest_log.is_npc_ready(npc_id())
	var col := Color.html("#ffd76a") if ready else Color.html("#9fb4d8")
	if marker and marker.material_override is StandardMaterial3D:
		var mm := marker.material_override as StandardMaterial3D
		mm.albedo_color = col
		mm.emission = col
		mm.emission_energy_multiplier = 1.7 if ready else 0.7
	if marker_ring and marker_ring.material_override is StandardMaterial3D:
		var rm := marker_ring.material_override as StandardMaterial3D
		rm.albedo_color = col
		rm.emission = col
		rm.emission_energy_multiplier = 1.3 if ready else 0.5

	# face the player when they come close
	var p: Hero = world.player if world else null
	if p and is_instance_valid(p):
		var dx := p.global_position.x - global_position.x
		var dz := p.global_position.z - global_position.z
		var d := sqrt(dx * dx + dz * dz)
		if d < 9.0:
			var want := atan2(dx, dz)
			var diff := wrapf(want - rotation.y, -PI, PI)
			rotation.y += diff * minf(1.0, delta * 6.0)
		elif d > 14.0:
			var diff2 := wrapf(_face_t - rotation.y, -PI, PI)
			rotation.y += diff2 * minf(1.0, delta * 3.0)
