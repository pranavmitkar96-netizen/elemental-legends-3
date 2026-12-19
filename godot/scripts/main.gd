# main.gd — root scene: menu flow (title → hero select → kingdom/mode →
# settings), the live world, pause/death overlays. Mirrors js/main.js.
extends Node

const HUDScene := preload("res://scripts/ui/hud.gd")

var world: World = null
var hud: HUD = null
var screen_layer: CanvasLayer = null
var current_screen: Control = null
var pause_panel: Control = null
var in_game: bool = false
var paused: bool = false

var pick_kingdom: String = "fire"
var pick_mode: String = "story"
var _look_accum := Vector2.ZERO


var dialogue_active: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_settings_back = show_title
	screen_layer = CanvasLayer.new()
	screen_layer.layer = 10
	add_child(screen_layer)
	Synth.play_music("menu")
	show_title()


# ================================================================ screens
func _clear_screen() -> void:
	if current_screen and is_instance_valid(current_screen):
		current_screen.queue_free()
	current_screen = null


func _screen(root: Control) -> Control:
	_clear_screen()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	screen_layer.add_child(root)
	current_screen = root
	return root


func show_title() -> void:
	in_game = false
	paused = false
	var s := _screen(_backdrop())

	var v := UIKit.vbox(14)
	v.set_anchors_preset(Control.PRESET_CENTER)
	v.position = Vector2(-240, -190)
	v.custom_minimum_size = Vector2(480, 0)
	s.add_child(v)

	var t1 := UIKit.title("ELEMENTAL LEGENDS", 46)
	t1.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t1)
	var t2 := UIKit.label("RISE OF THE GODS", 22, UIKit.DIM)
	t2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t2)
	v.add_child(HSeparator.new())

	v.add_child(UIKit.button("CONTINUE", _on_continue, Vector2(380, 56), true))
	v.add_child(UIKit.button("NEW GAME", func() -> void: show_hero_select(), Vector2(380, 56)))
	v.add_child(UIKit.button("SETTINGS", func() -> void: show_settings(), Vector2(380, 56)))

	var meta: Dictionary = GameData.meta
	var counts: Dictionary = meta.get("counts", {})
	v.add_child(UIKit.label(
		"%d elements · %d heroes · %d enemies · %d bosses · %d kingdoms" % [
			counts.get("elements", 15), counts.get("heroes", 12),
			counts.get("enemies", 30), counts.get("bosses", 10),
			counts.get("kingdoms", 8)], 13, UIKit.DIM))


func show_hero_select() -> void:
	var s := _screen(_backdrop())
	var title := UIKit.title("CHOOSE YOUR HERO", 32)
	title.set_anchors_preset(Control.PRESET_CENTER_TOP)
	title.position = Vector2(-300, 28)
	title.custom_minimum_size = Vector2(600, 0)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	s.add_child(title)

	var scroll := UIKit.scroll()
	scroll.set_anchors_preset(Control.PRESET_FULL_RECT)
	scroll.position = Vector2(40, 96)
	scroll.size = Vector2(-80, -180)
	s.add_child(scroll)

	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	scroll.add_child(grid)

	for h in GameData.heroes:
		var id: String = h.get("id", "")
		var unlocked: bool = Game.is_hero_unlocked(id)
		var card := _hero_card(h, unlocked)
		grid.add_child(card)

	var back := UIKit.button("BACK", func() -> void: show_title(), Vector2(200, 50))
	back.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	back.position = Vector2(40, -76)
	s.add_child(back)
	var next := UIKit.button("CHOOSE KINGDOM  ▶", func() -> void: show_kingdom_select(), Vector2(300, 54), true)
	next.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	next.position = Vector2(-340, -80)
	s.add_child(next)


func _hero_card(h: Dictionary, unlocked: bool) -> Control:
	var id: String = h.get("id", "")
	var el: Dictionary = GameData.element(h.get("element", "fire"))
	var col := Color.html(String(el.get("color", "#ffffff")))
	if not unlocked:
		col = Color(0.4, 0.42, 0.48)

	var card := UIKit.panel(Vector2(250, 190))
	card.mouse_filter = Control.MOUSE_FILTER_STOP

	var v := UIKit.vbox(4)
	card.add_child(v)

	var glyph := UIKit.label(String(h.get("glyph", "⚔")) + "  " + String(h.get("name", "?")), 21, col)
	v.add_child(glyph)
	v.add_child(UIKit.label(String(h.get("title", "")), 13, UIKit.DIM))
	v.add_child(UIKit.label(String(h.get("role", "")), 13, UIKit.TEXT))

	var stats: Dictionary = h.get("stats", {})
	v.add_child(UIKit.label("HP %d   ATK %d   DEF %d   CRIT %d%%" % [
		int(stats.get("hp", 0)), int(stats.get("atk", 0)),
		int(stats.get("def", 0)), int(stats.get("crit", 0) * 100)], 12, UIKit.DIM))

	if unlocked:
		var b := UIKit.button("SELECT", _select_hero.bind(id), Vector2(220, 42), Game.hero_id() == id)
		v.add_child(b)
	else:
		var lvl: int = int(h.get("unlock", {}).get("level", 99))
		v.add_child(UIKit.button("LOCKED · LVL %d" % lvl, func() -> void: {}, Vector2(220, 42)))
		(v.get_child(v.get_child_count() - 1) as Button).disabled = true
	return card


func show_kingdom_select() -> void:
	var s := _screen(_backdrop())
	var title := UIKit.title("CHOOSE YOUR KINGDOM", 32)
	title.set_anchors_preset(Control.PRESET_CENTER_TOP)
	title.position = Vector2(-300, 24)
	title.custom_minimum_size = Vector2(600, 0)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	s.add_child(title)

	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	grid.set_anchors_preset(Control.PRESET_FULL_RECT)
	grid.position = Vector2(50, 92)
	grid.size = Vector2(-100, -260)
	s.add_child(grid)

	var unlocked_k: Array = Game.unlocked_kingdoms()
	for kid in GameData.kingdom_order:
		var kd: Dictionary = GameData.kingdom(kid)
		if kd.is_empty():
			continue
		var open: bool = unlocked_k.has(kid)
		var pal: Dictionary = kd.get("palette", {})
		var col := Color.html(String(pal.get("accent", "#f5d67b")))
		if not open:
			col = Color(0.4, 0.42, 0.48)
		var card := UIKit.panel(Vector2(250, 150))
		var v := UIKit.vbox(4)
		card.add_child(v)
		v.add_child(UIKit.label(String(kd.get("name", kid)), 17, col))
		v.add_child(UIKit.label(String(kd.get("tagline", "")), 12, UIKit.DIM))
		v.add_child(UIKit.label(String(kd.get("desc", "")).substr(0, 90) + "…", 11, UIKit.TEXT))
		if open:
			var b := UIKit.button("ENTER", _enter_kingdom.bind(kid), Vector2(210, 40))
			v.add_child(b)
		else:
			var lock := UIKit.button("LOCKED", func() -> void: {}, Vector2(210, 40))
			lock.disabled = true
			v.add_child(lock)
		grid.add_child(card)

	var back := UIKit.button("◀ BACK", func() -> void: show_hero_select(), Vector2(200, 50))
	back.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	back.position = Vector2(40, -76)
	s.add_child(back)


func show_mode_select() -> void:
	var s := _screen(_backdrop())
	var title := UIKit.title("SELECT GAME MODE", 32)
	title.set_anchors_preset(Control.PRESET_CENTER_TOP)
	title.position = Vector2(-300, 30)
	title.custom_minimum_size = Vector2(600, 0)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	s.add_child(title)

	var v := UIKit.vbox(10)
	v.set_anchors_preset(Control.PRESET_CENTER)
	v.position = Vector2(-230, -170)
	v.custom_minimum_size = Vector2(460, 0)
	s.add_child(v)

	var modes := [
		["STORY", "story", "Explore the kingdom, fight through enemies, defeat the guardian boss."],
		["ARENA", "arena", "Endless combat waves — how long can you survive?"],
		["DUNGEON", "dungeon", "Clear wave after wave in a sealed dungeon."],
		["CHALLENGE", "challenge", "Tougher, faster waves with elite enemies."],
		["SURVIVAL", "survival", "No healing between waves. Last as long as you can."],
		["BOSS RUSH", "bossRush", "Fight the bosses back to back."],
		["TRAINING", "training", "Passive dummies to practice your full kit."],
	]
	for m in modes:
		var b := UIKit.button("%s — %s" % [m[0], m[2]], _pick_mode.bind(String(m[1])), Vector2(460, 50), String(m[1]) == "story")
		v.add_child(b)

	var back := UIKit.button("◀ BACK", func() -> void: show_kingdom_select(), Vector2(200, 50))
	back.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	back.position = Vector2(40, -76)
	s.add_child(back)


func show_settings() -> void:
	_settings_back = _settings_return
	var s := _screen(_backdrop())
	var title := UIKit.title("SETTINGS", 34)
	title.set_anchors_preset(Control.PRESET_CENTER_TOP)
	title.position = Vector2(-300, 40)
	title.custom_minimum_size = Vector2(600, 0)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	s.add_child(title)

	var v := UIKit.vbox(12)
	v.set_anchors_preset(Control.PRESET_CENTER)
	v.position = Vector2(-220, -140)
	v.custom_minimum_size = Vector2(440, 0)
	s.add_child(v)

	var settings: Dictionary = SaveSys.load_settings({})
	var preset: String = String(settings.get("preset", "medium"))
	v.add_child(UIKit.label("GRAPHICS PRESET", 15, UIKit.GOLD))
	var preset_row := UIKit.hbox(8)
	v.add_child(preset_row)
	for p in ["low", "medium", "high", "ultra"]:
		var b := UIKit.button(p.to_upper(), _set_preset.bind(p, preset), Vector2(100, 44), preset == p)
		preset_row.add_child(b)

	v.add_child(UIKit.label("MASTER VOLUME  %d%%" % int(float(settings.get("volume", 0.8)) * 100), 15, UIKit.GOLD))
	var vol_row := UIKit.hbox(8)
	v.add_child(vol_row)
	for d in [-0.2, -0.1, 0.1, 0.2]:
		var b2 := UIKit.button("%+d%%" % int(d * 100), _nudge_volume.bind(d), Vector2(100, 44))
		vol_row.add_child(b2)

	var inv := bool(settings.get("invertY", false))
	v.add_child(UIKit.button("INVERT CAMERA Y: %s" % ("ON" if inv else "OFF"), _toggle_invert, Vector2(300, 46)))

	v.add_child(UIKit.button("RESET SAVE", _reset_save, Vector2(300, 46)))

	var back := UIKit.button("◀ BACK", _settings_back, Vector2(200, 50))
	back.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	back.position = Vector2(40, -76)
	s.add_child(back)


# ------------------------------------------------------- settings actions
var _settings_back: Callable


func _settings_return() -> void:
	if in_game:
		get_tree().paused = false
		paused = false
		if pause_panel:
			pause_panel.visible = false
		# the world is still alive — just drop back into it
		_clear_screen()
		if hud:
			hud.visible = true
	else:
		show_title()


func _on_continue() -> void:
	if Game.has_save():
		show_kingdom_select()
	else:
		show_hero_select()


func _select_hero(id: String) -> void:
	Game.select_hero(id)
	show_kingdom_select()


func _enter_kingdom(kid: String) -> void:
	pick_kingdom = kid
	show_mode_select()


func _pick_mode(m: String) -> void:
	pick_mode = m
	start_run()


func _set_preset(p: String, _current: String) -> void:
	var settings: Dictionary = SaveSys.load_settings({})
	settings["preset"] = p
	SaveSys.save_settings(settings)
	show_settings()


func _nudge_volume(d: float) -> void:
	var settings: Dictionary = SaveSys.load_settings({})
	var nv: float = clampf(float(settings.get("volume", 0.8)) + d, 0.0, 1.0)
	settings["volume"] = nv
	SaveSys.save_settings(settings)
	Synth.set_volumes(nv, nv)
	show_settings()


func _toggle_invert() -> void:
	var settings: Dictionary = SaveSys.load_settings({})
	settings["invertY"] = not bool(settings.get("invertY", false))
	SaveSys.save_settings(settings)
	show_settings()


func _reset_save() -> void:
	SaveSys.wipe()
	Game.state = SaveSys.state
	show_title()


func _backdrop() -> Control:
	var root := Control.new()
	var bg := ColorRect.new()
	bg.color = Color(0.03, 0.035, 0.06)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(bg)
	# subtle vignette-ish gradient band
	var band := ColorRect.new()
	band.color = Color(0.09, 0.07, 0.16, 0.55)
	band.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	band.custom_minimum_size = Vector2(0, 240)
	band.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(band)
	return root


# ============================================================== gameplay
func start_run() -> void:
	_clear_screen()
	if world and is_instance_valid(world):
		world.queue_free()
	world = World.new()
	world.name = "World"
	add_child(world)
	world.build(pick_kingdom, pick_mode)

	Game.mode = pick_mode
	Game.kingdom = pick_kingdom
	Game.running = true
	in_game = true
	paused = false

	hud = HUDScene.new()
	hud.name = "HUD"
	add_child(hud)
	hud.bind(world)
	_wire_hud()

	Synth.play_music("battle")
	hint("Defeat everything in your path", 3.0)
	save_settings_preset()


func save_settings_preset() -> void:
	pass


func hint(text: String, seconds: float = 2.0) -> void:
	if hud and is_instance_valid(hud):
		hud.hint(text, seconds)


func _wire_hud() -> void:
	if hud == null or world == null:
		return
	var p: Hero = world.player
	hud.joy_moved.connect(func(v: Vector2) -> void:
		if p: p.move_input = v)
	hud.joy_released.connect(func() -> void:
		if p: p.move_input = Vector2.ZERO)
	hud.look_dragged.connect(_on_look)
	hud.attack_pressed.connect(func() -> void: if p: p.try_attack())
	hud.heavy_pressed.connect(func() -> void: if p: p.try_heavy())
	hud.skill_pressed.connect(func(slot: int) -> void: if p: p.try_skill(slot))
	hud.ultimate_pressed.connect(func() -> void: if p: p.try_ultimate())
	hud.dodge_pressed.connect(func() -> void: if p: p.try_dodge())
	hud.jump_pressed.connect(func() -> void: if p: p.jump())
	hud.block_changed.connect(func(on: bool) -> void: if p: p.toggle_block(on))
	hud.pause_pressed.connect(toggle_pause)
	hud.talk_pressed.connect(_try_talk)
	if not p.died.is_connected(_on_hero_died):
		p.died.connect(_on_hero_died)
	# quest log → HUD objective + toasts
	if world.quest_log:
		world.quest_log.objective_changed.connect(func(text: String) -> void:
			if hud:
				hud.set_objective(text))
		world.quest_log.notice.connect(func(text: String) -> void: hint(text, 2.4))
		hud.set_objective(world.quest_log.objective_text())
	# NPC proximity → TALK button
	world.talk_target_changed.connect(_on_talk_target)


func _on_talk_target(npc) -> void:
	if hud == null:
		return
	if npc == null:
		hud.set_talk(false)
		return
	var ready := world != null and world.quest_log != null \
		and world.quest_log.is_npc_ready(npc.npc_id())
	hud.set_talk(true, "TALK")
	var who := String(npc.def.get("name", "Stranger"))
	hint(("💬 " if ready else "👋 ") + who + (" has something for you" if ready else " — greet them"), 1.6)


## open the conversation with the NPC the player is standing next to
func _try_talk() -> void:
	if dialogue_active or world == null or world.near_npc == null:
		return
	if not (world.near_npc is NPC):
		return
	var npc: NPC = world.near_npc
	var def: Dictionary = npc.def
	var qid := String(def.get("quest", ""))
	var stage := "idle"
	var found := false
	if world.quest_log:
		for e in world.quest_log.entries:
			if String(e["id"]) != qid or e["done"]:
				continue
			found = true
			var talk_idx := -1
			var steps: Array = e["def"].get("steps", [])
			for i in range(steps.size()):
				var st: Dictionary = steps[i]
				if String(st.get("type", "")) == "talk" and String(st.get("target", "")) == npc.npc_id():
					talk_idx = i
					break
			if talk_idx < 0:
				stage = "idle"
			elif int(e["step_index"]) > talk_idx:
				stage = "done"
			elif int(e["step_index"]) == talk_idx:
				stage = "ready"
			else:
				stage = "open"
			break
	if not found:
		var done_list: Array = Game.state.get("completedQuests", [])
		stage = "done" if done_list.has(qid) else "idle"
	var dl: Dictionary = def.get("dialogue", {})
	var lines: Array = dl.get(stage, dl.get("idle", []))
	if lines.is_empty():
		return
	dialogue_active = true
	get_tree().paused = true
	Synth.play("menu", -4.0)
	var npc_id := npc.npc_id()
	hud.open_dialogue(String(def.get("name", "")), String(def.get("title", "")), lines,
		func() -> void: _close_dialogue(npc_id))


func _close_dialogue(npc_id: String) -> void:
	dialogue_active = false
	get_tree().paused = false
	Synth.play("menu", -8.0)
	if world and world.quest_log:
		world.quest_log.notify_talk(npc_id)


func _on_look(dx: float, dy: float) -> void:
	if world and world.rig:
		world.rig.apply_look(dx, dy)


func _on_hero_died() -> void:
	Game.add_stat("deaths")
	Game.running = false
	_show_death()


func _show_death() -> void:
	if hud == null:
		return
	var p := hud.dead_panel
	p.visible = true
	for c in p.get_children():
		c.queue_free()
	var v := UIKit.vbox(10)
	p.add_child(v)
	v.add_child(UIKit.title("YOU FELL", 34))
	v.add_child(UIKit.label("Gold %d · XP %d · Level %d" % [Game.gold(), Game.xp(), Game.hero_level()], 15, UIKit.DIM))
	var stats: Dictionary = Game.state.get("stats", {})
	v.add_child(UIKit.label("Kills %d · Damage %d · Deaths %d" % [
		stats.get("kills", 0), stats.get("damage", 0), stats.get("deaths", 0)], 14, UIKit.DIM))
	v.add_child(UIKit.button("RETRY", func() -> void: start_run(), Vector2(300, 52), true))
	v.add_child(UIKit.button("MAIN MENU", func() -> void: teardown_to_menu(), Vector2(300, 52)))


func toggle_pause() -> void:
	if not in_game:
		return
	paused = not paused
	get_tree().paused = paused
	if paused:
		_show_pause()
	else:
		_hide_pause()


func _show_pause() -> void:
	if pause_panel == null:
		pause_panel = UIKit.panel(Vector2(420, 360))
		pause_panel.set_anchors_preset(Control.PRESET_CENTER)
		screen_layer.add_child(pause_panel)
		var v := UIKit.vbox(10)
		pause_panel.add_child(v)
		v.add_child(UIKit.title("PAUSED", 30))
		v.add_child(UIKit.button("RESUME", func() -> void: toggle_pause(), Vector2(340, 52), true))
		v.add_child(UIKit.button("SETTINGS", func() -> void: show_settings()))
		v.add_child(UIKit.button("MAIN MENU", func() -> void: teardown_to_menu()))
	pause_panel.visible = true


func _hide_pause() -> void:
	if pause_panel:
		pause_panel.visible = false


func teardown_to_menu() -> void:
	get_tree().paused = false
	paused = false
	in_game = false
	Game.running = false
	if hud and is_instance_valid(hud):
		hud.queue_free()
	hud = null
	if world and is_instance_valid(world):
		world.queue_free()
	world = null
	Synth.play_music("menu")
	show_title()


# ============================================================ desktop keys
func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel") and in_game:
		toggle_pause()
		return
	if not in_game or world == null or world.player == null:
		return
	var p: Hero = world.player
	if event is InputEventKey:
		var k := event as InputEventKey
		if k.pressed and not k.echo:
			match k.keycode:
				KEY_E: _try_talk()
				KEY_SPACE: p.jump()
				KEY_SHIFT: p.try_dodge()
				KEY_F: p.try_attack()
				KEY_G: p.try_heavy()
				KEY_R: p.try_skill(1)
				KEY_T: p.try_skill(2)
				KEY_Y: p.try_skill(3)
				KEY_U: p.try_ultimate()
				KEY_Q: p.toggle_block(true)
		elif not k.pressed and k.keycode == KEY_Q:
			p.toggle_block(false)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if mm.button_mask & MOUSE_BUTTON_MASK_RIGHT:
			world.rig.apply_look(mm.relative.x, mm.relative.y)
	elif event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT and world.rig:
			world.rig.zoom(-mb.factor if mb.factor != 0.0 else -1.0)
