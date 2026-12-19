# save.gd — versioned file persistence + autosave (mirrors js/core/save.js)
# user://save.json + user://settings.json
extends Node

const SAVE_PATH := "user://save.json"
const SETTINGS_PATH := "user://settings.json"
const SAVE_VERSION := 3

var state: Dictionary = {}
var available: bool = true
var dirty: bool = false
var _autosave_t: float = 0.0


func default_state() -> Dictionary:
	return {
		"v": SAVE_VERSION,
		"createdAt": int(Time.get_unix_time_from_system() * 1000.0),
		"playtime": 0.0,
		"hero": "kael",
		"unlockedHeroes": ["kael"],
		"level": 1,
		"xp": 0,
		"gold": 500,
		"elementalMastery": {},
		"heroLevels": {},
		"heroXp": {},
		"skillPoints": 1,
		"skills": {},
		"inventory": [],
		"equipment": {},
		"artifacts": [],
		"quests": {},
		"mainQuest": "q_fire_main_1",
		"completedQuests": [],
		"unlockedKingdoms": ["fire"],
		"clearedKingdoms": [],
		"visited": [],
		"modeUnlocks": {"bossRush": false, "survival": true, "dungeon": true, "training": true, "challenge": false},
		"modeRecords": {"bossRush": 0, "survival": 0, "dungeon": 0, "challenge": 0},
		"stats": {"kills": 0, "bosses": 0, "deaths": 0, "damage": 0, "combo": 0, "playtime": 0.0, "chests": 0, "mounts": 0},
		"achievements": [],
		"settings": null,
		"lastKingdom": "fire",
		"lastPos": null,
		"flags": {},
		"daily": {"date": "", "quests": [], "claimed": []},
		"difficulty": "normal",
		"tutorialsSeen": [],
	}


func _ready() -> void:
	state = default_state()
	load_save()


func exists() -> bool:
	return available and FileAccess.file_exists(SAVE_PATH)


func load_save() -> Dictionary:
	if not available:
		return default_state()
	if not FileAccess.file_exists(SAVE_PATH):
		state = default_state()
		return state
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null:
		state = default_state()
		return state
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		state = default_state()
		return state
	state = _merge(default_state(), parsed)
	return state


func _merge(base: Dictionary, over: Dictionary) -> Dictionary:
	# newer save wins, but never lose keys added since the save was written
	for k in over:
		base[k] = over[k]
	return base


func write() -> void:
	if not available:
		return
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null:
		available = false
		return
	f.store_string(JSON.stringify(state, "\t"))
	dirty = false


func mark_dirty() -> void:
	dirty = true


func _process(delta: float) -> void:
	if dirty:
		_autosave_t += delta
		if _autosave_t >= 5.0:
			_autosave_t = 0.0
			write()


func wipe() -> void:
	state = default_state()
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))


# ---------- settings (separate file, survives save wipes) ----------
func load_settings(fallback: Dictionary) -> Dictionary:
	if not FileAccess.file_exists(SETTINGS_PATH):
		return fallback.duplicate()
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.READ)
	if f == null:
		return fallback.duplicate()
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		return fallback.duplicate()
	var out: Dictionary = fallback.duplicate()
	for k in parsed:
		out[k] = parsed[k]
	return out


func save_settings(s: Dictionary) -> void:
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(s))
