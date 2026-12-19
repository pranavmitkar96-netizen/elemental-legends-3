# uikit.gd — tiny Control factory so screens can be built in code with the
# same premium look as the web UI (gold-on-ink theme, no external assets).
class_name UIKit
extends RefCounted

const GOLD := Color(0.96, 0.84, 0.48)
const GOLD_DIM := Color(0.72, 0.6, 0.3)
const INK := Color(0.04, 0.045, 0.075)
const PANEL := Color(0.07, 0.08, 0.13, 0.94)
const TEXT := Color(0.9, 0.92, 0.96)
const DIM := Color(0.62, 0.66, 0.74)
const RARITY := {
	"common": Color(0.72, 0.75, 0.8),
	"uncommon": Color(0.45, 0.85, 0.5),
	"rare": Color(0.4, 0.65, 1.0),
	"epic": Color(0.75, 0.5, 1.0),
	"legendary": Color(1.0, 0.75, 0.3),
}


static func style_box(bg: Color, border: Color = Color(0, 0, 0, 0), radius: int = 10, border_w: int = 1) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(border_w)
	s.set_corner_radius_all(radius)
	s.content_margin_left = 14.0
	s.content_margin_right = 14.0
	s.content_margin_top = 9.0
	s.content_margin_bottom = 9.0
	return s


static func label(text: String, size: int = 16, color: Color = TEXT) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func title(text: String, size: int = 34) -> Label:
	var l := label(text, size, GOLD)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.7))
	l.add_theme_constant_override("shadow_offset_x", 0)
	l.add_theme_constant_override("shadow_offset_y", 2)
	return l


static func button(text: String, cb: Callable, size: Vector2 = Vector2(320, 54), primary: bool = false) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = size
	b.focus_mode = Control.FOCUS_NONE
	var normal := style_box(PANEL if not primary else Color(0.16, 0.13, 0.06),
		GOLD_DIM if primary else Color(0.28, 0.3, 0.38), 10, 2 if primary else 1)
	b.add_theme_stylebox_override("normal", normal)
	b.add_theme_stylebox_override("hover", style_box(Color(0.13, 0.14, 0.2), GOLD, 10, 2))
	b.add_theme_stylebox_override("pressed", style_box(Color(0.1, 0.1, 0.15), GOLD, 10, 2))
	b.add_theme_stylebox_override("disabled", style_box(Color(0.07, 0.07, 0.1), Color(0.2, 0.2, 0.24), 10, 1))
	b.add_theme_color_override("font_color", GOLD if primary else TEXT)
	b.add_theme_color_override("font_hover_color", Color(1, 0.95, 0.75))
	b.add_theme_color_override("font_disabled_color", Color(0.4, 0.4, 0.46))
	b.add_theme_font_size_override("font_size", 18)
	b.pressed.connect(cb)
	return b


static func panel(min_size: Vector2 = Vector2(400, 300)) -> PanelContainer:
	var p := PanelContainer.new()
	p.custom_minimum_size = min_size
	p.add_theme_stylebox_override("panel", style_box(PANEL, Color(0.3, 0.32, 0.4), 14, 1))
	return p


static func vbox(sep: int = 10) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v


static func hbox(sep: int = 10) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return h


static func scroll() -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	return s


static func bar(value: float, max_value: float, fill: Color, size: Vector2, bg: Color = Color(0.1, 0.1, 0.14, 0.9)) -> ProgressBar:
	var p := ProgressBar.new()
	p.custom_minimum_size = size
	p.max_value = max_value
	p.value = value
	p.show_percentage = false
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_theme_stylebox_override("background", style_box(bg, Color(0, 0, 0, 0.5), 6, 1))
	p.add_theme_stylebox_override("fill", style_box(fill, Color(0, 0, 0, 0), 6, 0))
	return p
