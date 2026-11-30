# Backlog

Next ID: B9

Everything not done yet. One line per item, with a `B<n>` ID that is never
renumbered or reused, and a pointer (file plus function or component name, not
a line number) where relevant. Delete an item in the same commit that
completes it, and bump `Next ID:` when adding one.

## Bugs

## Tech debt

- B1 Engine gap: `Canvas2DRenderer` draws a `text` renderable's stroke over its fill, so outlined text looks thin; payout popups are drawn by hand in `TableView.drawPopups` instead.
- B2 Large numbers: money is a plain `number`; move to break_eternity.js before prices pass about 1e300 (`src/game/economy.ts`, `src/format.ts`).

## Ideas

- B3 Saving and offline progress: keep money and levels between sessions, and pay helpers for the time away (`src/game/economy.ts`).
- B4 Steam build: Electron wrapper, Steamworks binding, saves written to a file so Steam Cloud syncs them (see D3).
- B5 Phone layout: the landscape table is small on a portrait phone; give phones their own table arrangement, for example zones stacked vertically (`src/table/layout.ts`).
- B6 Shop UI framework: move the panel to Preact with signals, as in the other incremental games, once menus grow beyond the upgrade list (`src/ui/panel.ts`, see D4).
- B7 Show the helpers: draw a hand or a small character when a flipper or thrower acts, so automatic flips don't look like coins moving on their own (`Table.runHelpers`).
- B8 Move the table to 3D as D1 decides (plan: `docs/plans/3d-table-look.md`).
