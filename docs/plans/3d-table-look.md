# B8 Move the table to 3D (D1)

Status: B8.1–B8.6 done except deleting this plan; waiting for the user to say "finish".

## Goal

The game's table is drawn as D1 decides: a 3D table seen through a fixed angled camera (60°), with toon lighting, real shadows and one instanced mesh per kind of piece. Pressing, sweeping, payout popups, sounds and the locked dice zone work as they do today. The comparison page is gone.

The look is the one chosen on the comparison page (`/compare.html`, look C at 60°, full table). Only the payout popups and the locked dice zone have not been seen in 3D; the gate after B8.4 is where the user judges them.

New runtime dependency, approved by this plan: `three` (already installed as 0.187.x; moves from `devDependencies` to `dependencies`; `@types/three` stays a dev dependency).

## Acceptance criteria

- AC1 WHEN the game loads, THE SYSTEM SHALL show the table as the comparison page's full-table look C at 60°, with the whole 1280 × 720 table visible at any window size (letterboxed). Check: screenshot beside `/compare.html` (C, 12 + 6) at 1280 × 720, before B8.6 deletes the page.
- AC2 WHEN the pointer presses on a coin or a die as drawn, including the back half of a die's top face, THE SYSTEM SHALL flip or roll that piece. Check: unit test pressing the screen point of a spot 15 units behind the centre of a resting die's top face (a press tested at felt height misses it), plus a real mouse click in the browser.
- AC3 WHEN the button is held and the pointer sweeps across coins, THE SYSTEM SHALL flip every coin crossed. Check: the existing sweep test adapted to the new press API, plus a real drag in the browser.
- AC4 THE SYSTEM SHALL still pick every result before its animation and pay at landing, and a die ends with its outcome face up. Check: existing `table.test.ts` and `pose3d.test.ts` assertions unchanged in meaning.
- AC5 WHEN a heads lands or a die settles, THE SYSTEM SHALL show a `+$n` popup that rises and fades, readable over the felt. Check: screenshot mid-popup.
- AC6 WHILE the dice table is not bought, THE SYSTEM SHALL show the dice zone dimmed with the lock icon; WHEN it is bought, the veil and lock disappear. Check: screenshots with and without `?money=5000`.
- AC7 THE SYSTEM SHALL still emit `coinLand` when a coin lands and `diceThrow` when a roll starts. Check: new table test counting `sound` events.
- AC8 THE SYSTEM SHALL keep every piece in view at its highest point of flight, at 1280 × 720, 1280 × 800 and a phone portrait stage. Check: unit test projecting the felt corners and the highest flight points through the fitted camera.
- AC9 WHEN WebGL is unavailable, THE SYSTEM SHALL show the existing "failed to load" message. Check: browser run with `getContext` stubbed to return `null`.
- AC10 WHEN the plan is finished, `three` is in `dependencies`, `compare.html` and `src/compare/` are gone, no doc names them, and `npm run lint`, `npm test`, `npm run build` pass with no new warnings and `npm audit` shows nothing new.

## Design

- **World axes** (as `pose3d.ts` already has): X is the table's x, Y is height, Z is the table's y (towards the player). One felt unit is one world unit.
- **Camera** (`src/table/camera.ts`): one three.js `OrthographicCamera` serves drawing, picking and popup placement, so the pointer can never disagree with the picture. Its math (`project`, `unproject`) needs no WebGL, so it is unit-tested in jsdom. Elevation 60°, looking at (640, 30, 360). The frustum contains the 1280 × 720 view box and grows on the other axis to fit the canvas ("contain", like today's letterbox). The clear color is `palette.woodDark`, as on the comparison page. Constants and the light direction move here from `src/compare/scene.ts`. Rejected: the engine's `camera-3d` module (orthographic `Camera3D`, `screenPointToRay`, `worldToScreen`), which works, but would be a second camera that must be kept equal to the one three.js draws with.
- **Poses**: `src/anim/pose3d.ts` (moved, with its test) gains `coinRestPose` and `dieRestPose` for pieces not in a play. The view reads each piece's `Body`, `Coin`, `Die` from `Table.world` and calls `coinPose3D` / `diePose3D` with the play's `elapsedMs`, or the rest pose. The ECS world keeps rules only: no render components. The engine's `Scene3DRenderer` is not used: it keeps one object per entity, and D1 needs one instanced mesh per kind.
- **Pieces and scene** (`src/table/pieces.ts`, `felt.ts`, `scene.ts`): the atlases, geometries and felt texture from `src/compare/three-view.ts` and `scene.ts`, sized to the economy's maximum (12 coins, 6 dice), with `mesh.count` set to the pieces that exist. Art is cut from the game's own atlases as `buildPieceArt` does today. These are adapted copies: the comparison page keeps its own until B8.6 deletes it, because AC1 compares against it.
- **Picking**: `type FeltAt = (height: number) => Point` is the felt point under the pointer for a point that high above the felt. `Table.pressAt` and `pressAlong` take it and test coins at the coin's mid-height and dice at the die's mid-height (from `pose3d.ts` constants), with the same 38-unit `HIT_RADIUS`. Why: seen at 60°, a press tested at felt height centres the hit area on the die's base, so the back half of its top face (drawn about 33 units further back) misses; at mid-height the hit area is centred on the die as drawn. For a coin the difference is negligible. `pressAlong` interpolates both ends per height, which is exact for an orthographic camera.
- **Popups**: drawn by hand on a transparent 2D canvas over the WebGL canvas, positioned with the camera's `project`, in the stroke style `view.ts` has today. `pay()` anchors the popup at the piece's own felt position (no more `y - 40` screen shift), and `Body.z` is its height above the felt.
- **Locked zone**: a dark veil plane and the lock icon lying on the felt over the dice zone, hidden once dice are unlocked.
- **Colors**: the light color (`comparePalette.light`) moves to `palette.ts`; the veil and popup colors are already there.
- **Bundle**: three makes the app's script about 608 kB (160 kB compressed), measured by building the comparison page, which trips Vite's 500 kB warning. Splitting does not help, since the first frame needs three; `build.chunkSizeWarningLimit` in `vite.config.ts` rises to 700 kB with a comment saying why.
- **Resize**: keep `TableView`'s `ResizeObserver` and pixel-ratio watch, for both canvases.
- **Failure**: renderer creation happens inside `start()` in `main.ts`, so its `catch` shows the load error.
- **Out of scope**: phone-specific layout stays B5.

## Checklist

- [x] **B8.1 Poses move into the game, with rest poses.**
  - `git mv src/compare/pose3d.ts` and its test to `src/anim/`; update every importer (the comparison page still builds until B8.6); the header comment describes the game's 3D world, not the comparison page.
  - Add `coinRestPose(face, home)` and `dieRestPose(face, angle, at)`. Tests: a rest die shows its face on top (`topFace`) and sits at `DIE_EDGE / 2`; a rest coin equals the end pose of a flip (same position, same rotation up to sign).
  - Check: `npm test`, `npm run lint`, `npm run build`.
  - Visible after: nothing: the poses are used from B8.3.
  - Needs you: nothing.
- [x] **B8.2 Camera, fit and picking math.**
  - `src/table/camera.ts`: the elevation, distance and light direction; a function that creates the camera; `fitCamera(camera, cssW, cssH)`; `feltAt(camera, px, py, cssW, cssH, height)`; `screenOf(camera, point3D, cssW, cssH)`.
  - Tests for AC8, and for AC2's geometry: the spot behind a die's top-face centre maps within `HIT_RADIUS` at mid-height and outside it at felt height.
  - Visible after: nothing: pure math, used from B8.3.
  - Needs you: nothing.
- [x] **B8.3 The 3D table replaces the flat one.**
  - `pieces.ts`, `felt.ts`, `scene.ts` as in Design; rewrite `view.ts` as the three.js `TableView` (same role: `draw`, pointer to felt, resize); update `main.ts` pointer handlers to pass a `FeltAt`; move `three` to `dependencies`; raise the chunk warning limit.
  - `Table.pressAt` / `pressAlong` take a `FeltAt`; update `table.test.ts`; add the sound-event test (AC7) and the die-top press test (AC2).
  - Browser check (headless, real mouse): AC1 against `/compare.html`, AC2 and AC3 by click and drag, AC8 at the three sizes, AC9. Use `?money=5000` for dice. Run `npm audit`.
  - Visible after: the game is 3D, with working press and sweep; payout popups and the dice lock are missing until B8.4.
  - Needs you: nothing.
- [x] **B8.4 Payout popups and the locked dice zone in 3D.**
  - The overlay canvas and projected popups (AC5); the veil and lock plane (AC6); the `pay()` anchor change. Screenshots at desktop (1280 × 720) and phone (390 × 844) width: mid-popup, dice locked, dice unlocked with 6 dice in flight.
  - Visible after: popups and the lock are back, in 3D.
  - Needs you: the gate: play the game. Check that popups read well, the lock reads as locked, pressing and sweeping feel right at the angle, and nothing feels slower than before. (stops the run)
- [x] **B8.5 Remove the flat leftovers.** Mechanical; check: `npm run build`, `npm test`, `npm run lint`, and a grep for the removed names.
  - `Table`: the `Position`/`Rotation`/`Scale`/`Renderable`/`RenderOrder` registrations and writes, `PERSPECTIVE`, `AIRBORNE_ORDER`, `ShadowDef` and `Shadow`; `palette.shadow` (moved to B8.6: the comparison page still reads it until its deletion); the `Canvas2DRenderer` import; stale comments on `Body`.
  - Delete backlog B1: it is about `Canvas2DRenderer` text, which the game no longer uses.
  - Visible after: nothing: dead code only.
  - Needs you: nothing.
- [x] **B8.6 Docs, comparison page removal, finish.**
  - Delete `compare.html` and `src/compare/`.
  - `AGENTS.md`: the intro (a 3D table), the Layout lines for `src/anim`, `src/table`, `src/ui`, and the removed compare entry; one invariant line for the world axes and that picking uses the piece's own height. Under 200 lines.
  - `docs/design/game.md`: it names no flat look today; add one line that the table is seen from the player's seat at an angle and the player presses what they see, only if the doc then reads right.
  - Retake `docs/screenshot.png` (README embeds it); README text stays (load the `user-docs` skill if it must change).
  - Delete backlog B8.
  - Finish per `plans.instructions.md`: add to `docs/decisions.md` only what passes its test, delete this plan in the final commit and name its path in the message.
  - Visible after: nothing new; the README screenshot shows the 3D table.
  - Needs you: say "finish" after reviewing. (at the end)
