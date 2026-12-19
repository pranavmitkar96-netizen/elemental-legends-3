# quest_log.gd — runtime quest tracking, mirroring js/main.js:
# accepts the current main quest + this kingdom's side quests, evaluates
# kill / boss / collect / reach / talk steps, guarantees collect steps are
# reachable through real enemy drops, grants rewards and pushes the active
# objective to the HUD.
class_name QuestLog
extends Node

signal objective_changed(text: String)
signal notice(text: String)

var world: World = null
var entries: Array = []
var _reach_t := 0.0


func setup(kingdom_id: String) -> void:
	entries.clear()
	var st: Dictionary = Game.state
	var done: Array = st.get("completedQuests", [])
	var saved: Dictionary = st.get("quests", {})
	for id in GameData.quests:
		var qid := String(id)
		var def: Dictionary = GameData.quests[id]
		if done.has(qid):
			continue
		if String(def.get("type", "")) == "main":
			if qid != String(st.get("mainQuest", "")):
				continue
		else:
			if String(def.get("kingdom", "")) != kingdom_id:
				continue
		var sv: Dictionary = saved.get(qid, {})
		entries.append({
			"id": qid,
			"def": def,
			"step_index": int(sv.get("step", 0)),
			"progress": int(sv.get("progress", 0)),
			"done": false,
		})
	_emit_objective()


func active_entry() -> Dictionary:
	for e in entries:
		if not e["done"] and String(e["def"].get("type", "")) == "main":
			return e
	for e in entries:
		if not e["done"]:
			return e
	return {}


func current_step(e: Dictionary) -> Dictionary:
	var steps: Array = e["def"].get("steps", [])
	var i: int = e["step_index"]
	if i >= 0 and i < steps.size():
		return steps[i]
	return {}


func objective_text() -> String:
	var e: Dictionary = active_entry()
	if e.is_empty():
		return ""
	var step: Dictionary = current_step(e)
	if step.is_empty():
		return String(e["def"].get("title", ""))
	return "%s\n%s" % [String(e["def"].get("title", "")), String(step.get("text", ""))]


## true when the given NPC's talk step is the current objective (web: isReady)
func is_npc_ready(npc_id: String) -> bool:
	for e in entries:
		if e["done"]:
			continue
		var step: Dictionary = current_step(e)
		if String(step.get("type", "")) == "talk" and String(step.get("target", "")) == npc_id:
			return true
	return false


# ------------------------------------------------------------- events
func notify_kill(enemy_id: String, is_boss: bool = false, tier: String = "common") -> void:
	for e in entries.duplicate():
		if e["done"]:
			continue
		var step: Dictionary = current_step(e)
		if step.is_empty():
			continue
		var t := String(step.get("type", ""))
		var target := String(step.get("target", ""))
		if (t == "kill" or t == "boss") and target == enemy_id:
			e["progress"] = int(e["progress"]) + 1
			# persist BEFORE advancing: _advance() → _complete() marks the
			# state done=true, and a trailing persist would overwrite it
			_persist(e)
			if int(e["progress"]) >= int(step.get("count", 1)):
				_advance(e)
			else:
				_progress_hint(e, step)
		elif t == "collect":
			# every collect step must be reachable from real kills
			var need := target
			var count := int(step.get("count", 1))
			if Game.item_count(need) < count and _roll_drop(is_boss, tier):
				Game.add_item(need, 1)
				notice.emit("+1 %s" % _item_name(need))
				Synth.play("loot")
				if Game.item_count(need) >= count:
					e["progress"] = count
					_persist(e)
					_advance(e)
				else:
					e["progress"] = Game.item_count(need)
					_persist(e)
					_progress_hint(e, step)


func notify_item(item_id: String, qty: int = 1) -> void:
	if item_id == "" or qty <= 0:
		return
	for e in entries.duplicate():
		if e["done"]:
			continue
		var step: Dictionary = current_step(e)
		if String(step.get("type", "")) != "collect":
			continue
		if String(step.get("target", "")) != item_id:
			continue
		var count := int(step.get("count", 1))
		var have := Game.item_count(item_id)
		if have >= count:
			e["progress"] = count
			_persist(e)
			_advance(e)
		else:
			e["progress"] = have
			_persist(e)
			_progress_hint(e, step)


func notify_talk(npc_id: String) -> bool:
	var advanced := false
	for e in entries.duplicate():
		if e["done"]:
			continue
		var step: Dictionary = current_step(e)
		if String(step.get("type", "")) == "talk" and String(step.get("target", "")) == npc_id:
			e["progress"] = 1
			_persist(e)
			_advance(e)
			advanced = true
	return advanced


func tick(delta: float) -> void:
	_reach_t += delta
	if _reach_t < 0.5:
		return
	_reach_t = 0.0
	if world == null:
		return
	for e in entries.duplicate():
		if e["done"]:
			continue
		var step: Dictionary = current_step(e)
		if String(step.get("type", "")) != "reach":
			continue
		var sid := String(step.get("target", ""))
		for s in world.structures:
			if is_instance_valid(s) and String(s.name) == sid:
				if world.player and s.global_position.distance_to(world.player.global_position) < 34.0:
					e["progress"] = 1
					_persist(e)
					_advance(e)
				break


# ------------------------------------------------------------ internals
func _advance(e: Dictionary) -> void:
	e["step_index"] = int(e["step_index"]) + 1
	e["progress"] = 0
	var steps: Array = e["def"].get("steps", [])
	if int(e["step_index"]) >= steps.size():
		_complete(e)
		return
	_persist(e)
	var step: Dictionary = steps[int(e["step_index"])]
	notice.emit("OBJECTIVE UPDATED — %s" % String(step.get("text", "")))
	Synth.play("quest")
	_emit_objective()


func _complete(e: Dictionary) -> void:
	e["done"] = true
	var qid := String(e["id"])
	Game.complete_quest(qid)
	# drop finished quests from the running log (web filters them out)
	var keep: Array = []
	for x in entries:
		if not x["done"]:
			keep.append(x)
	entries = keep
	notice.emit("QUEST COMPLETE — %s" % String(e["def"].get("title", "")))
	_emit_objective()


func _persist(e: Dictionary) -> void:
	Game.set_quest_step(String(e["id"]), int(e["step_index"]), int(e["progress"]), false)


func _progress_hint(e: Dictionary, step: Dictionary) -> void:
	if e == active_entry():
		notice.emit("%s — %d/%d" % [
			String(step.get("text", "")),
			int(e["progress"]),
			int(step.get("count", 1)),
		])
	_emit_objective()


func _roll_drop(is_boss: bool, tier: String) -> bool:
	if is_boss:
		return true
	if tier == "elite":
		return randf() < 0.85
	return randf() < 0.5


func _item_name(id: String) -> String:
	return id.capitalize()


func _emit_objective() -> void:
	objective_changed.emit(objective_text())
