# smoke.gd — headless functional test for the Godot build.
# Run: godot --headless --path godot res://tools/smoke.tscn
# Exercises: data load, world build, movement, every ability type,
# enemy AI, boss phases/intro, hero switching, save/load, all 7 modes.
extends Node

var fails: Array = []
var checks: int = 0


func _ready() -> void:
	_run()


func _run() -> void:
	await get_tree().process_frame
	_check(GameData.elements.size() == 15, "15 elements loaded")
	_check(GameData.heroes.size() == 12, "12 heroes loaded")
	_check(GameData.enemies.size() == 30, "30 enemies loaded")
	_check(GameData.bosses.size() == 10, "10 bosses loaded")
	_check(GameData.kingdoms.size() == 8, "8 kingdoms loaded")
	_check(GameData.quests.size() >= 20, "quests loaded")

	# every element has 6 abilities of implemented types
	var known := ["melee", "meleeDash", "projectile", "spread", "beam", "aoe",
		"groundAoe", "dash", "buff", "summon", "turret", "wall", "chain",
		"heal", "clone", "pull", "field", "transform", "shield", "blink",
		"rain", "charge", "meteor"]
	var bad: Array = []
	for el_id in GameData.elements:
		var abs: Dictionary = GameData.abilities_of(el_id)
		_check(abs.size() == 6, "%s has 6 abilities" % el_id)
		for slot in abs:
			var t: String = String((abs[slot] as Dictionary).get("type", ""))
			if not known.has(t):
				bad.append(el_id + "/" + slot + ":" + t)
	_check(bad.is_empty(), "all ability types implemented (%s)" % str(bad))

	# build a world directly (skips the menu)
	var world := World.new()
	get_tree().root.add_child(world)
	world.build("fire", "story")
	await get_tree().process_frame
	await get_tree().process_frame

	_check(world.player != null, "player spawned")
	_check(world.player.abilities != null, "ability executor attached")
	_check(world.rig != null, "camera rig spawned")
	_check(world.enemies.size() >= 10, "enemies spawned (%d)" % world.enemies.size())
	_check(world.structures.size() > 0, "structures spawned")
	_check(get_tree().get_nodes_in_group("cameraRig").size() == 1, "exactly one camera rig")

	var p: Hero = world.player
	var start: Vector3 = p.global_position

	# ---- movement -------------------------------------------------------
	p.move_input = Vector2(0, 1)
	for i in 30:
		await get_tree().physics_frame
	p.move_input = Vector2.ZERO
	var moved: float = p.global_position.distance_to(start)
	_check(moved > 1.0, "joystick moves hero (%.2fm)" % moved)

	# jump
	var y0: float = p.global_position.y
	p.jump()
	var peak: float = y0
	for i in 30:
		await get_tree().physics_frame
		peak = maxf(peak, p.global_position.y)
	_check(peak > y0 + 0.4, "jump leaves ground (+%.2fm)" % (peak - y0))

	# dodge i-frames
	p.stamina = 100
	p.try_dodge()
	_check(p.iframes > 0.3, "dodge grants i-frames (%.2fs)" % p.iframes)

	# ---- animation: procedural limb poses react to state ---------------
	# run cycle swings the legs (amplitude 0.7 rad at full input)
	p.blocking = false
	p.busy_t = 0.0
	p.dash_t = 0.0
	p.move_input = Vector2(0, 1)
	var leg: Node3D = null
	if p.body:
		leg = p.body.get_node_or_null("legL") as Node3D
	var leg_peak := 0.0
	for i in 14:
		await get_tree().physics_frame
		if leg:
			leg_peak = maxf(leg_peak, absf(leg.rotation.x))
	p.move_input = Vector2.ZERO
	_check(leg != null and leg_peak > 0.05, "run cycle swings a leg (peak %.2f rad)" % leg_peak)

	# blocking pulls the guard arm up relative to its relaxed pose
	var arm: Node3D = null
	if p.body:
		arm = p.body.get_node_or_null("armR") as Node3D
	p.blocking = false
	for i in 4:
		await get_tree().physics_frame
	var rest: float = arm.rotation.x if arm else 0.0
	p.blocking = true
	for i in 8:
		await get_tree().physics_frame
	var guard_arm: float = arm.rotation.x if arm else 0.0
	p.blocking = false
	_check(arm != null and guard_arm < rest - 0.05, "blocking raises the guard arm (%.2f -> %.2f)" % [rest, guard_arm])

	# weapon swing arc starts, then decays back to rest
	p.busy_t = 0.0
	p.try_attack()
	_check(p.swing_t > 0.0, "attack plays a weapon swing arc (%.2fs)" % p.swing_t)
	for i in 48:
		await get_tree().physics_frame
	_check(p.swing_t <= 0.0, "swing arc returns to rest")

	# ---- every ability executes ---------------------------------------
	var cast_count: int = 0
	var skipped: Array = []
	for el_id in GameData.elements:
		var abs: Dictionary = GameData.abilities_of(el_id)
		for slot in abs:
			var ab: Dictionary = abs[slot]
			p.element = el_id
			p.mana = 9999
			p.ult_charge = 100
			p.cooldowns = {}
			p.busy_t = 0
			p.blocking = false
			p.alive = true
			if ab.is_empty():
				skipped.append(el_id + "/" + String(slot) + " (empty)")
				continue
			p.abilities_attack(ab, 1.0)
			cast_count += 1
	await get_tree().create_timer(1.5).timeout
	_check(skipped.is_empty(), "no empty ability defs (%s)" % str(skipped.slice(0, 4)))
	_check(cast_count >= 85, "cast count %d/90" % cast_count)

	# projectile system actually spawns something
	p.element = "fire"
	p.mana = 9999
	p.cooldowns = {}
	p.busy_t = 0
	var fireball: Dictionary = GameData.ability("fire", "s1")
	var live_before := _count_projectiles(world)
	p.cooldowns = {}
	p.busy_t = 0
	p.mana = 9999
	p.abilities_attack(fireball, 1.0)
	var live_after := _count_projectiles(world)
	_check(live_after > live_before, "projectile spawned (%d -> %d)" % [live_before, live_after])

	# ---- enemy AI -------------------------------------------------------
	# leftover fields/summons from the 90-cast sweep would keep staggering the
	# test enemy — clear them so the AI gets a fair chance to land a hit
	for c in world.get_children():
		var n := String(c.name)
		if n.begins_with("FX_") or n.begins_with("Field") or n.begins_with("Summon_"):
			c.queue_free()
	await get_tree().process_frame
	var enemy: Enemy = null
	for e in world.enemies:
		if is_instance_valid(e) and e is Enemy and not (e is BossEnemy) and e.alive:
			enemy = e
			break
	_check(enemy != null, "found a test enemy")
	if enemy:
		var ed: Vector3 = enemy.global_position
		p.teleport(ed + Vector3(6, 0.5, 0))
		enemy.state = "idle"
		var d0: float = enemy.global_position.distance_to(p.global_position)
		for i in 60:
			await get_tree().physics_frame
			if enemy.state == "chase" or enemy.state == "windup" or enemy.state == "cast":
				break
		_check(enemy.state in ["chase", "windup", "cast"],
			"enemy aggroes (state=%s, dist %.1f -> %.1f)" % [enemy.state, d0,
				enemy.global_position.distance_to(p.global_position)])
		# enemy damages the player
		var hp0: float = p.hp
		p.iframes = 0
		for i in 240:
			await get_tree().physics_frame
			if p.hp < hp0:
				break
		_check(p.hp < hp0, "enemy damages player (%.0f -> %.0f)" % [hp0, p.hp])

	# ---- hero switching -------------------------------------------------
	var first_id: String = p.hero_id
	var next_id: String = ""
	for h in GameData.heroes:
		var hid: String = String(h.get("id", ""))
		if hid != first_id and Game.is_hero_unlocked(hid):
			next_id = hid
			break
	if next_id == "":
		next_id = String((GameData.heroes[1] as Dictionary).get("id", "nyx"))
		Game.unlock_hero(next_id)
	p.set_hero(next_id)
	_check(p.hero_id == next_id and p.hero_id != first_id,
		"hero switch %s -> %s" % [first_id, p.hero_id])
	_check(p.max_hp > 0 and p.attack > 0, "switched hero has stats (hp %.0f atk %.0f)" % [p.max_hp, p.attack])

	# ---- boss: intro, phases, defeat ------------------------------------
	var boss_pos: Vector3 = p.global_position + Vector3(14, 0, 0)
	boss_pos.y = world.height_at(boss_pos.x, boss_pos.z)
	var boss: BossEnemy = world.spawn_boss("ancientFireDragon", boss_pos)
	_check(boss != null, "boss spawned")
	if boss:
		var b0: Dictionary = {"phase": boss.phase_index, "hp": boss.hp}
		_check((boss.enemy_def.get("phases", []) as Array).size() >= 3, "boss has 3+ phases")
		# walk the hero into the arena to roll the cinematic
		for i in 500:
			await get_tree().physics_frame
			if boss.intro_done:
				break
		_check(boss.intro_done, "boss intro cinematic completed (state=%s)" % boss.state)
		# phase transition: drop below the phase-2 threshold
		boss.hurt(boss.hp - boss.max_hp * 0.45, "physical", p)
		for i in 10:
			await get_tree().process_frame
			if boss.phase_index >= 1:
				break
		_check(boss.phase_index >= 1, "boss phase transition (%d -> %d)" % [0, boss.phase_index])
		# defeat
		boss.hurt(boss.hp * 2, "physical", p)
		await get_tree().physics_frame
		_check(not boss.alive, "boss defeated")

	# ---- save / load -----------------------------------------------------
	Game.add_gold(123)
	Game.save_now()
	var had_save: bool = Game.has_save()
	_check(had_save, "save written")
	Game.state["gold"] = 1
	SaveSys.load_save()
	Game.state = SaveSys.state
	_check(Game.gold() >= 123, "gold persisted across load (%d)" % Game.gold())

	# ---- quests: NPCs, talk / collect / reach / kill / boss steps --------
	# start from a clean quest slate so repeated runs behave identically
	Game.state["quests"] = {}
	Game.state["completedQuests"] = []
	Game.state["mainQuest"] = "q_fire_main_1"
	Game.state["inventory"] = []
	world.quest_log.setup("fire")

	_check(GameData.npcs.size() == 5, "5 quest NPCs in data (%d)" % GameData.npcs.size())
	_check(world.npcs.size() == 1, "fire kingdom spawns its NPC (%d)" % world.npcs.size())
	if not world.npcs.is_empty():
		var npc: NPC = world.npcs[0]
		_check(npc.npc_id() == "ashWardenKorv", "fire NPC id (%s)" % npc.npc_id())
		_check(npc.marker != null, "NPC has a floating quest marker")
	var keep_found := false
	for stn in world.structures:
		if String(stn.name) == "ashenKeep":
			keep_found = true
	_check(keep_found, "structures carry data ids (ashenKeep)")

	var qlog: QuestLog = world.quest_log
	_check(qlog.entries.size() >= 2, "quest log started (%d entries)" % qlog.entries.size())
	_check(qlog.objective_text() != "", "objective text rendered")
	var side: Dictionary = {}
	var main_q: Dictionary = {}
	for e in qlog.entries:
		if String(e["id"]) == "q_fire_side_2":
			side = e
		if String(e["id"]) == "q_fire_main_1":
			main_q = e
	_check(not side.is_empty() and not main_q.is_empty(), "main + side quests active")

	# talk step (the NPC dialogue flow, minus the UI)
	if not side.is_empty():
		_check(qlog.is_npc_ready("ashWardenKorv"), "NPC shows ready before its talk step")
		var advanced: bool = qlog.notify_talk("ashWardenKorv")
		_check(advanced and int(side["step_index"]) == 1,
			"talk step advances (%d)" % int(side["step_index"]))
		_check(not qlog.is_npc_ready("ashWardenKorv"), "NPC no longer ready after talking")

	# collect step: drops must come from real kills
	if not side.is_empty():
		var need := 0
		var steps: Array = side["def"].get("steps", [])
		if int(side["step_index"]) < steps.size():
			need = int((steps[int(side["step_index"])] as Dictionary).get("count", 1))
		var guard := 0
		while guard < 300 and not side["done"] and int(side["step_index"]) == 1:
			qlog.notify_kill("emberImp", false, "common")
			guard += 1
		var bloomed: int = Game.item_count("emberBloom")
		_check(side["done"] or int(side["step_index"]) > 1,
			"collect step completes from kills (%d kills, %d/%d blooms)" % [guard, bloomed, need])

	# kill step on the main quest
	if not main_q.is_empty():
		var guard2 := 0
		while guard2 < 10 and int(main_q["step_index"]) == 0 and not main_q["done"]:
			qlog.notify_kill("emberImp", false, "common")
			guard2 += 1
		_check(int(main_q["step_index"]) >= 1 or main_q["done"],
			"kill step advances (%d)" % int(main_q["step_index"]))

	# reach step: stand on the structure, tick the log
	if not main_q.is_empty() and int(main_q["step_index"]) == 1 and world.player:
		var target_st: Node3D = null
		for stn in world.structures:
			if String(stn.name) == "ashenKeep":
				target_st = stn
		if target_st:
			world.player.teleport(target_st.global_position + Vector3(4, 1, 0))
			for i in 4:
				qlog.tick(1.0)
				await get_tree().process_frame
		_check(int(main_q["step_index"]) >= 2,
			"reach step advances at ashenKeep (%d)" % int(main_q["step_index"]))

	# boss step completes the main quest and chains the campaign
	if not main_q.is_empty() and int(main_q["step_index"]) == 2:
		var gold_before: int = Game.gold()
		qlog.notify_kill("ancientFireDragon", true, "boss")
		_check(main_q["done"], "boss step completes the main quest")
		_check(Game.gold() > gold_before, "quest rewards granted (+%d gold)" % (Game.gold() - gold_before))
		_check(Game.state.get("mainQuest", "") != "q_fire_main_1",
			"campaign chains to next main quest (%s)" % str(Game.state.get("mainQuest", "")))
		_check(not qlog.entries.has(main_q), "completed quest leaves the log")

	# quest progress survives a save/load round-trip
	Game.save_now()
	SaveSys.load_save()
	Game.state = SaveSys.state
	var q_after: Dictionary = Game.state.get("quests", {})
	_check(q_after.has("q_fire_main_1") and bool(q_after["q_fire_main_1"].get("done", false)),
		"quest completion persists across load")
	_check((Game.state.get("completedQuests", []) as Array).has("q_fire_main_1"),
		"completedQuests persists across load")

	# ---- HUD: mobile controls + UI ------------------------------------
	var hud := HUD.new()
	add_child(hud)                       # _ready builds the full touch layout
	await get_tree().process_frame
	await get_tree().process_frame
	var hero: Hero = world.player
	hud.bind(world)
	# wire exactly like main._wire_hud
	hud.joy_moved.connect(func(v: Vector2) -> void: if hero: hero.move_input = v)
	hud.joy_released.connect(func() -> void: if hero: hero.move_input = Vector2.ZERO)
	hud.attack_pressed.connect(func() -> void: if hero: hero.try_attack())
	# the boss test may have left the hero on the floor — put him back to work
	hero.hp = hero.max_hp
	hero.alive = true
	hero.busy_t = 0.0
	hero.blocking = false
	hero.stamina = 100.0
	hero.iframes = 0.0

	_check(hud.joy_knob != null and hud.look_area != null, "HUD builds joystick + look area")
	var root_c := hud.get_node("Root") as Control
	var actions := root_c.get_node("Actions") as Control
	var atk_btn: Button = null
	var btn_count := 0
	for b in actions.get_children():
		if b is Button:
			btn_count += 1
			if b.text == "ATK":
				atk_btn = b as Button
	_check(btn_count >= 9 and atk_btn != null, "9 action buttons laid out (ATK..BLOCK, got %d)" % btn_count)
	var pause_btn: Button = null
	for c in root_c.get_children():
		if c is Button and c.text == "II":
			pause_btn = c as Button
	_check(pause_btn != null, "pause button present")

	# objective label + hint toast
	hud.set_objective("Slay 3 ember imps")
	_check(hud.objective_label != null and hud.objective_label.text == "Slay 3 ember imps",
		"objective label updates")
	hud.set_objective("")
	_check(hud.objective_label != null and not hud.objective_label.visible, "objective label clears")
	hud.hint("Quest accepted", 1.0)
	_check(hud.hint_label != null and hud.hint_label.visible and hud.hint_label.text == "Quest accepted",
		"hint toast shows")

	# TALK button show/hide
	hud.set_talk(true, "TALK")
	_check(hud.talk_btn != null and hud.talk_btn.visible, "TALK button shows beside an NPC")
	hud.set_talk(false)
	_check(hud.talk_btn != null and not hud.talk_btn.visible, "TALK button hides when alone")

	# NPC dialogue panel: open -> continue -> farewell -> hand back
	var dlg_done := [false]
	hud.open_dialogue("Ash Warden Korv", "Fire Kingdom", [
		{"who": "Ash Warden Korv", "text": "The blooms, child — do you have them?"},
		{"who": "Ash Warden Korv", "text": "Good. Bring them to the Keep."},
	], func() -> void: dlg_done[0] = true)
	_check(hud.dlg_panel != null and hud.dlg_panel.visible
		and hud.dlg_line.text.begins_with("The blooms"), "dialogue opens on the first line")
	hud._on_dlg_btn()
	_check(hud.dlg_panel.visible and hud.dlg_line.text.begins_with("Good"),
		"CONTINUE advances to the next line")
	_check(hud.dlg_btn.text == "FAREWELL", "last line shows FAREWELL")
	hud._on_dlg_btn()
	_check(not hud.dlg_panel.visible and dlg_done[0], "dialogue closes and hands back to the game")

	# pause button emits its signal
	var pause_hits := [0]
	hud.pause_pressed.connect(func() -> void: pause_hits[0] += 1)
	pause_btn.pressed.emit()
	_check(pause_hits[0] == 1, "pause button emits pause_pressed")

	# real touch events through the virtual joystick (the mobile control path)
	var jb: Control = hud.joy_base
	var centre: Vector2 = jb.size * 0.5
	var press := InputEventScreenTouch.new()
	press.index = 3
	press.position = centre + Vector2(0, -jb.size.y * 0.4)   # drag past the clamp = full forward
	press.pressed = true
	hud._on_joy_input(press)
	_check(hud._joy_touch == 3 and hud.joy_vec.y > 0.5,
		"touch press engages the joystick (y=%.2f)" % hud.joy_vec.y)
	_check(hero.move_input.y > 0.5, "joystick drives the hero's move input (%.2f)" % hero.move_input.y)
	var drag := InputEventScreenDrag.new()
	drag.index = 3
	drag.position = centre + Vector2(jb.size.x * 0.2, -jb.size.y * 0.2)
	drag.relative = Vector2(jb.size.x * 0.2, -jb.size.y * 0.2)
	hud._on_joy_input(drag)
	_check(hud.joy_vec.x > 0.3, "drag steers the joystick (x=%.2f)" % hud.joy_vec.x)
	var lift := InputEventScreenTouch.new()
	lift.index = 3
	lift.position = drag.position
	lift.pressed = false
	hud._on_joy_input(lift)
	_check(hud._joy_touch == -1 and hud.joy_vec == Vector2.ZERO, "release recenters the joystick")
	_check(hero.move_input == Vector2.ZERO, "release stops the hero")

	# ATK button -> real weapon swing
	hero.busy_t = 0.0
	hero.stamina = 100.0
	atk_btn.pressed.emit()
	_check(hero.swing_t > 0.0, "ATK button triggers a weapon swing (%.2fs)" % hero.swing_t)

	# ---- all 7 modes ------------------------------------------------------
	var modes := ["story", "arena", "dungeon", "challenge", "survival", "bossRush", "training"]
	for m in modes:
		world.queue_free()
		await get_tree().process_frame
		world = World.new()
		get_tree().root.add_child(world)
		world.build("fire", m)
		await get_tree().process_frame
		await get_tree().process_frame
		_check(world.enemies.size() > 0, "mode %s spawns enemies (%d)" % [m, world.enemies.size()])
		world.player = null

	# ---- graphics presets ------------------------------------------------
	world.queue_free()
	await get_tree().process_frame

	# ---- report ------------------------------------------------------------
	var passed: int = checks - fails.size()
	print("")
	print("============================================================")
	print("  %d/%d Godot smoke checks passed" % [passed, checks])
	for f in fails:
		print("  FAILED: " + str(f))
	print("============================================================")
	get_tree().quit(0 if fails.is_empty() else 1)


func _count_projectiles(world: World) -> int:
	var n := 0
	for c in world.get_children():
		if c is Projectile:
			n += 1
	return n


func _check(cond: bool, label: String) -> void:
	checks += 1
	if cond:
		print("  ✓ " + label)
	else:
		fails.append(label)
		print("  ✗ " + label)
