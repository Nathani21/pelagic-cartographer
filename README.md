# Sirenwake

A browser-based maritime cartography game built with Vite, TypeScript, Three.js, and Vitest. Stay aboard a small skiff, chart coastal statues and ruins, read the first-person parchment map, and resist siren call hazards.

Live build: [sirenwake-nathani.vercel.app](https://sirenwake-nathani.vercel.app)

## Controls

- `WASD` or Arrow keys: throttle and steer the skiff
- `Q` / `E`: shift deck position
- `M`: toggle the first-person parchment map
- `Space`: resist siren pull while inside a hazard zone
- **Quality** menu (top right): Low, Medium or High, remembered for next time

## Features

- **Procedural skiff & horizon:** Tapered bow deck, gunwales, benches, outboard motor silhouette with motion vibration, bow lantern.
- **Water, sky and light:** Green water with sun glitter and waves moved on the GPU, reflecting a procedural sky with a low sun and soft clouds. The boat floats on the same waves the shader draws.
- **Runs on modest laptops:** Three quality levels, a frame counter, and a resolution that drops by itself when the game is slow.
- **Layered coastal landmarks & cliffs:** Statues (*Moai Ridge*, *Colossus Shoal*), ruins (*Pharos Ruin*, *Sunken Agora*), and multi-peak cliff clusters with charting progress rings and completion glow.
- **Diegetic navigation & hazards:** Pulsing siren rings, Web Audio engine and siren cues (unlocked on first gesture), and a framed parchment map complete with trail history and compass rose.
- **Multi-tab persistence:** Charted progress persists to `localStorage` under `sirenwake.chart.v1` with safe parsing and cross-tab merge helpers.

## Architecture

- `src/sim/`: Pure simulation, charting, siren, and storage logic (`boatSim.ts`, `mapChart.ts`, `sirenSim.ts`, `collisionSim.ts`, `chartStorage.ts`, `hudText.ts`, `quality.ts`) with no DOM or Three.js dependencies.
- `src/scene/`: Three.js visuals, one file each (light, sky, water, noise texture, mist and gulls, boat, parchment map, landmarks, siren rings, coast, camera).
- `src/input.ts` and `src/audio.ts`: keyboard state, and Web Audio engine and siren cues.
- `src/main.ts`: starts the renderer, runs the game loop, and saves the chart to `localStorage`.
- `tests/`: Vitest unit tests covering simulation steps, charting, siren resistance, collisions, HUD text, quality settings, waves, the noise texture, the page, and storage serialization/reset.

## Development

```bash
npm run typecheck
npm test
npm run build
```