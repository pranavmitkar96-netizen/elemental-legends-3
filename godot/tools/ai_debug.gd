extends Node
func _ready() -> void:
	await _run()

func _run() -> void:
	await get_tree().process_frame
	var world := World.new()
	get_tree().root.add_child(world)
	world.build("fire", "story")
	await get_tree().process_frame
	var p: Hero = world.player
	for i in 60:
		await get_tree().physics_frame
	print("rest: y=", p.global_position.y, " ground=", world.height_at(p.global_position.x, p.global_position.z),
		" onFloor=", p.is_on_floor(), " vel=", p.velocity)
	p.teleport(Vector3(136, world.height_at(136, 134) + 10.0, 134))
	for i in 120:
		await get_tree().physics_frame
	print("drop: y=", p.global_position.y, " ground=", world.height_at(p.global_position.x, p.global_position.z),
		" onFloor=", p.is_on_floor(), " vel=", p.velocity)
	# walk into a slope and confirm the hero stays grounded
	p.teleport(Vector3(0, world.height_at(0, 0) + 2.0, 0))
	p.move_input = Vector2(0, 1)
	for i in 180:
		await get_tree().physics_frame
	p.move_input = Vector2.ZERO
	print("walk: y=", p.global_position.y, " ground=", world.height_at(p.global_position.x, p.global_position.z),
		" onFloor=", p.is_on_floor(), " pos=", p.global_position)
	get_tree().quit(0)
