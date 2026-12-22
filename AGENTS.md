# AGENTS.md

## Project

kebaboom — an arcade arena-survival roguelite built for the web. Physics-driven bomb combat, satisfying explosions, and short addictive runs.

See [docs/prd.md](docs/prd.md) for the full product requirements.

## Stack

- TypeScript + Vite
- Three.js (rendering)
- Rapier (physics)
- Howler.js (audio)
- Zustand (state)
- Tween.js (animation)
- Three.js GPU particles

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — typecheck + production build
- `npm run preview` — preview the production build
- `npm run typecheck` — run `tsc --noEmit`
- `npm test` — run the headless simulation test (`tsx tests/sim-headless.ts`)

## Conventions

- TypeScript strict mode (verbatim module syntax, no unused locals)
- Hybrid 2D/3D art: cel-shaded 3D (3-step `gradientMap` + ink-outline shells), hand-painted procedural canvas textures, ACES tone mapping, UnrealBloom + grain/vignette/chromatic-aberration post pass
- Fixed-timestep physics (60 Hz accumulator) decoupled from render loop
- Three.js r185: use `THREE.Timer` (not `Clock`) and `PCFShadowMap` (not `PCFSoftShadowMap`)
- Zustand stores use the vanilla entrypoint (`zustand/vanilla`) — no React
- No comments unless they explain non-obvious intent

## Architecture

The simulation is split from rendering so the same game logic runs headless in Node (the multiplayer server) and in the browser.

- `src/game/sim/` — headless, THREE-free simulation (no DOM, no audio, runs in Node)
  - `simulation.ts` — `Simulation`: owns physics world, player/enemies/bombs, waves, score, bounds, bomb throw + explosion logic; emits events (wave start/clear, enemy killed, explosion, player damaged, bomb thrown)
  - `player.ts` / `enemy.ts` / `bomb.ts` — `SimPlayer` / `SimEnemy` / `SimBomb`: rapier bodies + game state, driven by `PlayerInput`; no meshes
  - `waves.ts` — escalating waves, boss every 5th, spawn queue (injectable RNG for reproducibility)
  - `types.ts` — `Vec3` / `PlayerInput` / `SimPhysics` / `SimBody` interfaces (physics is dependency-injected)
  - `events.ts` — `SimulationEvents` + `ExplosionOptions`
- `src/game/Physics.ts` — client `SimPhysics` adapter over `@dimforge/rapier3d`
- `src/server/nodePhysics.ts` — Node `SimPhysics` adapter over `@dimforge/rapier3d-compat` (`await NodePhysics.create()`)
- `src/game/views/` — THREE meshes reconciled to sim entities by id (`PlayerView` / `EnemyView` / `BombView` / `Views`)
- `src/game/Game.ts` — client orchestrator: builds `PlayerInput` from keyboard/mouse, runs the fixed-step sim loop, syncs views/HUD/juice
- `src/game/Particles.ts` — additive shader particle pool (client-only), irregular hand-painted splat shader
- `src/game/Art.ts` — toon material factory, ink-outline shells, vertex jitter (client-only)
- `src/game/textures.ts` — deterministic procedural canvas textures: painted floor/walls, sky dome, signs, scorch/chalk decals (client-only)
- `src/game/Input.ts`, `Sfx.ts` (WebAudio), `Camera.ts`, `Arena.ts`, `Renderer.ts` — client-only
- `src/game/Renderer.ts` — `EffectComposer`: RenderPass → UnrealBloomPass (threshold 1.15) → stylize ShaderPass (vignette, grain, chromatic aberration) → OutputPass
- `src/game/Arena.ts` — painted floor/walls, sky dome, props, chalk decals, dust; `explodeFx()` scorch decal + shockwave ring
- `src/state/gameStore.ts` — HUD state (hp/wave/score/bombs); DOM in `src/main.ts` subscribes

## Deployment (production)

- Live: **https://kebabom.awislabs.com** — nginx on `ubuntu@43.134.175.91` (Node 22, npm 10.9.9)
- Docroot: `/var/www/kebaboom/dist` (nginx site `kebabom.awislabs.com`, Certbot TLS). `/api/` proxies to the scoreboard API on `127.0.0.1:3100` (`kebaboom-scoreboard.service`, runs `src/server/scoreboard.mjs`, SQLite at `/var/www/kebaboom/scoreboard.db` — never delete it)
- Deploy: push to `main`, then on the box run `/var/www/kebaboom/deploy.sh` — it fetches `main`, `npm install`, `npm run build`, atomically swaps `dist`, and restarts the scoreboard service. No nginx reload needed (static files only)
- `deploy.sh` uses `npm install`, not `npm ci`: the lockfile resolves cleanly under local npm 11 but not the box's npm 10.9.9
- Verify after deploy: `curl https://kebabom.awislabs.com/` and `curl "https://kebabom.awislabs.com/api/scores?scope=all&limit=3&tz=480"` should both return 200

## Controls (desktop)

- WASD move · Shift sprint · Space jump
- Left click throw bomb · Right click dash
- Mouse aims (bomb lands at the ground point under the cursor)

