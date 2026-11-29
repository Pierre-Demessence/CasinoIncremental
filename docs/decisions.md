# Decisions

Next ID: D5

Decisions where a reader of the code would ask "why this way and not X?" and
the answer is not in the code, a comment or `AGENTS.md`. A few lines each: the
decision, why, and the rejected alternatives someone would plausibly propose
again. Replace an entry when a decision is reversed; prune it once the code
makes it self-evident.

## D1 2D table drawn on a canvas, not 3D

The table is 2D, seen from above with fake height (sprites rise and grow, a
shadow stays on the felt). 2D reads clearly when many coins and dice move at
once, stays cheap with hundreds of pieces, and has plenty of ready-made art
(Kenney packs). Rejected: three.js with a physics engine; real tumbling looks
richer, but it is harder to read, heavier to run and harder to make pretty.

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
