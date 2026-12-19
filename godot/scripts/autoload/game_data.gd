# game_data.gd — loads the shared content tables exported by
# tools/export-data.mjs (15 elements x 6 abilities, 12 heroes, 30 enemies,
# 10 bosses, 8 kingdoms, 24 quests, 37 reactions).
extends Node

var meta: Dictionary = {}
var elements: Dictionary = {}
var reactions: Dictionary = {}
var heroes: Array = []
var enemies: Dictionary = {}
var bosses: Dictionary = {}
var boss_order: Array = []
var kingdoms: Dictionary = {}
var kingdom_order: Array = []
var quests: Dictionary = {}
var npcs: Dictionary = {}
var default_hero: String = "kael"


func _ready() -> void:
	var f := FileAccess.open("res://data/game-data.json", FileAccess.READ)
	if f == null:
		push_error("game-data.json missing — run: node tools/export-data.mjs")
		return
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("game-data.json is not a JSON object")
		return
	var d: Dictionary = parsed
	meta = d.get("meta", {})
	elements = d.get("elements", {})
	reactions = d.get("reactions", {})
	heroes = d.get("heroes", [])
	enemies = d.get("enemies", {})
	bosses = d.get("bosses", {})
	boss_order = d.get("bossOrder", [])
	kingdoms = d.get("kingdoms", {})
	kingdom_order = d.get("kingdomOrder", [])
	quests = d.get("quests", {})
	npcs = d.get("npcs", {})
	default_hero = d.get("defaultHero", "kael")
	print("[GameData] ", meta.get("counts", {}))


func element(id: String) -> Dictionary:
	return elements.get(id, {})


func abilities_of(element_id: String) -> Dictionary:
	return element(element_id).get("abilities", {})


func ability(element_id: String, slot: String) -> Dictionary:
	return abilities_of(element_id).get(slot, {})


func hero(id: String) -> Dictionary:
	for h in heroes:
		if h.get("id") == id:
			return h
	return {}


func hero_ids() -> Array:
	var out: Array = []
	for h in heroes:
		out.append(h.get("id"))
	return out


func enemy(id: String) -> Dictionary:
	return enemies.get(id, {})


func boss(id: String) -> Dictionary:
	return bosses.get(id, {})


func kingdom(id: String) -> Dictionary:
	return kingdoms.get(id, {})


func quest(id: String) -> Dictionary:
	return quests.get(id, {})


## exact mirror of js/data/heroes.js heroStatsAt()
func hero_stats_at(h: Dictionary, level: int) -> Dictionary:
	var s: Dictionary = h.get("stats", {})
	var g: Dictionary = h.get("growth", {})
	var L: int = maxi(1, level) - 1
	return {
		"hp": int(round(float(s.get("hp", 100)) + float(g.get("hp", 20)) * L)),
		"mp": int(round(float(s.get("mp", 50)) + float(g.get("mp", 4)) * L)),
		"stamina": float(s.get("stamina", 100)),
		"atk": snappedf(float(s.get("atk", 15)) + float(g.get("atk", 2)) * L, 0.1),
		"def": snappedf(float(s.get("def", 8)) + float(g.get("def", 1)) * L, 0.1),
		"spd": float(s.get("spd", 6.0)),
		"crit": float(s.get("crit", 0.1)),
		"critDmg": float(s.get("critDmg", 1.8)),
		"mpRegen": float(s.get("mpRegen", 4)),
		"stamRegen": float(s.get("stamRegen", 20)),
		"reach": float(s.get("reach", 1.0)),
	}
