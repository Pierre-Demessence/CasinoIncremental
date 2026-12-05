# AGENTS.md

Agent operating notes for **Casino Incremental**: an incremental game about
games of chance (coin flips, dice, later cards and roulette) played on a 3D
table, built with Vite, strict TypeScript, three.js and the `@pierre/ecs`
engine. Steam is the main target; the same build runs in the browser.

## Commands

- Dev server: `npm run dev` (dev only: `?money=5000` starts with that much money; `?quality=0` to `?quality=3` pins a quality level with no automatic step-down; `window.__programCount()` reads the renderer's shader count, which a purchase must not change)
- Speed bench (dev only, not in the build): `/bench.html` on the dev server renders the scene with every piece moving and prints the GPU name and ms per frame for the table and floor views; params `?quality=0-3&w=1920&h=1080&dpr=1&tables=2-35` (`tables` lights that many spots)
- Build: `npm run build` (runs `tsc -b`, then `vite build`)
- Lint: `npm run lint` / `npm run lint:fix`
- Test: `npm test` / `npm run test:watch` / `npm run test:coverage`
- On this Windows machine, run Vitest from the `S:\…` path, never `s:\…`: a
  lowercase drive letter loads Vitest twice and every suite fails with
  "Cannot read properties of undefined (reading 'config')".

Run lint, test and build before considering work done.

## Layout

- `src/main.ts` — entry point: loads assets, wires the table, panel, input and frame loop.
- `src/game/` — pure rules: `economy.ts` (upgrades, prices, derived stats), `rate-meter.ts`.
- `src/anim/` — pure animation plans: a flip or roll is planned from an
  outcome already chosen, then sampled by time (`coin-flip.ts`, `dice-roll.ts`);
  `pose3d.ts` turns them into 3D poses.
- `src/table/` — the casino floor: `table.ts` owns the ECS world (rules only:
  coins, dice, payout popups), `view.ts` draws it with three.js (`scene.ts`,
  `pieces.ts`, `room.ts`: tables, plank floor, empty-spot outlines) and the
  popups on an overlay canvas (`popup.ts` sizes their text), `floor.ts` is the
  floor grid, the tables' footprints and the two framings, `focus.ts` is the
  view state (table, floor, the moves between) and the look it gives each
  frame, `quality.ts` steps the resolution and lamp shadows down on slow
  frames, `camera.ts` is the one camera for drawing, picking and popups,
  `layout.ts` holds each table's felt zone and the coin slots, `assets.ts`
  loads sprites and sounds, `palette.ts` holds the art colors.
- `src/ui/panel.ts` — money and the upgrade shop (plain DOM), beside the table canvas.
- `src/format.ts` — money and rate labels; `src/sound.ts` — sound effects.
- `src/assets/kenney/` — CC0 Kenney assets, with their license files.
- `src/style.css` — UI color tokens and layout.
- `bench.html`, `src/bench.ts` — dev-only speed bench, outside the build.
- `index.html` — Vite HTML entry; `%APP_NAME%` is replaced from `brand.json` at build time.
- `docs/` — `backlog.md` (everything not done, `B<n>` IDs), `decisions.md`
  (non-obvious decisions and why), `design/game.md` (the game as designed),
  `design/references/` (pictures of chosen looks),
  `plans/` (work in progress, deleted when finished).
- [Claude Design canvas](https://claude.ai/artifact/K6E5zGmJZcF6yBY94kHqjJ)
  (explorations of the table and casino-floor look).

## Engine

- Game logic uses [`@pierre/ecs`](../Entity-Cornponent-System-Engine), a sibling
  folder consumed via `file:`. Search its
  [engine-api doc](../Entity-Cornponent-System-Engine/docs/agent/engine-api.md)
  before writing a helper. Report engine gaps; don't patch the engine from here.
- CI checks the engine out at the commit pinned in `.github/workflows/ci.yml`;
  bump that ref when the game needs a newer engine.

## Conventions

- UI colors come from the tokens in `src/style.css`; table art colors come
  from `src/table/palette.ts`. Never hard-code a color elsewhere. The game has
  one dark look and does not follow the OS theme.
- Import from `@/…` instead of long relative paths.
- Co-locate tests with source as `<name>.test.ts`.
- 2-space indent, single quotes, semicolons (enforced by ESLint).
- ESLint (`@antfu/eslint-config`) sorts interface members with `id` and `name`
  first, and imports as one flat list; a comment line starts a new sorting
  partition.
- `erasableSyntaxOnly` is on: no constructor parameter properties or enums.

## Invariants

- Game rules pick every result (flip, roll) before its animation starts; the
  animation only plays it out. Never read a result back from an animation.
- World axes, in floor units: X is across the floor, Y is height above the felt,
  Z is the floor's depth (towards the player); the origin is the coin table's
  centre. A press is tested at the piece's own height (`FeltAt`),
  never at felt height, or the hit area misses the piece as drawn.
- The app name comes from `brand.json`; never hard-code it in `index.html`.
