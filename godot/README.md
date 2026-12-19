# Elemental Legends — Godot 4 project

A native Godot 4.8 build of the same game: identical data tables
(`data/game-data.json`, generated from the web build by
`tools/export-data.mjs`), identical hero growth curve, identical ability
types, enemy AI archetypes and boss phases — implemented in GDScript.

Everything is created from code: `scenes/main.tscn` is the only scene, and
every node (terrain, sky, hero, enemies, bosses, HUD, touch controls) is built
at runtime by the scripts.

```
godot/
├── project.godot            autoloads: GameData, SaveSys, Synth, Game
├── scenes/main.tscn         the single scene (just a root node + main.gd)
├── export_presets.cfg       Android export preset (com.elementallegends.game)
├── data/game-data.json      shared content tables (generated)
├── scripts/
│   ├── main.gd              title → hero select → kingdom → mode flow, pause, death
│   ├── autoload/            game state, data tables, save/settings, audio synth
│   ├── ui/                  uikit widgets, HUD (joystick + 9 action buttons)
│   ├── world/world.gd       terrain, sky, water, props, structures, waves
│   ├── entities/            player, camera rig, enemy AI, phased bosses
│   ├── combat/              23 ability types, projectiles, damage model
│   └── entities/camera_rig.gd  third-person camera, shake, intro cinematics
└── tools/
    ├── smoke.gd / smoke.tscn   headless functional test (53 checks)
    └── ai_debug.gd / .tscn     ad-hoc AI debugging scene
```

## Run it

```sh
godot --path godot                    # editor
godot --path godot                    # F5 → main.tscn
```

## Test it (headless, no GPU)

```sh
godot --headless --path godot res://tools/smoke.tscn
# → 53/53 Godot smoke checks passed
```

The smoke test covers: data tables (15 elements / 12 heroes / 30 enemies /
10 bosses / 8 kingdoms), world build, movement, jump, dodge i-frames, all 90
abilities casting cleanly, projectile spawning, enemy aggro + damage, hero
switching, boss intro cinematic + phase transition + defeat, save/load, and
all 7 game modes spawning enemies.

## Export an Android APK

The preset `export_presets.cfg` is already configured
(package `com.elementallegends.game`, arm64 + armv7, min SDK 23).

1. **Install the export template** (once):

   ```sh
   # Editor → Manage Export Templates → Download and Install
   # or manually:
   mkdir -p ~/.local/share/godot/export_templates/4.8.stable
   # extract Godot_v4.8-stable_export_templates.tpz into that folder
   # so that android_release.apk sits at
   #   .../export_templates/4.8.stable/android_release.apk
   ```

2. **Point Godot at an Android SDK** (Editor Settings → Export → Android →
   Android SDK Path). The SDK needs `platform-tools`, `build-tools` and
   `platforms/android-35`.

3. **Export**:

   ```sh
   godot --headless --path godot --export-release Android dist/elemental-legends.apk
   adb install -r dist/elemental-legends.apk
   ```

   or use *Project → Export… → Android → Export Project* in the editor.

> **Status in this environment:** the export preset validates (Godot accepts
> the platform, package id and filters) and stops only at
> *"No export template found"* + *"Unable to find Android SDK package
> 'platform-tools'"* — both are downloads this sandbox does not perform
> (the template bundle alone is 1.35 GB at ~0.8 MB/s). Until then, use the
> ready-made APK in `../android-app/dist/ElementalLegends.apk`, which ships the
> same game (WebGL build) and is fully built and signed here.

## Porting notes

* `heroStatsAt()` in `js/data/heroes.js` and `GameData.hero_stats_at()` in
  `scripts/autoload/game_data.gd` implement the same growth curve
  (flat hp/mp/atk/def per level) — keep them in sync when rebalancing.
* Ability types are matched by name (`melee`, `projectile`, `field`,
  `turret`, `meteor`, …) so a data change in `data/game-data.json` flows into
  both engines without code changes.
* Audio is synthesised in both builds: `js/core/audio.js` (Web Audio) and
  `scripts/autoload/synth.gd` (AudioStreamWAV generated at startup).
