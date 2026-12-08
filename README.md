# AHMED-6: CITY OF SHADOWS

A mobile-first, open-world 3D night-city game that runs entirely in the
Android browser. HTML5 + CSS3 + JavaScript + Three.js (WebGL).
Black/red luxury visual identity, coastal night city, palm trees, Ferris
wheel, marina, helicopter, and a drivable black AHMED-6 sports car.

## Running the game

The game uses ES modules, so it must be served over HTTP (any static server
works — it cannot be opened as a local `file://` page):

```bash
cd ahmed-6-city-of-shadows
python3 -m http.server 8080
# then open http://localhost:8080 on the phone/browser
```

Hosting on GitHub Pages / any static host also works.

**Network requirement:** Three.js r160 is loaded from a CDN at startup
(jsDelivr, falling back to unpkg). No other network access is used — all
models, textures and sounds are generated procedurally in code. There are
**zero external asset files** in this project by design.

## Controls (touch)

| Control | Action |
|---|---|
| Left joystick | Walk / drive (up = gas, down = brake/reverse, left/right = steer) |
| Drag on screen | Rotate camera |
| ⤒ / ⚡ | Jump / sprint (hold) |
| E | Interact / start mission |
| 🚗 | Enter / exit vehicle (stop first to exit) |
| ✋ / 🛑 | Handbrake / full brake while driving |
| 🗺 / ⏸ | Map (tap to set a waypoint) / pause |

Desktop testing fallback: WASD + mouse drag, Space jump, Shift sprint,
E interact, F vehicle, M map, Esc pause.

## Feature status (honest inventory)

**Implemented**
- City: 6 districts, road grid with markings/intersections, sidewalks,
  ~250 merged buildings with randomized lit windows, signature AHMED-6 tower,
  distant skyline, world boundaries.
- Landmarks: rotating Ferris wheel, patrol helicopter with animated rotors,
  marina with docks + yachts, palm trees, streetlights, helipad, neon signs.
- Player: procedural character (black outfit, red dragon emblem), idle/walk/
  run/jump/fall/land procedural animation blending, camera-relative movement,
  collision vs buildings.
- Vehicle: enterable/drivable sports car, acceleration/brake/reverse/steering,
  visual wheel spin + steering, brake lights, headlight spotlight, chassis
  pitch/roll, collision response.
- Traffic (pooled, distance-activated, lane-keeping, turns, obstacle braking)
  and pedestrians (perimeter walkers, distance-activated).
- 4 missions (story goto, timed delivery, vehicle checkpoint race, landmark
  tour) with markers, beacon, rewards, retry on fail.
- HUD: health, money, district, mission panel + distance + timer, speedometer,
  interaction prompt, notifications. Minimap + full map with tap waypoints.
- Settings (graphics Low/Medium/High/Auto with FPS auto-adaptation, camera &
  joystick sensitivity, volumes, control & minimap visibility, fullscreen,
  reset) — all persisted. Save system (money, position, missions, health) —
  versioned, validated, persisted to localStorage.
- Audio: procedural WebAudio ambient music, engine loop, UI/checkpoint/
  crash/cash SFX, volume controls, gesture-gated start.
- Game states: menu / loading / playing / paused / map / error, with
  tab-visibility auto-pause and error screen.

**Known limitations (by design, not hidden)**
- Character and pedestrian animation is procedural limb rotation, not a
  skeletal animation system (no external animation assets exist).
- All audio is synthesized; there are no recorded sound assets.
- Vehicle physics is a light kinematic model, not a full rigid-body
  simulation (deliberate mobile-performance trade-off).
- localStorage is per-device/per-browser; clearing browser data clears saves.
- Three.js loads from a CDN, so first launch needs internet access.
- Health currently has no damage sources; the bar persists but is static.

## Project structure

```
index.html              entry point + all UI
css/style.css           black/red UI styling
js/main.js              boot, CDN loading, menu wiring
js/config.js            all tunable constants
js/utils.js             math + geometry merge helpers
js/save.js, settings.js persistence
js/audio.js             procedural WebAudio manager
js/input.js             touch joystick / buttons / keyboard
js/core/state.js        game state machine
js/core/game.js         orchestrator + main loop
js/world/               city, landmarks, water/sky, textures
js/entities/            character, player, vehicles, traffic, pedestrians
js/systems/             collision, camera, interaction, missions, HUD, minimap
```
