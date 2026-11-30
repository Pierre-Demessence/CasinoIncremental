# AGENTS.md

Agent operating notes for **Casino Incremental**: a 2D incremental game about
games of chance (coin flips, dice, later cards and roulette), built with Vite,
strict TypeScript and the `@pierre/ecs` engine. Steam is the main target; the
same build runs in the browser.

## Commands

- Dev server: `npm run dev` (dev only: `?money=5000` starts with that much money)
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
  outcome already chosen, then sampled by time (`coin-flip.ts`, `dice-roll.ts`).
- `src/table/` — the felt: `table.ts` owns the ECS world (coins, dice, payout
  popups), `view.ts` draws it, `layout.ts` holds world sizes and zones,
  `assets.ts` loads sprites and sounds, `palette.ts` holds the canvas art colors.
- `src/ui/panel.ts` — money and the upgrade shop (plain DOM).
- `src/format.ts` — money and rate labels; `src/sound.ts` — sound effects.
- `src/assets/kenney/` — CC0 Kenney assets, with their license files.
- `src/style.css` — UI color tokens and layout.
- `index.html` — Vite HTML entry; `%APP_NAME%` is replaced from `brand.json` at build time.
- `compare.html` + `src/compare/` — throwaway page (dev server, `/compare.html`)
  comparing today's flat look with two 3D looks; not in the build. The only
  user of the `three` dev dependency: delete both once a look is chosen.
- `docs/` — `backlog.md` (everything not done, `B<n>` IDs), `decisions.md`
  (non-obvious decisions and why), `design/game.md` (the game as designed),
  `plans/` (work in progress, deleted when finished).

## Engine

- Game logic uses [`@pierre/ecs`](../Entity-Cornponent-System-Engine), a sibling
  folder consumed via `file:`. Search its
  [engine-api doc](../Entity-Cornponent-System-Engine/docs/agent/engine-api.md)
  before writing a helper. Report engine gaps; don't patch the engine from here.
- CI checks the engine out at the commit pinned in `.github/workflows/ci.yml`;
  bump that ref when the game needs a newer engine.

## Conventions

- UI colors come from the tokens in `src/style.css`; canvas art colors come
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
- The app name comes from `brand.json`; never hard-code it in `index.html`.
