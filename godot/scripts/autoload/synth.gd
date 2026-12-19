# synth.gd — every sound in the game is synthesised at runtime (no audio
# files). Mirrors js/core/audio.js: short one-shot SFX + looping music beds.
extends Node

const RATE := 22050          # 22 kHz is plenty for SFX and keeps memory low
const POOL_SIZE := 12

var _sfx_cache: Dictionary = {}
var _streams: Array = []          # pooled AudioStreamPlayer for UI/2D sfx
var _music: AudioStreamPlayer = null
var _music_id: String = ""
var _sfx_bus: Array = []

# per-sound synthesis parameters
const SPECS := {
	"swing":       {"dur": 0.22, "wave": "noise", "f0": 2600.0, "f1": 500.0, "nz": 0.75, "vol": 0.5},
	"swingHeavy":  {"dur": 0.34, "wave": "noise", "f0": 1700.0, "f1": 300.0, "nz": 0.8, "vol": 0.62},
	"cast":        {"dur": 0.4, "wave": "sine", "f0": 340.0, "f1": 980.0, "nz": 0.12, "vol": 0.5},
	"cast2":       {"dur": 0.45, "wave": "saw", "f0": 520.0, "f1": 1320.0, "nz": 0.1, "vol": 0.42},
	"hit":         {"dur": 0.16, "wave": "square", "f0": 220.0, "f1": 90.0, "nz": 0.4, "vol": 0.6},
	"hitCrit":     {"dur": 0.26, "wave": "square", "f0": 420.0, "f1": 110.0, "nz": 0.5, "vol": 0.72},
	"hurt":        {"dur": 0.3, "wave": "saw", "f0": 300.0, "f1": 120.0, "nz": 0.35, "vol": 0.6},
	"block":       {"dur": 0.18, "wave": "square", "f0": 900.0, "f1": 480.0, "nz": 0.3, "vol": 0.5},
	"parry":       {"dur": 0.35, "wave": "sine", "f0": 1400.0, "f1": 2400.0, "nz": 0.05, "vol": 0.6},
	"dodge":       {"dur": 0.28, "wave": "noise", "f0": 1900.0, "f1": 700.0, "nz": 0.7, "vol": 0.4},
	"jump":        {"dur": 0.18, "wave": "sine", "f0": 300.0, "f1": 640.0, "nz": 0.1, "vol": 0.4},
	"land":        {"dur": 0.16, "wave": "noise", "f0": 500.0, "f1": 140.0, "nz": 0.8, "vol": 0.45},
	"death":       {"dur": 0.7, "wave": "saw", "f0": 320.0, "f1": 60.0, "nz": 0.4, "vol": 0.6},
	"roar":        {"dur": 1.1, "wave": "saw", "f0": 150.0, "f1": 70.0, "nz": 0.55, "vol": 0.8},
	"stagger":     {"dur": 0.5, "wave": "square", "f0": 700.0, "f1": 180.0, "nz": 0.4, "vol": 0.66},
	"meteor":      {"dur": 0.9, "wave": "noise", "f0": 900.0, "f1": 90.0, "nz": 0.85, "vol": 0.8},
	"explosion":   {"dur": 0.75, "wave": "noise", "f0": 700.0, "f1": 60.0, "nz": 0.9, "vol": 0.85},
	"ultimate":    {"dur": 1.4, "wave": "saw", "f0": 110.0, "f1": 880.0, "nz": 0.3, "vol": 0.85},
	"levelUp":     {"dur": 0.9, "wave": "sine", "f0": 523.0, "f1": 1046.0, "nz": 0.03, "vol": 0.6},
	"gold":        {"dur": 0.3, "wave": "sine", "f0": 1180.0, "f1": 1560.0, "nz": 0.05, "vol": 0.45},
	"loot":        {"dur": 0.4, "wave": "sine", "f0": 740.0, "f1": 1320.0, "nz": 0.06, "vol": 0.5},
	"uiClick":     {"dur": 0.09, "wave": "sine", "f0": 900.0, "f1": 1400.0, "nz": 0.02, "vol": 0.4},
	"uiBack":      {"dur": 0.11, "wave": "sine", "f0": 700.0, "f1": 420.0, "nz": 0.02, "vol": 0.4},
	"error":       {"dur": 0.18, "wave": "square", "f0": 240.0, "f1": 180.0, "nz": 0.05, "vol": 0.42},
	"quest":       {"dur": 0.7, "wave": "sine", "f0": 660.0, "f1": 990.0, "nz": 0.03, "vol": 0.55},
	"transform":   {"dur": 1.2, "wave": "saw", "f0": 180.0, "f1": 720.0, "nz": 0.4, "vol": 0.8},
	"shield":      {"dur": 0.4, "wave": "sine", "f0": 520.0, "f1": 780.0, "nz": 0.08, "vol": 0.5},
	"heal":        {"dur": 0.6, "wave": "sine", "f0": 620.0, "f1": 930.0, "nz": 0.03, "vol": 0.5},
	"dash":        {"dur": 0.24, "wave": "noise", "f0": 2200.0, "f1": 900.0, "nz": 0.7, "vol": 0.42},
	"summon":      {"dur": 0.8, "wave": "square", "f0": 200.0, "f1": 620.0, "nz": 0.3, "vol": 0.6},
	"charge":      {"dur": 0.9, "wave": "saw", "f0": 220.0, "f1": 1320.0, "nz": 0.15, "vol": 0.55},
	"beam":        {"dur": 0.6, "wave": "saw", "f0": 1200.0, "f1": 1500.0, "nz": 0.25, "vol": 0.6},
	"chain":       {"dur": 0.4, "wave": "square", "f0": 1600.0, "f1": 700.0, "nz": 0.5, "vol": 0.55},
	"rain":        {"dur": 0.7, "wave": "noise", "f0": 3000.0, "f1": 1400.0, "nz": 0.8, "vol": 0.5},
	"portal":      {"dur": 1.0, "wave": "sine", "f0": 300.0, "f1": 900.0, "nz": 0.1, "vol": 0.6},
	"victory":     {"dur": 1.6, "wave": "sine", "f0": 523.0, "f1": 1046.0, "nz": 0.02, "vol": 0.7},
	"defeat":      {"dur": 1.6, "wave": "saw", "f0": 392.0, "f1": 196.0, "nz": 0.1, "vol": 0.65},
}

var volume_sfx: float = 0.8
var volume_music: float = 0.55


func _ready() -> void:
	for i in POOL_SIZE:
		var p := AudioStreamPlayer.new()
		p.bus = "Master"
		add_child(p)
		_streams.append(p)
	_music = AudioStreamPlayer.new()
	_music.bus = "Master"
	add_child(_music)


# ---------------------------------------------------------------- sfx
func sfx(id: String) -> AudioStreamWAV:
	if _sfx_cache.has(id):
		return _sfx_cache[id]
	var spec: Dictionary = SPECS.get(id, SPECS["hit"])
	var stream := _render(spec)
	_sfx_cache[id] = stream
	return stream


func _render(spec: Dictionary) -> AudioStreamWAV:
	var dur: float = spec.get("dur", 0.3)
	var n := int(dur * RATE)
	var wave: String = spec.get("wave", "sine")
	var f0: float = spec.get("f0", 440.0)
	var f1: float = spec.get("f1", f0)
	var nz: float = spec.get("nz", 0.0)
	var vol: float = spec.get("vol", 0.5)

	var bytes := PackedByteArray()
	bytes.resize(n * 2)
	var phase := 0.0
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(str(spec))
	var prev_noise := 0.0

	for i in n:
		var t := float(i) / float(n)              # 0..1 over the sound
		var freq: float = lerpf(f0, f1, t * t)     # accelerate the sweep
		phase += freq / float(RATE)
		var s := 0.0
		var ph := fmod(phase, 1.0)
		match wave:
			"sine":   s = sin(TAU * ph)
			"square": s = 1.0 if ph < 0.5 else -1.0
			"saw":    s = 2.0 * ph - 1.0
			"noise":
				# one-pole lowpass noise: cheap "whoosh" instead of raw hiss
				var white := rng.randf_range(-1.0, 1.0)
				prev_noise = lerpf(prev_noise, white, 0.35)
				s = prev_noise
		if nz > 0.0 and wave != "noise":
			var white := rng.randf_range(-1.0, 1.0)
			s = lerpf(s, white, nz * 0.6)
		# envelope: 4ms attack, exponential decay, 10ms release
		var env := minf(t / 0.02, 1.0) * exp(-3.4 * t) * minf((1.0 - t) / 0.04, 1.0)
		var v := int(clampf(s * env * vol * 32767.0, -32768, 32767))
		bytes.encode_s16(i * 2, v)

	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = RATE
	stream.stereo = false
	stream.data = bytes
	return stream


## play a one-shot; `node` positions it in 3D when given
func play(id: String, vol_db: float = 0.0, node: Node = null) -> void:
	if volume_sfx <= 0.001:
		return
	var stream := sfx(id)
	if node is Node3D and is_instance_valid(node):
		var p := AudioStreamPlayer3D.new()
		p.stream = stream
		p.volume_db = vol_db
		p.unit_size = 14.0
		p.max_distance = 90.0
		p.finished.connect(p.queue_free)
		add_child(p)
		# attach beside the listener target
		var world := node.get_tree().current_scene
		world.add_child(p)
		p.global_position = (node as Node3D).global_position
		p.play()
		return
	for p in _streams:
		if not p.playing:
			p.stream = stream
			p.volume_db = vol_db + linear_to_db(maxf(volume_sfx, 0.001))
			p.play()
			return
	# all busy: steal the oldest
	var first: AudioStreamPlayer = _streams[0]
	first.stream = stream
	first.volume_db = vol_db + linear_to_db(maxf(volume_sfx, 0.001))
	first.play()


# --------------------------------------------------------------- music
## short elemental motif loops, generated once and cached
func play_music(theme: String = "menu") -> void:
	if _music_id == theme and _music.playing:
		return
	_music_id = theme
	_music.stream = _music_for(theme)
	_music.volume_db = linear_to_db(maxf(volume_music, 0.001))
	_music.play()


func stop_music() -> void:
	_music.stop()
	_music_id = ""


func set_volumes(sfx_v: float, music_v: float) -> void:
	volume_sfx = clampf(sfx_v, 0.0, 1.0)
	volume_music = clampf(music_v, 0.0, 1.0)
	if _music.playing:
		_music.volume_db = linear_to_db(maxf(volume_music, 0.001))


const SCALES := {
	"menu":   [0, 3, 5, 7, 10],        # minor pentatonic — calm menu
	"fire":   [0, 2, 3, 5, 7, 8, 10],  # phrygian — dangerous
	"ice":    [0, 2, 4, 5, 7, 9, 11],
	"thunder": [0, 3, 5, 6, 7, 10],
	"nature": [0, 2, 4, 7, 9],
	"ocean":  [0, 2, 3, 5, 7, 10],
	"shadow": [0, 1, 3, 5, 6, 8, 10],
	"sky":    [0, 2, 4, 5, 7, 9, 11],
	"dragon": [0, 1, 4, 5, 7, 8, 11],
	"combat": [0, 3, 5, 6, 7, 10],
	"boss":   [0, 1, 3, 5, 7, 8, 10],
}


func _music_for(theme: String) -> AudioStreamWAV:
	var key := "music_" + theme
	if _sfx_cache.has(key):
		return _sfx_cache[key]
	var scale: Array = SCALES.get(theme, SCALES["menu"])
	var bpm := 96.0 if theme in ["menu", "nature", "sky"] else 124.0
	var beat := 60.0 / bpm
	var bars := 8
	var dur := beat * 4.0 * float(bars)
	var n := int(dur * RATE)
	var bytes := PackedByteArray()
	bytes.resize(n * 2)

	var root := 110.0 if theme in ["boss", "combat", "fire", "dragon"] else 146.83
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(key)
	var melody_step := 0
	var next_note := 0.0
	var cur_freq := 0.0
	var note_left := 0.0
	var drone_phase := 0.0
	var pad_phase := 0.0

	for i in n:
		var t := float(i) / RATE
		var bar_i := int(t / (beat * 4.0))
		# chord root per bar (i - v - vi - iv style movement)
		var chord_offsets := [0, 7, 5, 3]
		var chord_root: float = root * pow(2.0, float(chord_offsets[bar_i % 4]) / 12.0)

		if t >= next_note:
			melody_step = rng.randi_range(0, scale.size() - 1)
			var oct := 2.0 if rng.randf() > 0.7 else 4.0
			cur_freq = chord_root * oct * pow(2.0, float(scale[melody_step]) / 12.0)
			note_left = beat * (0.5 if rng.randf() > 0.6 else 1.0)
			next_note = t + note_left
		note_left -= 1.0 / RATE

		# plucky melody
		var env_n := clampf(note_left / maxf(beat, 0.001), 0.0, 1.0)
		var ph_m := fmod(t * cur_freq, 1.0)
		var mel := (2.0 * ph_m - 1.0) * 0.22 * env_n * env_n

		# bass drone (root, one octave down, square)
		drone_phase = fmod(drone_phase + chord_root * 0.5 / RATE, 1.0)
		var bass := (0.3 if drone_phase < 0.5 else -0.3) * 0.35

		# soft pad on the chord
		pad_phase += chord_root / RATE
		var pad := sin(TAU * pad_phase) * 0.12 + sin(TAU * pad_phase * 1.5) * 0.06

		var mix := (mel + bass + pad) * volume_music
		# gentle fade at the loop boundary
		var edge := minf(t / 0.4, 1.0) * minf((dur - t) / 0.4, 1.0)
		var v := int(clampf(mix * edge * 30000.0, -32768, 32767))
		bytes.encode_s16(i * 2, v)

	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = RATE
	stream.stereo = false
	stream.data = bytes
	_sfx_cache[key] = stream
	return stream
