# Decisions

Next ID: D7

Decisions where a reader of the code would ask "why this way and not X?" and
the answer is not in the code, a comment or `AGENTS.md`. A few lines each: the
decision, why, and the rejected alternatives someone would plausibly propose
again. Replace an entry when a decision is reversed; prune it once the code
makes it self-evident.

## D1 3D table drawn with three.js

The table is 3D, drawn with three.js: an orthographic camera tilted 60°
from the table's front edge, toon lighting, the Kenney art as textures, and
each kind of piece drawn as one instanced mesh. Measured in a throwaway
prototype (since deleted), it drew 20,000 moving pieces in about 3 ms per frame, where
flat 2D sprites took about 120 ms. It also gives real shadows and room for
shapes flat sprites fake badly (a roulette wheel, chip stacks, bending
cards). The orthographic camera keeps every piece the same size anywhere on
the table, and 60° keeps the flat layout readable. The camera moves between a
table view and the floor view at the same 60° tilt, so a zoom never changes
the angle. Tables and floor are lit plainly (Lambert) while pieces keep toon
shading.

Rejected:

- Flat 2D sprites with fake height: slower at scale, and no real shading.
- 3D shapes projected by hand onto Canvas2D: the slowest past about 1,000 pieces, and limited to simple shapes.
- A physics engine: see D2.
- An isometric diamond view: reads like a strategy game, not a casino table.
- 30° or 45° tilts: they flatten the felt and make pieces overlap more.

## D2 Results are decided before the animation

Each flip or roll picks its result from the game's random generator, then
plans an animation that lands on it (`src/anim/`). This keeps balance, saves,
offline progress and skipped animations exact, and lets animations change
speed freely. Rejected: simulating the motion and reading the face it lands on.

## D3 Steam through Electron, browser build kept

The game ships on Steam wrapped in Electron (with a Steamworks binding for
achievements and cloud saves), and the same build runs in a browser for a free
web demo. Electron is the most proven way to put a web game on Steam. Rejected:
Tauri (relies on the system web view, weaker on Linux and Steam Deck);
Godot or Unity (would drop the TypeScript stack, the engine and HTML menus).

## D4 Plain DOM for the shop panel during prototyping

The panel is built with plain DOM and updates only changed text. It is a
handful of buttons, so a UI framework would add a dependency for no gain yet.
Revisit when menus grow (see the backlog).

## D5 The casino floor is a lamp-lit card room

The floor is dark wood in a dark room; each owned table is lit by its own
spotlight, so it reads as an island of light, and empty spots wait in the
dark. The reveal then shows a room, not just more tables, and the look fits
the game's dark interface. The pools come from real spotlights: a glow
painted on the floor and felt was tried and looked flat. Lamp shades were
tried and dropped: at the 60° camera they hide the table behind. Compared on
the "Table look" page of the Claude Design canvas linked in `AGENTS.md`.

Measured with the dev bench (`bench.html`, every piece moving, synchronous
frame time with a pixel read after each frame, so a little above what the
game sees), table view / floor view, two tables, Intel UHD 770 at
1920 × 1080: lamp shadows on (levels 0–1) 7.6–10.6 / 10.5–11.2 ms, the
spread being run-to-run noise; off (level 2) 8.4–9.0 / 8.8–9.0 ms; off and
pixel ratio 0.75 (level 3) 6.3–6.5 / 6.2–6.3 ms, the only level under 8 ms.
The RTX 4080 takes 6 ms or less at every level up to 4K. 27 lamps without
shadows: 15 / 15 ms (level 2) and 10 / 11 ms (level 3) on the UHD 770 at
1080p, 3–4.6 ms at 4K on the RTX 4080. 27 lamps with shadows do not render
at all: each shadow-casting lamp takes a texture unit and a 16-unit GPU,
both of ours, holds 13 (B12).

Rejected:

- Toy diorama (bright tiles, chunky rims, a walled slab): reads slightly
  better on a full floor, but turns the game cartoony and loses the reveal.
- Casino carpet floor: a loud carpet competes with tiny pieces once zoomed out.
- Shadow-casting table rails and bodies: a lamp straight above threw a black
  halo of the rail on the floor, which the chosen look does not have, and the
  bigger shadow pass buys nothing visible. Only the pieces cast shadows.

## D6 No shader work when a table is bought

three.js builds a shader for each count of spot lights and of shadow-casting
spot lights, and a build stalls a frame. So both lamps exist and cast shadows
from the start, the dice lamp at intensity 0 and the dice table's meshes
hidden; buying the table only changes values. `TableScene.warmUp` compiles
every material at startup. Slow GPUs step down by resolution first, then lamp
shadows (`src/table/quality.ts`), accepting one recompile per step on a
machine that is already too slow.

Rejected:

- Creating the lamp and table when bought: a visible hitch at the reveal, the
  moment the game most needs to be smooth.
- Dropping lamp shadows for good: they are most of the lit look; only slow
  machines lose them.
