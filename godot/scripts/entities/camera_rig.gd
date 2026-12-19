# camera_rg.gd — third-person follow camera with touch look, soft collision
# and boss-intro cinematics (mirrors js camera rig).
class_name CameraRig
extends Node3D

var yaw: float = 0.6
var pitch: float = -0.22
var dist: float = 7.6
var target: Node3D = null
var look_at_point := Vector3.ZERO
var cam: Camera3D = null
var sensitivity: float = 0.005

var _cinematic: Dictionary = {}
var _shake: float = 0.0
var _shake_decay: float = 3.4
var _base_dist: float = 7.6


func _ready() -> void:
	add_to_group("cameraRig")
	cam = Camera3D.new()
	cam.current = true
	cam.fov = 62.0
	cam.near = 0.12
	cam.far = 900.0
	add_child(cam)


func set_target(t: Node3D) -> void:
	target = t
	if t:
		global_position = t.global_position


func apply_look(dx: float, dy: float) -> void:
	if not _cinematic.is_empty():
		return
	yaw -= dx * sensitivity
	pitch = clampf(pitch - dy * sensitivity, -1.0, 0.45)


func zoom(delta_scroll: float) -> void:
	_base_dist = clampf(_base_dist + delta_scroll * 0.8, 3.5, 14.0)


func shake(amount: float, decay: float = 3.4) -> void:
	_shake = maxf(_shake, amount)
	_shake_decay = decay


## boss intro: orbit the focus point for `duration` seconds, then hand back
func play_cinematic(kind: String, focus: Vector3, duration: float, on_done: Callable = Callable()) -> void:
	# hand off any running cinematic so its callback still fires
	if not _cinematic.is_empty():
		var prev: Callable = _cinematic.get("onDone", Callable())
		_cinematic = {}
		if prev.is_valid():
			prev.call()
	_cinematic = {
		"kind": kind, "focus": focus, "t": 0.0,
		"duration": maxf(0.5, duration), "onDone": on_done,
	}


func _process(delta: float) -> void:
	if _shake > 0.0:
		_shake = maxf(0.0, _shake - _shake_decay * delta)

	if not _cinematic.is_empty():
		_update_cinematic(delta)
		return

	if target == null or not is_instance_valid(target):
		return

	var focus: Vector3 = target.global_position + Vector3(0, 1.55, 0)
	look_at_point = look_at_point.lerp(focus, minf(1.0, 9.0 * delta))
	dist = lerpf(dist, _base_dist, minf(1.0, 6.0 * delta))

	var offset := _sphere(yaw, pitch, dist)
	var desired: Vector3 = look_at_point + offset
	# keep the camera above the ground
	var ground := _ground_height(desired)
	if desired.y < ground + 0.5:
		desired.y = ground + 0.5

	global_position = global_position.lerp(desired, minf(1.0, 12.0 * delta))
	if _shake > 0.0:
		var s := _shake * _shake * 0.35
		global_position += Vector3(
			sin(Time.get_ticks_msec() * 0.061) * s,
			sin(Time.get_ticks_msec() * 0.083 + 1.7) * s,
			sin(Time.get_ticks_msec() * 0.071 + 3.1) * s)
	cam.look_at_from_position(cam.global_position, look_at_point, Vector3.UP)


func _update_cinematic(delta: float) -> void:
	_cinematic["t"] = float(_cinematic["t"]) + delta
	var t: float = clampf(float(_cinematic["t"]) / float(_cinematic["duration"]), 0.0, 1.0)
	var e := t * t * (3.0 - 2.0 * t)          # smoothstep
	var focus: Vector3 = _cinematic["focus"]
	look_at_point = focus
	var kind: String = _cinematic["kind"]
	var a: float
	var d := 9.0
	if kind == "fastOrbit":
		a = e * TAU * 2.0
		d = 8.0
	elif kind == "push":
		a = 0.6
		d = lerpf(16.0, 6.5, e)
	elif kind == "low":
		a = e * PI * 0.6
		d = 9.0
	else: # orbit
		a = e * PI * 1.6
		d = 10.0
	var offset := Vector3(sin(a) * d, lerpf(3.2, 1.6, e) if kind != "push" else 1.4, cos(a) * d)
	global_position = focus + offset
	cam.look_at_from_position(global_position, focus, Vector3.UP)
	if t >= 1.0:
		var cb: Callable = _cinematic["onDone"]
		_cinematic = {}
		if cb.is_valid():
			cb.call()


func _sphere(y: float, p: float, d: float) -> Vector3:
	return Vector3(sin(y) * cos(p), -sin(p), cos(y) * cos(p)) * d


func _ground_height(pos: Vector3) -> float:
	var world := get_tree().current_scene
	if world and world.has_method("ground_height"):
		return float(world.ground_height(pos.x, pos.z))
	return 0.0
