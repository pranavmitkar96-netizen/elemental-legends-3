# game.gd — persistent profile + run orchestration (mirrors js/main.js state).
# Holds what must survive scene changes: hero, gold, xp, unlocks, records.
extends Node

signal hero_changed(hero_id: String)
signal xp_changed(xp: int, level: int)
signal gold_changed(gold: int)

var state: Dictionary = {}
var mode: String = "story"
var kingdom: String = "fire"
var running: bool = false
var playtime: float = 0.0


func _ready() -> void:
	state = SaveSys.state
	SaveSys.load_save()
	state = SaveSys.state


func _process(delta: float) -> void:
	if running:
		playtime += delta
		state["playtime"] = float(state.get("playtime", 0.0)) + delta
		SaveSys.mark_dirty()


# ------------------------------------------------------------ profile
func hero_id() -> String:
	return String(state.get("hero", "kael"))


func hero_level(id: String = "") -> int:
	var h: Dictionary = state.get("heroLevels", {})
	return int(h.get(id if id != "" else hero_id(), 1))


func gold() -> int:
	return int(state.get("gold", 0))


func add_gold(n: int) -> void:
	state["gold"] = gold() + n
	gold_changed.emit(gold())
	SaveSys.mark_dirty()


func spend_gold(n: int) -> bool:
	if gold() < n:
		return false
	state["gold"] = gold() - n
	gold_changed.emit(gold())
	SaveSys.mark_dirty()
	return true


func xp() -> int:
	return int(state.get("xp", 0))


## XP needed for the next level (same curve as the web build)
func xp_for_level(level: int) -> int:
	return int(80.0 * pow(float(level), 1.35))


func add_xp(n: int) -> void:
	state["xp"] = xp() + n
	var leveled := false
	while state["xp"] >= xp_for_level(hero_level()):
		state["xp"] = int(state["xp"]) - xp_for_level(hero_level())
		var levels: Dictionary = state.get("heroLevels", {})
		levels[hero_id()] = hero_level() + 1
		state["heroLevels"] = levels
		state["skillPoints"] = int(state.get("skillPoints", 0)) + 1
		leveled = true
	xp_changed.emit(xp(), hero_level())
	if leveled:
		Synth.play("levelUp")
	SaveSys.mark_dirty()


func unlocked_heroes() -> Array:
	var u: Array = state.get("unlockedHeroes", ["kael"])
	return u if u.size() > 0 else ["kael"]


func unlock_hero(id: String) -> void:
	var u: Array = unlocked_heroes()
	if not u.has(id):
		u.append(id)
		state["unlockedHeroes"] = u
		SaveSys.mark_dirty()


func is_hero_unlocked(id: String) -> bool:
	return unlocked_heroes().has(id)


func select_hero(id: String) -> void:
	if not is_hero_unlocked(id):
		return
	state["hero"] = id
	SaveSys.mark_dirty()
	hero_changed.emit(id)


func unlocked_kingdoms() -> Array:
	var k: Array = state.get("unlockedKingdoms", ["fire"])
	return k if k.size() > 0 else ["fire"]


func unlock_kingdom(id: String) -> void:
	var k: Array = unlocked_kingdoms()
	if not k.has(id):
		k.append(id)
		state["unlockedKingdoms"] = k
		SaveSys.mark_dirty()


# ------------------------------------------------------------- records
func record(mode_name: String, value: int) -> void:
	var rec: Dictionary = state.get("modeRecords", {})
	rec[mode_name] = maxi(int(rec.get(mode_name, 0)), value)
	state["modeRecords"] = rec
	SaveSys.mark_dirty()


func record_of(mode_name: String) -> int:
	var rec: Dictionary = state.get("modeRecords", {})
	return int(rec.get(mode_name, 0))


func add_stat(key: String, n: int = 1) -> void:
	var stats: Dictionary = state.get("stats", {})
	stats[key] = int(stats.get(key, 0)) + n
	state["stats"] = stats
	SaveSys.mark_dirty()


# -------------------------------------------------------------- items
func add_item(id: String, qty: int = 1) -> void:
	if id == "" or qty <= 0:
		return
	var inv: Array = state.get("inventory", [])
	for it in inv:
		if typeof(it) == TYPE_DICTIONARY and String(it.get("id", "")) == id:
			it["qty"] = int(it.get("qty", 0)) + qty
			state["inventory"] = inv
			SaveSys.mark_dirty()
			return
	inv.append({"id": id, "qty": qty})
	state["inventory"] = inv
	SaveSys.mark_dirty()


func item_count(id: String) -> int:
	for it in state.get("inventory", []):
		if typeof(it) == TYPE_DICTIONARY and String(it.get("id", "")) == id:
			return int(it.get("qty", 0))
	return 0


# -------------------------------------------------------------- quests
func quest_progress(quest_id: String) -> Dictionary:
	var qs: Dictionary = state.get("quests", {})
	return qs.get(quest_id, {})


func set_quest_step(quest_id: String, step: int, progress: int = 0, done: bool = false) -> void:
	var qs: Dictionary = state.get("quests", {})
	var q: Dictionary = qs.get(quest_id, {})
	q["step"] = step
	q["progress"] = progress
	q["done"] = done
	q["accepted"] = true
	qs[quest_id] = q
	state["quests"] = qs
	SaveSys.mark_dirty()


func accept_quest(quest_id: String) -> void:
	var qs: Dictionary = state.get("quests", {})
	if not qs.has(quest_id):
		qs[quest_id] = {"step": 0, "done": false, "accepted": true}
		state["quests"] = qs
		SaveSys.mark_dirty()


func complete_quest(quest_id: String) -> void:
	var done: Array = state.get("completedQuests", [])
	if not done.has(quest_id):
		done.append(quest_id)
		state["completedQuests"] = done
	var qs: Dictionary = state.get("quests", {})
	var q: Dictionary = qs.get(quest_id, {})
	q["done"] = true
	qs[quest_id] = q
	state["quests"] = qs

	var def: Dictionary = GameData.quest(quest_id)
	var rewards: Dictionary = def.get("rewards", {})
	add_gold(int(rewards.get("gold", 0)))
	add_xp(int(rewards.get("xp", 0)))
	for it in rewards.get("items", []):
		add_item(String(it), 1)

	# main quests chain the campaign forward (mirror js/main.js completeQuest)
	if String(def.get("type", "")) == "main":
		var order: Array = GameData.kingdom_order
		var idx: int = order.find(kingdom)
		var next_id: String = String(order[idx + 1]) if idx >= 0 and idx + 1 < order.size() else ""
		if next_id != "" and not unlocked_kingdoms().has(next_id):
			unlock_kingdom(next_id)
		var cleared: Array = state.get("clearedKingdoms", [])
		if idx >= 0 and not cleared.has(kingdom):
			cleared.append(kingdom)
			state["clearedKingdoms"] = cleared
		var next_main := ""
		for id in GameData.quests:
			var qd: Dictionary = GameData.quests[id]
			if String(qd.get("type", "")) != "main" or id == quest_id:
				continue
			if done.has(id):
				continue
			var qi: int = order.find(String(qd.get("kingdom", "")))
			if idx >= 0 and qi > idx:
				next_main = id
				break
		if next_main != "":
			state["mainQuest"] = next_main
		state["skillPoints"] = int(state.get("skillPoints", 0)) + 2

	Synth.play("quest")
	SaveSys.mark_dirty()


# --------------------------------------------------------------- save
func save_now() -> void:
	SaveSys.write()


func has_save() -> bool:
	return SaveSys.exists()
