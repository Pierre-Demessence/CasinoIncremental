# Backlog

Next ID: B13

Everything not done yet. One line per item, with a `B<n>` ID that is never
renumbered or reused, and a pointer (file plus function or component name, not
a line number) where relevant. Delete an item in the same commit that
completes it, and bump `Next ID:` when adding one.

## Bugs

## Tech debt

- B2 Large numbers: money is a plain `number`; move to break_eternity.js before prices pass about 1e300 (`src/game/economy.ts`, `src/format.ts`).

## Ideas

- B3 Saving and offline progress: keep money and levels between sessions, and pay helpers for the time away (`src/game/economy.ts`).
- B4 Steam build: Electron wrapper, Steamworks binding, saves written to a file so Steam Cloud syncs them (see D3).
- B5 Phone layout: the landscape table is small on a portrait phone; give phones their own table arrangement, for example zones stacked vertically (`src/table/layout.ts`).
- B6 Shop UI framework: move the panel to Preact with signals, as in the other incremental games, once menus grow beyond the upgrade list (`src/ui/panel.ts`, see D4).
- B7 Show the helpers: draw a hand or a small character when a flipper or thrower acts, so automatic flips don't look like coins moving on their own (`Table.runHelpers`).
- B9 Casino floor, first reveal: the coin table alone in a lamp-lit room, the dice table revealing the floor, zooming in and out (plan: `docs/plans/casino-floor.md`).
- B10 Far tables show one payout total each instead of a popup per piece, as `docs/design/game.md` describes; until then the floor view shows every popup at a small size (`TableView.drawPopups`).
- B11 More tables of a game as an upgrade: each copy plays with all of its game's upgrades, which needs rules per table instead of one `Table` for every piece (`src/table/table.ts`, `src/table/floor.ts`).
- B12 Lamps at scale: one shadow pass per lit table grows with the floor, and a 16-texture-unit GPU cannot even build the shader past 13 shadow-casting lamps (measured with `bench.html?tables=14`, see D5), and 27 lit tables without lamp shadows still take 10–11 ms a frame on the Intel UHD 770 at its lowest quality level; beyond about a dozen tables, let only the watched table's lamp cast shadows and create every lamp up front so buying a table never recompiles shaders (`src/table/scene.ts`).
