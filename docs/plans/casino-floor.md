# B9 Casino floor: the first reveal

Status: B9.1–B9.4 done and committed; waiting for the user's checks (the room against the references, the reveal and zoom timing, the Floor button), then "finish" deletes this plan and B9 from the backlog.

## Goal

The game opens on one coin table alone in a lamp-lit dark room. Buying the
dice table pulls the camera back to show both tables lit and empty spots in
the dark; pressing a table zooms in on it, and a Floor button zooms back out.

## Acceptance criteria

- AC1 WHEN the game starts, THE screen shows the coin table alone under its lamp in a dark room: no dice zone, no lock, no empty-spot outline, no other table, no Floor button. It matches `docs/design/references/floor-look/close.png` (lamp pool, plank floor, rail, table body, coins). Check: screenshots at 1280 × 720 and 374 × 423 beside the reference.
- AC2 In a table view, the whole table and every piece at the top of its highest flight or hop stay on screen at every canvas size of `camera.test.ts`. Check: camera tests, for both tables.
- AC3 WHEN the dice table is bought, the empty-spot outlines appear and the camera pulls back to the floor view; then the dice table, its dice and its lamp appear together and the lamp fades in, replacing that spot's outline. At the end the screen matches `reveal.png` in the same folder. No die shows before its table. Check: `focus.test.ts`; screenshots mid-pull-back and at the end.
- AC4 The floor view keeps both owned tables whole, and part of each neighbouring spot, on screen at every canvas size of `camera.test.ts`. Check: camera tests.
- AC5 WHEN the player presses a table in the floor view (felt, rail or the front of its body), the camera zooms in to that table's view. A press on the floor or an empty spot does nothing, and no press in the floor view flips or rolls a piece. Check: `focus.test.ts` and the hit test's unit test; one real click in the browser.
- AC6 WHEN a table view is shown after the reveal, a Floor button shows at the stage's top-left; pressing it, or Escape, zooms back to the floor view. Before the dice table is bought, and while the camera moves, the button is hidden and Escape does nothing. Check: real clicks and key presses in the browser.
- AC7 Presses and sweeps do nothing while the camera moves, and a press held across a move starts no sweep after it. Check: `focus.test.ts`; the pointer handlers reset on every state change.
- AC8 Playing a zoomed-in table by hand behaves as today: a press flips or rolls the piece under it, a sweep plays every piece it crosses, and a die is hit where it is drawn. Check: the existing `table.test.ts` cases, moved to the new positions and the dice table's view.
- AC9 Helpers keep playing on every table whichever view is shown, and pay as today. Check: existing `table.test.ts` cases.
- AC10 Popups keep today's on-screen size in a table view and never drop below 14 px in the floor view. Check: unit test of the size rule; screenshot.
- AC11 Buying the dice table compiles no new shader. Check: in the dev game, the renderer's program count read through a dev-only hook is the same before the purchase and after the reveal.
- AC12 WHEN frames run slow (average below 45 fps over 2 s), the game steps down one level at a time, at least 2 s apart: pixel ratio 1, then lamps without their own shadows, then pixel ratio 0.75. It skips a level that changes nothing (pixel ratio 1 on a 1× screen), ignores frames over 100 ms, the first 3 s and the 2 s after a level change or a camera move, and never steps back up in a session. Check: `quality.test.ts`; a screenshot at the lowest level keeps AC1's look apart from sharpness and lamp shadows.
- AC13 Speed: with every piece moving, at least one level renders a frame of the table view and of the floor view in at most 8 ms on the Intel UHD 770 at 1920 × 1080. Check: the bench page, per level. WHEN no level meets it, B9.4 is blocked with the numbers.

## Design

**Floor layout** (`src/table/floor.ts`, pure). A grid of 7 × 5 spots, 1700 apart across and 1150 deep, in floor units (one unit is today's world unit). The coin table takes the centre spot (column 3, row 2), the dice table the spot to its right. Owned spots come from the economy (`diceTable > 0`). These sizes are the reference renders' values; the canvas marks them as samples, and AC2 and AC4 hold for them.

**Rules stay in one `Table`.** Pieces stay in one ECS world; only their coordinates move to floor units. `COIN_ZONE` and `DICE_ZONE` in `layout.ts` become each table's felt, and `coinSlot` spreads the 4 × 3 coins 250 × 170 apart around the coin table's centre, so the first coin sits about 125 off-centre and `layout.test.ts`'s "near the middle" bound grows to match. `WORLD_W`, `WORLD_H` and `RIM` go away. Per-table rules wait for table copies (B11).

**Camera framing** (`camera.ts`). A framing is a centre at felt height and a view box in screen units, as today's 1280 × 720. `frameCamera(camera, framing, cssW, cssH)` replaces `fitCamera`: it moves the camera to the centre plus today's 60° offset and keeps the fit rule (the box shows whole, the other axis grows). `CAMERA_TARGET` goes away. Table view: the table's centre, a 1520 × 912 box, which is `close.png`. Floor view: the owned tables' centre; the box is their span across plus 3700 wide, and their span in depth times sin 60° plus 1700 high, which gives `reveal.png` for two tables. Pieces are 16% smaller on screen than today, as in the reference. Picking and popups use the same camera, as now.

**View states** (`src/table/focus.ts`, pure, sampled by time like `src/anim/`):

```mermaid
stateDiagram-v2
  [*] --> CoinTable
  CoinTable --> Reveal: dice table bought
  Reveal --> Floor: pull back 1.6 s, then dice lamp fades in 0.6 s
  Floor --> ZoomIn: press a table
  ZoomIn --> Table: 0.7 s
  Table --> ZoomOut: Floor button or Escape
  ZoomOut --> Floor: 0.7 s
```

It returns the framing to draw (smoothstep-eased between the two ends), whether the outlines show, and each table's lamp level. The view draws a table, its pieces and its popups only while its lamp level is above 0. Input is routed by state: a table view sends presses to `Table` as today; the floor view hits a table when the press point at felt height or at floor height falls inside its footprint; a move ignores everything. `main.ts` clears its last pointer point on every state change. Timings are constants tuned at B9.2's check.

**Room look** (`src/table/room.ts`, `scene.ts`), values from the throwaway scene behind the references:

- Table 1200 × 660, corners rounded `max(20, 150 − inset)`. Rail: the outline minus the outline inset 56, extruded from −22 up by 38 (coins) or 62 (dice), bevel 3. Felt: outline inset 52, from −20 up to 0. Body: outline inset 40, from −200 up by 170. Floor at −200.
- Floor: one plane far wider than any view, a 512² drawn texture of eight plank rows 64 tall alternating `#2f2015`/`#261910` on `#2a1c12`, with a 3-wide `#140c07` joint at x = row × 197 mod 512, repeated every 600 units.
- Empty spots: one instanced mesh of a 1200² plane at −199, textured with a rounded rectangle 1180 × 640, radius 140, stroke 10, `rgba(200, 150, 90, 0.4)`.
- Materials: tables and floor `MeshLambertMaterial`; pieces keep their toon material. Felt `#2a9a5c` (coins) and `#2a68a8` (dice), rail `#7a4520`, body `#3a2414`, background `#050302`. All in `palette.ts`; the two felts pass the `color-pairs` check.
- Lights: ambient `#ffe8c8` at 0.07; a sun from `TOWARD_LIGHT` at 0.15 casting shadows, its shadow box following the framing; one `SpotLight` per table, `#ffcf8a`, intensity 5.5, distance 0, angle 0.44, penumbra 0.7, decay 0, 1500 above the table centre, casting 2048² shadows, bias −0.0005. `PCFShadowMap`, as today (three 0.187 has no soft variant).

**No stall at the reveal.** three.js builds a shader per count of spot lights and of shadow-casting spot lights, and hidden objects don't count. So both lamps exist and cast shadows from the start, the dice lamp at intensity 0 until bought. The dice table's meshes are hidden instead. The idle dice lamp's shadow pass is part of the measured cost.

**Weak GPUs.** This machine has an Intel UHD 770 beside the RTX 4080, about Steam Deck class or below, so the speed check runs on real weak hardware. Slow machines are handled by the step-down of AC12 (`src/table/quality.ts`): resolution first, since the lamps cost per pixel, then the lamps' shadow passes. A step recompiles shaders once; that hitch is accepted on a machine already too slow. A display under 45 Hz reads as slow; that is rare and costs only sharpness. A dev-only `?quality=<0–3>` pins a level. A dev-only bench page (`bench.html`, outside the build) renders the real scene with 12 coins and 6 dice per coin and dice table moving every frame, times 200 frames with a pixel read after each so the GPU work counts, and prints the GPU name. `?tables=<n>` lights the first n spots (half coin, half dice tables) to measure D5's 27-lamp case; `?quality=` applies.

**Edge cases.** A resize mid-move refits every frame. A hidden tab clamps the step as today, so a move resumes. Phones keep the current letterbox (B5). On windows wider than 16:9 the next table's edge can show in a table view and its pieces can be pressed; that is harmless. The Floor button is hidden when it does nothing; focus then returns to the page.

**Removed:** the locked dice zone (`felt.ts`, `GameAssets.lock`, `lock_closed.png`, their palette entries), the felt texture with zone markings, and the `ShadowMaterial` plane.

## Checklist

### B9.1 The lit room with both tables

- [x] `floor.ts` with tests (spots, owned spots, footprints, both framings); `layout.ts` zones and coin slots in floor units; `layout.test.ts` and `table.test.ts` moved to them.
- [x] `camera.ts` framing and `frameCamera`; `camera.test.ts` covers AC2 and AC4.
- [x] `room.ts`, `scene.ts`, `view.ts`, `palette.ts` as in Design; popup size rule (AC10) with a test; removals as listed; `color-pairs` check on the felts.
- [x] `main.ts`: the coin table's view at start; buying the dice table shows the outlines and snaps to the floor view with the dice lamp on, where presses still play pieces (B9.2 replaces both).
- [x] `AGENTS.md`: layout lists `floor.ts` and `room.ts` and drops `felt.ts`; the World-axes invariant says floor units.
- [x] Check: lint, tests, build; screenshots at 1280 × 720 and 374 × 423 at start and after buying the dice table (`?money=5000`), beside `close.png` and `reveal.png`.

Visible after: the game opens on the coin table alone in the dark room; buying the dice table jumps to both lit tables among empty spots.
Needs you: judge the room against the two reference pictures (at the end).
Decided during the run: the floor view's width margin is 3700 (box width = span across + 3700), not 2500. `reveal.png` shows a 1200-wide table at about 355 of 1600 px, so the visible width is about 5400 units, which is 1700 + 3700. The height formula (depth span × sin 60° + 1700) is unchanged and its box is always narrower than the canvas, so it only matters on very wide windows. AC4 holds (`camera.test.ts`). To change it, edit `FLOOR_MARGIN` in `src/table/floor.ts`.
Decided during the run: the tables cast no shadows (only the felt receives the pieces' shadows). A lamp straight above a table threw a black halo of the rail onto the floor around it, which `close.png` does not show. The alternative, shadow-casting rail and body, costs a bigger shadow pass for no visible gain. To change it, set `castShadow` in `createTable` in `src/table/room.ts`.
Decided during the run: the popup size rule keeps today's size in a table view and blends in the 14 px floor continuously as the view box grows from the table box to twice its width (`popupFontPx` in `src/table/popup.ts`), so B9.2's zoom never jumps the text size.
Decided during the run: the sun's and lamps' shadows are drawn at intensity 0.5 (`SHADOW_INTENSITY` in `src/table/scene.ts`). At full intensity an airborne piece left a black blob where the two shadows overlap, while `close.png` shows faint ones. To change it, edit that constant.
Decided during the run: `TableScene.warmUp` compiles every material and uploads the piece and outline textures at startup, and the outlines hide with an instance count of 0 rather than `visible = false`, so the reveal compiles no shader (program count 5 before and after the purchase).

### B9.2 Camera moves between the floor and a table

- [x] `focus.ts` with tests covering AC3, AC5 and AC7; the floor-view hit test with a unit test.
- [x] `main.ts` routes input by state; the Floor button (a real `<button>` labelled "Floor", class `floor-button` built from the same tokens as `.upgrade`) and Escape; a dev-only hook exposing the renderer's program count (AC11).
- [x] Docs: `AGENTS.md` layout lists `focus.ts`; D1 says the camera moves between a table view and the floor view at the same 60° tilt, and that tables are lit plainly while pieces keep toon shading; `docs/design/game.md` names the Floor button and Escape.
- [x] Check: lint, tests, build; in the browser, real clicks and keys for AC5 and AC6, AC11's program count, screenshots mid-reveal and at its end.

Visible after: the full reveal, zooming in by pressing a table, and back out with Floor or Escape.
Needs you: watch the reveal and the zooms, and judge their timing and the Floor button (at the end).
Decided during the run: the zooms and the pull-back blend the framing's centre and view box linearly, smoothstep-eased (`blend` in `src/table/focus.ts`); the Design's timings (1.6 s pull-back, 0.6 s lamp fade, 0.7 s zooms) are kept as they are (`PULL_BACK_MS`, `LAMP_FADE_MS`, `ZOOM_MS`), and the user judges them at the end. The alternative is a geometric blend of the box, which keeps the apparent zoom speed steadier. To change it, edit `blend` or the constants.
Decided during the run: the empty-spot outlines stay on in the table views after the reveal (the room does not change when zooming), and the floor hit test is `tableUnder` in `src/table/floor.ts`.
Decided during the run: the Floor button sits 16 px from the stage's top-left (8 px on a phone), over the canvas, where it covers only background or a neighbouring spot's outline, never the table, at 1280 × 720 and 390 × 844. To change it, edit `.floor-button` in `src/style.css`.

### B9.3 Slow GPUs step down

- [x] `quality.ts` with tests covering AC12; `view.ts` applies the level; `?quality=` dev pin.
- [x] `AGENTS.md`: layout lists `quality.ts`; Commands lists `?quality=` beside `?money=`.
- [x] Check: lint, tests, build; a screenshot at level 3.

Visible after: nothing on a fast machine; a slow one gets a softer picture instead of a stutter.
Needs you: nothing.
Decided during the run: the popups' overlay canvas keeps the screen's pixel ratio at every level, so payout text stays sharp and placed by the same camera; only the 3D canvas follows the level (`setQuality` in `src/table/view.ts`). The alternative is to lower the overlay with the level, which saves almost nothing since it is mostly empty. To change it, size the overlay from `pixelRatioFor` in `resize`.
Decided during the run: `QualityMonitor` judges non-overlapping windows of 2 s of counted play (frames over 100 ms are left out of the window and the clock still runs), and skips any level whose pixel ratio and lamp shadows equal the current level's on this screen, so it also stops stepping where nothing more would change (`src/table/quality.ts`). To change it, edit `stepDown` or the constants at the top of the file.
Decided during the run: the dev pin `?quality=<0-3>` applies its level at startup, so a pinned level above 1 compiles the lamp-shadow-free shaders on the first frame instead of in `warmUp`; the program count at level 3 is 9 and stays the same across the purchase. Automatic steps recompile once, as the Design accepts.

### B9.4 Speed check of the lit floor

- [x] `bench.html` and `src/bench.ts` as in Design.
- [x] Runs at each level, table and floor views: RTX 4080 at 1920 × 1080 and 3840 × 2160; UHD 770 at 1280 × 800 and 1920 × 1080; both GPUs with `?tables=27`. For the UHD 770, set the Windows per-app graphics preference of the test browser to Power saving (`HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, value named by the browser's path, data `GpuPreference=1;`), check that the bench reports an Intel GPU, and delete the value after. If the browser still reports the RTX 4080, record that and stop.
- [x] Record the numbers in D5, replacing "not yet measured on a weak GPU". D5's "27 real lights cost about 0.4 ms" came from the throwaway scene's full-floor view, where the lamps cast no shadows of their own; replace it with the `?tables=27` numbers with lamp shadows on (levels 0–1) and off (level 2), and say which is which. Update B12 if those numbers change its case; `AGENTS.md` Commands names the bench page.

Visible after: nothing: a dev-only page.
Needs you: nothing (the graphics setting is approved with the plan).
Decided during the run: the bench's `?w=` and `?h=` are the canvas in CSS pixels, so at level 0 and `?dpr=1` (the default) they are the drawing buffer; lower levels shrink the buffer by `pixelRatioFor`, as the game does at 1×. `?tables=<n>` (2 to 35) lights the game's own two tables plus the first n − 2 other spots in grid order, alternating coin and dice tables; each coin table holds 12 coins and each dice table 6 dice, all moving. The extra tables, lamps and pieces are built in `src/bench.ts` from `createTable`, `createLamp` and `Pieces`; the game gained only the exports `createLamp`, `setLampCastsShadow` and `framingOfCentres`. The 27-table runs use 1920 × 1080 on both GPUs (plus 3840 × 2160 on the RTX 4080 at levels 2–3). To change it, edit `src/bench.ts`.
Decided during the run: 27 lamps with their own shadows cannot be measured: three.js gives each shadow-casting lamp a texture unit and both GPUs expose 16, so the shaders fail to build from 14 lit tables on (`bench.html?tables=14&quality=0` reports `shaderErrors`); 13 is the most that builds. D5 and B12 say so, and the 27-lamp numbers are for level 2 and 3 (lamp shadows off). AC13 holds at level 3 only (UHD 770, 1920 × 1080: 6.5 ms table view, 6.2 ms floor view); levels 0 to 2 miss it in the floor view (8.8–11.2 ms).
