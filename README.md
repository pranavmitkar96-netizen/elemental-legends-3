# ELEMENTAL LEGENDS: RISE OF THE GODS

A real-time 3D fantasy action RPG built for mobile: playable in any modern
browser today, with a **signed Android APK** and a native Godot 4 export
path included.

Everything is generated in code: characters, creatures, terrain, VFX and the
entire soundtrack/SFX bank are synthesised at runtime — there are **zero
external asset files**, so the project is fully offline and self-contained.

---

## 0. Live website & APK download

| | |
| --- | --- |
| **Live website** | <https://pranavmitkar96-netizen.github.io/elemental-legends-3/> |
| **Play Online** | <https://pranavmitkar96-netizen.github.io/elemental-legends-3/#play> |
| **Direct APK download** | <https://pranavmitkar96-netizen.github.io/elemental-legends-3/ElementalLegends3.apk> |
| **APK release mirror** | <https://github.com/pranavmitkar96-netizen/elemental-legends-3/releases/download/v1.0.0/ElementalLegends3.apk> |
| **APK version / size** | `1.0.0` (versionCode 1) · 532,405 bytes (0.51 MB) · minSdk 23 (Android 6.0+) |
| **APK SHA-256** | `52f817cdc6cc72a40cee52d47e89465579c7ab5e28f2f461c19bcedff99ef5f3` |
| **Source** | <https://github.com/pranavmitkar96-netizen/elemental-legends-3> |

The website lives in `docs/` and embeds a byte-identical copy of the game in
`docs/game/`, so the **Play Now** buttons open the real game page (top-level,
WebGL, touch + keyboard, fullscreen). The download button streams the real
APK from the same origin with a live progress bar and SHA-256 verification.

---

## 1. Play / run (web build — no internet required)

The game is plain ES modules + WebGL. Any static file server works:

```sh
cd elemental-legends
python3 -m http.server 8080        # or: node tools/serve.mjs
# then open http://localhost:8080/index.html
```

> It must be served over `http://` (ES modules do not load from `file://`).

### Controls

| Action            | Keyboard / mouse            | Touch                  |
| ----------------- | --------------------------- | ---------------------- |
| Move              | `W A S D` / arrows          | left joystick          |
| Look              | mouse drag                  | right side of screen   |
| Attack            | `J` or left click           | ⚔ button (tap)         |
| Heavy attack      | `K` or right click          | 💥 button              |
| 3 special abilities | `1 2 3`                   | the three round buttons |
| Ultimate          | `Q` (when charged)          | ★ button               |
| Jump              | `Space`                     | ⤒ button               |
| Dodge (i-frames)  | `Shift` (tap)               | ⇢ button (tap)         |
| Block (hold)      | `F` (hold)                  | 🛡 button (hold)       |
| Lock-on / interact| `E`                         | tap target             |
| Pause             | `Esc`                       | ☰ button               |

---

## 2. Project layout

```
elemental-legends/
├── index.html            entry point (HUD, screens, canvas)
├── css/style.css         premium UI theme, 4-breakpoint responsive layout
├── js/
│   ├── main.js           boot, game modes, quest flow, frame loop, ctx
│   ├── core/             engine, input, audio (procedural synth), save,
│   │                     quality presets + adaptive resolution, particles
│   ├── data/             15 elements, 12 heroes, 30 enemies, 10 bosses,
│   │                     8 kingdoms, 24 quests  (pure data tables)
│   ├── entities/         player, enemy, boss AI, procedural character
│   │                     builder, skeletal-ish animation system
│   ├── combat/           damage model, 90 ability implementations,
│   │                     projectiles, status effects
│   ├── world/            procedural terrain, structures/props, sky/weather
│   └── ui/               screens, HUD, minimap, boss bar, dialogs
├── vendor/               three.js r169 (vendored, import paths made relative)
├── android-app/          native Android shell + build-apk.sh → signed APK
├── godot/                Godot 4.8 project, Android export preset, smoke test
└── tools/validate.mjs    static validator (imports, data tables, DOM ids)
```

Validate any time:

```sh
node tools/validate.mjs     # → 0 errors
```

---

## 3. Content

* **8 kingdoms** — each with its own biome, palette, weather, music motif and boss.
* **15 elemental powers** — each with basic / heavy / 3 specials / ultimate,
  unique VFX, synth sound and an upgrade path (90 abilities total).
* **12 playable heroes** — switchable mid-run, each with own stats and kit.
* **30 enemies + 10 bosses** — phased bosses with telegraphs, stagger and enrage.
* **7 game modes** — Story Campaign, Endless Arena, Kingdom Dungeons,
  Elemental Challenge, Survival, Boss Rush, Training Grounds.
* **RPG progression** — XP/levels, gold, loot, equipment, skill upgrades,
  24 quests, save/load (autosave + manual slots).

---

## 4. Graphics presets

Settings → Graphics: **Low / Medium / High / Ultra** (shadows, bloom, draw
distance, resolution scale, particle density, post-processing), plus an
adaptive resolution scaler that holds the frame budget on weaker devices.

The WebGL canvas is constrained to a horizontal 16:9 area (letterboxed on
tall screens), and the High/Ultra presets raise the resolution scale,
particle multiplier, vegetation density and view distance.

---

## 5. Android APK (ready to install)

Two Android paths ship with the project.

### 5a. `android-app/` — built and signed here (recommended)

The WebGL build is packaged inside a native shell (`MainActivity` serves it to
a fullscreen hardware-accelerated `WebView` straight out of the APK — no
server, no network, offline). See `android-app/README.md`.

```sh
cd elemental-legends/android-app
bash build-apk.sh
# → dist/ElementalLegends.apk   (signed, ~2.7 MB)
adb install -r dist/ElementalLegends.apk
```

Requires only `javac`, `d8`, `aapt`, `zipalign`, `apksigner`, `keytool` and
`android.jar` — no Gradle, no Android Studio.

Current status: **built, `apksigner verify` passes (V3), badging correct**
(`com.elementallegends.game`, minSdk 23 / targetSdk 34), all game files
present in `assets/`. Installing it needs a real device/emulator — this
sandbox's `pm install` is refused by Android for *every* APK (including
pre-existing ones) with `SecurityException: … INTERACT_ACROSS_USERS_FULL`.

### 5b. `godot/` — native Godot 4 export

The same game logic is also a Godot 4.8 project with an Android export
preset already written (`godot/export_presets.cfg`). Full steps in
`godot/README.md`; short version:

1. Install Godot 4.x export templates (*Editor → Manage Export Templates*).
2. Install an Android SDK + JDK and set the SDK path in
   *Editor Settings → Export → Android*.
3. `godot --headless --path godot --export-release Android dist/elemental-legends.apk`
4. `adb install -r dist/elemental-legends.apk`

The preset validates here and stops only at the missing 1.35 GB export
template + SDK `platform-tools` (downloads this sandbox does not perform).

---

## 6. Testing

* **Static:** `node tools/validate.mjs` → **0 errors, 5 warnings**
  (module graph, data tables, DOM id coverage, CSS class coverage).
* **Runtime (web):** a 34-step puppeteer suite drives a real Chromium over
  DevTools protocol — boot, world start, joystick/jump/look/dodge, basic
  attack, projectiles, **all 90 abilities**, enemy AI, kill rewards, boss
  intro + phase transition + defeat, hero switching, pause tabs, minimap,
  damage numbers, arena/training modes, save/reload/continue, all four
  graphics presets, frame pacing, console/page errors, and the mobile
  layout + touch controls.
* **Runtime (Godot):** `godot --headless --path godot res://tools/smoke.tscn`
  → **53/53** checks (data, world, movement, abilities, AI, boss phases,
  hero switch, save/load, all 7 modes).
* **Website:** `docs/` is validated by `tools/validate.mjs` (section
  `== website (docs/) ==` — page references, `site.js` DOM ids, CSS class
  coverage, embedded-game references and an embedded-game-vs-source
  byte comparison) plus `node tools/sync-apk.mjs --check` (the APK served
  by the site must match the published version, size and SHA-256). A live
  browser suite drives the deployed page end to end: landing content,
  Play Now / nav "Play free" linking to the game page, the streaming
  download progress UI, and a 390×844 mobile pass (no overflow,
  hamburger nav).

---

## 7. Website, deployment & APK sync

### Layout

```
docs/                     ← GitHub Pages site root
├── index.html            ← landing page (hero, world, features, heroes, play,
│                           screenshots, updates, download, FAQ)
├── css/site.css  js/site.js
├── img/  screenshots/    ← app icon + SVG key art + real menu capture
├── ElementalLegends3.apk ← the APK the Download button serves
├── ElementalLegends3-Debug.apk
└── game/                 ← byte-identical copy of the playable game
```

### Deploying

GitHub Pages is configured to serve **`/docs` from `main`**, so deployment is:

```sh
git add docs && git commit -m "Update site" && git push origin main
# GitHub Pages rebuilds automatically (~30–60 s)
```

CI (`.github/workflows/ci.yml`) runs on every push/PR: static validator,
website-vs-APK integrity check, and deliverable presence checks.

### Keeping the APK download link correct

`tools/sync-apk.mjs` runs automatically at the end of
`android-app/build-apk.sh`. On every successful APK build it:

1. copies `android-app/dist/ElementalLegends3*.apk` into `docs/`,
2. rewrites `docs/index.html` — version, file size, SHA-256, and the
   release-tag download URL (so the button never points at a stale file),
3. refreshes the GitHub release asset (`gh release upload … --clobber`)
   so the mirror link matches too,
4. verifies every copy byte-for-byte.

```sh
node tools/sync-apk.mjs           # sync + rewrite + refresh release
node tools/sync-apk.mjs --check   # CI guard: site must match the build
```
