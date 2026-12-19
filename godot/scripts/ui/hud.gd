# hud.gd — in-game touch HUD: virtual joystick, look area, action buttons,
# hero bars, boss bar, wave/mode readout, pause + hint toasts.
# Everything is built in code so the layout adapts to any aspect ratio.
class_name HUD
extends CanvasLayer

signal joy_moved(v: Vector2)          # -1..1, y+ = forward
signal joy_released()
signal look_dragged(dx: float, dy: float)
signal attack_pressed()
signal heavy_pressed()
signal skill_pressed(slot: int)
signal ultimate_pressed()
signal dodge_pressed()
signal jump_pressed()
signal block_changed(on: bool)
signal pause_pressed()
signal talk_pressed()

var world: World = null
var hero: Hero = null

var joy_base: Control = null
var joy_knob: Control = null
var joy_vec := Vector2.ZERO
var _joy_touch: int = -1
var _joy_origin := Vector2.ZERO

var look_area: Control = null
var _look_touch: int = -1
var _look_last := Vector2.ZERO

var hp_bar: ProgressBar = null
var mp_bar: ProgressBar = null
var st_bar: ProgressBar = null
var ult_bar: ProgressBar = null
var hp_text: Label = null
var xp_label: Label = null
var gold_label: Label = null
var mode_label: Label = null
var wave_label: Label = null
var hint_label: Label = null
var objective_label: Label = null
var talk_btn: Button = null
var dlg_panel: Control = null
var dlg_name: Label = null
var dlg_line: Label = null
var dlg_btn: Button = null
var _dlg_lines: Array = []
var _dlg_i: int = 0
var _dlg_title: String = ""
var _dlg_done: Callable = Callable()
var boss_panel: Control = null
var boss_name: Label = null
var boss_bar: ProgressBar = null
var boss_phase: Label = null
var cd_labels: Dictionary = {}
var dead_panel: Control = null
var _hint_t: float = 0.0
var _layout := Vector2(-1, -1)

var BTN := 64.0          # action button size (dp)


func _ready() -> void:
	layer = 5
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build()


func _build() -> void:
	var root := Control.new()
	root.name = "Root"
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	# ---------------------------------------------------------- look area
	look_area = Control.new()
	look_area.name = "LookArea"
	look_area.set_anchors_preset(Control.PRESET_FULL_RECT)
	look_area.mouse_filter = Control.MOUSE_FILTER_STOP
	look_area.gui_input.connect(_on_look_input)
	root.add_child(look_area)

	_build_bars(root)
	_build_joystick(root)
	_build_buttons(root)
	_build_boss_bar(root)
	_build_labels(root)


# ------------------------------------------------------------------ bars
func _build_bars(root: Control) -> void:
	var top := UIKit.vbox(4)
	top.position = Vector2(16, 12)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(top)

	xp_label = UIKit.label("Lv 1  ·  Kael", 15, UIKit.GOLD)
	top.add_child(xp_label)

	hp_bar = UIKit.bar(100, 100, Color(0.9, 0.25, 0.3), Vector2(300, 18))
	top.add_child(hp_bar)
	hp_text = UIKit.label("100 / 100", 12, UIKit.TEXT)
	top.add_child(hp_text)

	mp_bar = UIKit.bar(100, 100, Color(0.3, 0.55, 1.0), Vector2(240, 11))
	top.add_child(mp_bar)
	st_bar = UIKit.bar(100, 100, Color(0.35, 0.85, 0.5), Vector2(240, 9))
	top.add_child(st_bar)

	var ult_row := UIKit.hbox(6)
	ult_row.add_child(UIKit.label("ULT", 12, UIKit.DIM))
	ult_bar = UIKit.bar(0, 100, Color(1.0, 0.8, 0.3), Vector2(200, 10))
	ult_row.add_child(ult_bar)
	top.add_child(ult_row)

	# top-right stats
	var tr := UIKit.vbox(2)
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(tr)
	gold_label = UIKit.label("◈ 0", 15, UIKit.GOLD)
	gold_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	tr.add_child(gold_label)
	mode_label = UIKit.label("STORY", 13, UIKit.DIM)
	mode_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	tr.add_child(mode_label)
	wave_label = UIKit.label("", 13, UIKit.DIM)
	wave_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	tr.add_child(wave_label)
	# anchor right
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.position = Vector2(-320, 12)
	tr.custom_minimum_size = Vector2(300, 0)
	for c in tr.get_children():
		(c as Control).size_flags_horizontal = Control.SIZE_SHRINK_END

	# pause button
	var pause := UIKit.button("II", func() -> void: pause_pressed.emit(), Vector2(56, 48))
	pause.position = Vector2(16, 12)
	root.add_child(pause)


# -------------------------------------------------------------- joystick
func _build_joystick(root: Control) -> void:
	joy_base = Control.new()
	joy_base.name = "Joystick"
	joy_base.custom_minimum_size = Vector2(190, 190)
	joy_base.mouse_filter = Control.MOUSE_FILTER_STOP
	joy_base.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	joy_base.position = Vector2(24, -230)
	joy_base.gui_input.connect(_on_joy_input)
	root.add_child(joy_base)

	var bg := PanelContainer.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb := UIKit.style_box(Color(0.05, 0.06, 0.1, 0.4), Color(1, 1, 1, 0.18), 95, 2)
	# round it fully
	sb.set_border_width_all(2)
	bg.add_theme_stylebox_override("panel", sb)
	joy_base.add_child(bg)

	joy_knob = Control.new()
	joy_knob.custom_minimum_size = Vector2(78, 78)
	joy_knob.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var knob := PanelContainer.new()
	knob.set_anchors_preset(Control.PRESET_FULL_RECT)
	knob.add_theme_stylebox_override("panel", UIKit.style_box(Color(1, 0.85, 0.45, 0.85), Color(1, 1, 1, 0.5), 40, 2))
	joy_knob.add_child(knob)
	joy_base.add_child(joy_knob)
	_joy_recenter()


func _joy_recenter() -> void:
	if joy_knob and joy_base:
		joy_knob.position = (joy_base.size - joy_knob.size) * 0.5


func _on_joy_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		var t := event as InputEventScreenTouch
		if t.pressed and _joy_touch == -1:
			_joy_touch = t.index
			_joy_origin = t.position
			_update_joy(t.position)
		elif not t.pressed and t.index == _joy_touch:
			_joy_touch = -1
			joy_vec = Vector2.ZERO
			_joy_recenter()
			joy_released.emit()
	elif event is InputEventScreenDrag and (event as InputEventScreenDrag).index == _joy_touch:
		_update_joy((event as InputEventScreenDrag).position)


func _update_joy(p: Vector2) -> void:
	var centre := joy_base.size * 0.5
	var d := p - centre
	var max_r := joy_base.size.x * 0.36
	if d.length() > max_r:
		d = d.normalized() * max_r
	joy_vec = Vector2(d.x / max_r, -d.y / max_r)   # y+ = forward (screen up)
	if joy_knob:
		joy_knob.position = centre + d - joy_knob.size * 0.5
	joy_moved.emit(joy_vec)


# ----------------------------------------------------------- look (drag)
func _on_look_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		var t := event as InputEventScreenTouch
		if t.pressed and _look_touch == -1:
			_look_touch = t.index
			_look_last = t.position
		elif not t.pressed and t.index == _look_touch:
			_look_touch = -1
	elif event is InputEventScreenDrag:
		var dr := event as InputEventScreenDrag
		if dr.index == _look_touch:
			look_dragged.emit(dr.relative.x, dr.relative.y)


# --------------------------------------------------------------- buttons
func _build_buttons(root: Control) -> void:
	var col := Control.new()
	col.name = "Actions"
	col.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(col)

	var buttons: Array = []
	# (label, signal, slot, colour)
	buttons.append(["ATK", "attack", 0, Color(0.95, 0.6, 0.25)])
	buttons.append(["HEAVY", "heavy", 0, Color(0.9, 0.4, 0.3)])
	buttons.append(["S1", "skill1", 1, Color(0.35, 0.6, 1.0)])
	buttons.append(["S2", "skill2", 2, Color(0.5, 0.85, 0.9)])
	buttons.append(["S3", "skill3", 3, Color(0.8, 0.5, 1.0)])
	buttons.append(["ULT", "ult", 0, Color(1.0, 0.82, 0.3)])
	buttons.append(["DODGE", "dodge", 0, Color(0.6, 0.9, 0.6)])
	buttons.append(["JUMP", "jump", 0, Color(0.8, 0.8, 0.85)])
	buttons.append(["BLOCK", "block", 0, Color(0.7, 0.75, 0.85)])

	# arc layout bottom-right: big attack at the corner, others around it
	var origin := Vector2(-36, -36)   # bottom-right corner offset
	var placed: Array = []
	for i in range(buttons.size()):
		var spec: Array = buttons[i]
		var b := _action_button(String(spec[0]), spec[3], spec[1], int(spec[2]))
		col.add_child(b)
		placed.append(b)

	# manual arc positions (relative to bottom-right of col)
	var pts := [
		Vector2(-110, -110),   # attack (innermost, thumb-reachable)
		Vector2(-190, -60),    # heavy
		Vector2(-110, -190),   # s1
		Vector2(-30, -190),    # s2
		Vector2(50, -140),     # s3
		Vector2(-280, -140),   # ult
		Vector2(-200, -215),   # dodge
		Vector2(-110, -285),   # jump
		Vector2(-20, -275),    # block
	]
	for i in range(placed.size()):
		var b: Control = placed[i]
		var p: Vector2 = pts[i] if i < pts.size() else Vector2(-100 - 80 * i, -100)
		# p is given as offset from bottom-right (negative = inward)
		b.position = Vector2(col.size.x + p.x - BTN, col.size.y + p.y - BTN)
	# col needs a size to resolve positions — size it to the viewport
	col.size = get_viewport().get_visible_rect().size


func _action_button(text: String, tint: Color, signal_name: String, slot: int) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(BTN, BTN)
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	var sb := UIKit.style_box(Color(tint.r, tint.g, tint.b, 0.34), Color(tint.r, tint.g, tint.b, 0.9), int(BTN * 0.5), 2)
	b.add_theme_stylebox_override("normal", sb)
	b.add_theme_stylebox_override("hover", sb)
	b.add_theme_stylebox_override("pressed", UIKit.style_box(Color(tint.r, tint.g, tint.b, 0.6), Color(1, 1, 1, 0.9), int(BTN * 0.5), 2))
	b.add_theme_color_override("font_color", Color.WHITE)
	b.add_theme_font_size_override("font_size", 13)
	match signal_name:
		"attack":
			b.pressed.connect(func() -> void: attack_pressed.emit())
		"heavy":
			b.pressed.connect(func() -> void: heavy_pressed.emit())
		"skill1":
			b.pressed.connect(func() -> void: skill_pressed.emit(1))
		"skill2":
			b.pressed.connect(func() -> void: skill_pressed.emit(2))
		"skill3":
			b.pressed.connect(func() -> void: skill_pressed.emit(3))
		"ult":
			b.pressed.connect(func() -> void: ultimate_pressed.emit())
		"dodge":
			b.pressed.connect(func() -> void: dodge_pressed.emit())
		"jump":
			b.pressed.connect(func() -> void: jump_pressed.emit())
		"block":
			b.button_pressed = false
			b.toggle_mode = true
			b.toggled.connect(func(on: bool) -> void: block_changed.emit(on))
	cd_labels[signal_name] = b
	return b


# ------------------------------------------------------------- boss bar
func _build_boss_bar(root: Control) -> void:
	boss_panel = UIKit.vbox(3)
	boss_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	boss_panel.position = Vector2(-260, 62)
	boss_panel.custom_minimum_size = Vector2(520, 0)
	boss_panel.visible = false
	boss_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(boss_panel)

	boss_name = UIKit.label("BOSS", 20, Color(1, 0.4, 0.45))
	boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_panel.add_child(boss_name)
	boss_bar = UIKit.bar(100, 100, Color(0.95, 0.25, 0.35), Vector2(520, 16))
	boss_panel.add_child(boss_bar)
	boss_phase = UIKit.label("", 13, UIKit.DIM)
	boss_phase.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_panel.add_child(boss_phase)


# --------------------------------------------------------------- labels
func _build_labels(root: Control) -> void:
	hint_label = UIKit.label("", 17, UIKit.GOLD)
	hint_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	hint_label.position = Vector2(-300, 130)
	hint_label.custom_minimum_size = Vector2(600, 0)
	hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint_label.visible = false
	root.add_child(hint_label)

	# active quest objective (under the hero bars, top-left)
	var obj_wrap := UIKit.panel(Vector2(360, 64))
	obj_wrap.set_anchors_preset(Control.PRESET_TOP_LEFT)
	obj_wrap.position = Vector2(16, 132)
	obj_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	objective_label = UIKit.label("", 13, UIKit.TEXT)
	objective_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	objective_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	objective_label.custom_minimum_size = Vector2(336, 0)
	obj_wrap.add_child(objective_label)
	root.add_child(obj_wrap)

	# TALK button — shown only while standing next to a quest NPC
	talk_btn = Button.new()
	talk_btn.text = "TALK"
	talk_btn.visible = false
	talk_btn.focus_mode = Control.FOCUS_NONE
	talk_btn.custom_minimum_size = Vector2(BTN, BTN * 0.72)
	var tsb := UIKit.style_box(Color(1.0, 0.84, 0.42, 0.3), Color(1.0, 0.84, 0.42, 0.95), 14, 2)
	talk_btn.add_theme_stylebox_override("normal", tsb)
	talk_btn.add_theme_stylebox_override("hover", tsb)
	talk_btn.add_theme_stylebox_override("pressed", UIKit.style_box(Color(1.0, 0.84, 0.42, 0.55), Color.WHITE, 14, 2))
	talk_btn.add_theme_color_override("font_color", Color.WHITE)
	talk_btn.add_theme_font_size_override("font_size", 15)
	talk_btn.pressed.connect(func() -> void: talk_pressed.emit())
	root.add_child(talk_btn)

	# death / results overlay (built here so it always sits on top)
	dead_panel = UIKit.panel(Vector2(460, 320))
	dead_panel.set_anchors_preset(Control.PRESET_CENTER)
	dead_panel.visible = false
	dead_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(dead_panel)

	# NPC conversation panel (on top of everything)
	dlg_panel = UIKit.panel(Vector2(560, 240))
	dlg_panel.set_anchors_preset(Control.PRESET_CENTER)
	dlg_panel.visible = false
	dlg_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	var dv := UIKit.vbox(10)
	dlg_panel.add_child(dv)
	dlg_name = UIKit.label("", 16, UIKit.GOLD)
	dv.add_child(dlg_name)
	dlg_line = UIKit.label("", 17, UIKit.TEXT)
	dlg_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dlg_line.custom_minimum_size = Vector2(520, 96)
	dv.add_child(dlg_line)
	dlg_btn = UIKit.button("CONTINUE ▸", _on_dlg_btn, Vector2(520, 50), true)
	dv.add_child(dlg_btn)
	root.add_child(dlg_panel)


# ------------------------------------------------------------- plumbing
func bind(w: World) -> void:
	world = w
	hero = w.player if w else null
	if hero:
		if not hero.hp_changed.is_connected(_on_hp):
			hero.hp_changed.connect(_on_hp)
		if not hero.resources_changed.is_connected(_on_res):
			hero.resources_changed.connect(_on_res)
		xp_label.text = "Lv %d  ·  %s" % [Game.hero_level(), hero.hero_id.capitalize()]
	if w:
		if not w.wave_changed.is_connected(_on_wave):
			w.wave_changed.connect(_on_wave)
		mode_label.text = mode_label_text()
		wave_label.text = ""
	# boss signals: find any boss in the tree
	await get_tree().process_frame
	_hook_bosses()


## active quest objective (called by main when the QuestLog emits)
func set_objective(text: String) -> void:
	if objective_label:
		objective_label.text = text
		objective_label.visible = text != ""


## show/hide the TALK button while standing next to a quest NPC
func set_talk(on: bool, label: String = "TALK") -> void:
	if talk_btn:
		talk_btn.text = label
		talk_btn.visible = on


## NPC conversation: one line at a time, then hands back to the game
func open_dialogue(npc_name: String, title: String, lines: Array, on_done: Callable) -> void:
	_dlg_lines = lines
	_dlg_i = 0
	_dlg_title = title
	_dlg_done = on_done
	if dlg_panel == null:
		return
	dlg_panel.visible = true
	_paint_dialogue()


func _paint_dialogue() -> void:
	if dlg_panel == null:
		return
	var line: Dictionary = {}
	if _dlg_i < _dlg_lines.size():
		line = _dlg_lines[_dlg_i]
	var who := String(line.get("who", ""))
	dlg_name.text = who + ("   ·   " + _dlg_title if _dlg_title != "" else "")
	dlg_line.text = String(line.get("text", ""))
	dlg_btn.text = "FAREWELL" if _dlg_i >= _dlg_lines.size() - 1 else "CONTINUE ▸"


func _on_dlg_btn() -> void:
	_dlg_i += 1
	if _dlg_i >= _dlg_lines.size():
		dlg_panel.visible = false
		var cb := _dlg_done
		_dlg_lines = []
		_dlg_done = Callable()
		if cb.is_valid():
			cb.call()
	else:
		Synth.play("menu", -6.0)
		_paint_dialogue()


func mode_label_text() -> String:
	if world == null:
		return "STORY"
	return world.mode.to_upper()


func _hook_bosses() -> void:
	if world == null:
		return
	for e in world.enemies:
		if e is BossEnemy and not e.boss_defeated.is_connected(_on_boss_defeated):
			e.boss_defeated.connect(_on_boss_defeated)
			e.phase_changed.connect(_on_phase)
			# show bar as soon as the intro starts
			if not e.intro_finished.is_connected(_on_boss_intro):
				e.intro_finished.connect(_on_boss_intro)
				if e.intro_done:
					_on_boss_intro(e)


func _on_boss_intro(b) -> void:
	if b == null:
		return
	boss_panel.visible = true
	boss_name.text = String(b.enemy_def.get("name", "BOSS")).to_upper()
	boss_phase.text = String(b.enemy_def.get("title", ""))
	boss_bar.max_value = b.max_hp
	boss_bar.value = b.hp


func _on_phase(b, phase_name: String, banner: String) -> void:
	if b != null:
		boss_phase.text = banner
	hint(banner, 2.4)


func _on_boss_defeated(b) -> void:
	boss_panel.visible = false


func _on_hp(h: float, mx: float) -> void:
	if hp_bar:
		hp_bar.max_value = mx
		hp_bar.value = h
	if hp_text:
		hp_text.text = "%d / %d" % [int(ceil(h)), int(mx)]


func _on_res(st: float, mp: float, ult: float) -> void:
	if hero == null:
		return
	if mp_bar:
		mp_bar.max_value = hero.max_mana
		mp_bar.value = mp
	if st_bar:
		st_bar.max_value = hero.max_stamina
		st_bar.value = st
	if ult_bar:
		ult_bar.value = ult


func _on_wave(w: int) -> void:
	wave_label.text = "WAVE %d" % w


func hint(text: String, seconds: float = 2.0) -> void:
	if hint_label == null:
		return
	hint_label.text = text
	hint_label.visible = true
	_hint_t = seconds


func _process(delta: float) -> void:
	_check_layout()
	if _hint_t > 0.0:
		_hint_t -= delta
		if _hint_t <= 0.0 and hint_label:
			hint_label.visible = false

	# refresh stats readout + cooldown overlays
	if hero:
		xp_label.text = "Lv %d  ·  %s" % [Game.hero_level(), hero.hero_id.capitalize()]
		gold_label.text = "◈ %d" % Game.gold()
		_update_cd("HEAVY", hero.cooldowns.get("heavy", 0.0))
		_update_cd("S1", hero.cooldowns.get("s1", 0.0))
		_update_cd("S2", hero.cooldowns.get("s2", 0.0))
		_update_cd("S3", hero.cooldowns.get("s3", 0.0))
		_update_cd("ULT", hero.cooldowns.get("ult", 0.0))
		if boss_panel and boss_panel.visible:
			var b = _current_boss()
			if b:
				boss_bar.value = b.hp
				boss_bar.max_value = b.max_hp
			else:
				boss_panel.visible = false


func _current_boss():
	if world == null:
		return null
	for e in world.enemies:
		if is_instance_valid(e) and e is BossEnemy and e.alive and e.intro_done:
			return e
	return null


func _update_cd(key: String, t: float) -> void:
	var b = cd_labels.get(key)
	if b is Button:
		(b as Button).disabled = t > 0.0
		(b as Button).text = key if t <= 0.0 else str(int(ceil(t)))


# ------------------------------------------------------------ layout fix
func _check_layout() -> void:
	var size := get_viewport().get_visible_rect().size
	if size == _layout:
		return
	_layout = size
	_relayout(size)


func _relayout(size: Vector2) -> void:
	if joy_base:
		joy_base.position = Vector2(24, size.y - 230 - 24)
		_joy_recenter()
	var col := get_node_or_null("Root/Actions")
	if col and col is Control:
		(col as Control).size = size
		var pts := [
			Vector2(-110, -110), Vector2(-190, -60), Vector2(-110, -190),
			Vector2(-30, -190), Vector2(50, -140), Vector2(-280, -140),
			Vector2(-200, -215), Vector2(-110, -285), Vector2(-20, -275),
		]
		var i := 0
		for c in col.get_children():
			if c is Control and i < pts.size():
				var p: Vector2 = pts[i]
				(c as Control).position = Vector2(size.x + p.x - BTN, size.y + p.y - BTN)
				i += 1
	if boss_panel:
		boss_panel.position = Vector2(size.x * 0.5 - 260, 62)
	if hint_label:
		hint_label.position = Vector2(size.x * 0.5 - 300, 130)
	if dead_panel:
		dead_panel.position = (size - dead_panel.size) * 0.5
