# Decisions

Next ID: D5

Decisions where a reader of the code would ask "why this way and not X?" and
the answer is not in the code, a comment or `AGENTS.md`. A few lines each: the
decision, why, and the rejected alternatives someone would plausibly propose
again. Replace an entry when a decision is reversed; prune it once the code
makes it self-evident.

## D1 3D table drawn with three.js

The table is 3D, drawn with three.js: a fixed orthographic camera tilted 60°
from the table's front edge, toon lighting, the Kenney art as textures, and
each kind of piece drawn as one instanced mesh. Measured in a throwaway
prototype (since deleted), it drew 20,000 moving pieces in about 3 ms per frame, where
flat 2D sprites took about 120 ms. It also gives real shadows and room for
shapes flat sprites fake badly (a roulette wheel, chip stacks, bending
cards). The orthographic camera keeps every piece the same size anywhere on
the table, and 60° keeps the flat layout readable.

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
