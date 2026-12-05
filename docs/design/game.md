# Game design

An incremental game where every income comes from a game of chance played out
on a casino table. The player watches coins spin in the air and dice tumble
across the felt; the fun is in seeing them land, not in reading numbers.

## Core loop

1. The player presses a coin or a die (or sweeps across several while holding
   the button). It flies, spins and lands. The table is seen from the
   player's seat at an angle, and the player presses what they see.
2. A winning result pays at the moment it lands, with a floating `+$n`.
3. Money buys upgrades: more pieces, better payouts, better odds, and helpers
   that play automatically.
4. New tables unlock new games of chance, each with its own way to win.

For example: one coin, heads pays $1, tails pays nothing. After ten heads the
player buys a second coin; after a few more, a flipper who flips one coin every
two seconds, and the income keeps running while the player watches.

## The casino floor

The game starts on a single coin table that fills the screen. Nothing hints
that there is more: the player flips coins by hand, then hires flippers.

Buying the dice table is the first reveal. The camera pulls back, and the coin
table turns out to stand on a casino floor, with the new dice table beside it
and empty spots waiting for more tables. Each later game of chance takes one
of those spots, and the floor fills up over the game.

- **One table, one game.** A table plays a single game, so it reads at a
  glance from far away.
- **Upgrades belong to a game, not to a table.** Heavier gold applies to every
  coin table; nothing is bought twice.
- **More tables of a game are an upgrade.** Each copy of a table plays with
  all of its game's upgrades, so buying one adds a full table of income. The
  late-game floor holds dozens of tables playing at once.
- **Watch from afar, play up close.** From the floor view the player watches;
  pressing a table zooms in on it, where pieces are played by hand with full
  animations. A Floor button at the top-left, or Escape, zooms back out. Far
  tables show one payout total each instead of a popup per piece.
- **Later games stay one press long.** Poker deals five cards and the hand
  pays; roulette spins once. Slot machines stand on the floor like tables.
  The depth is in each game's luck lever (marked cards, loaded dice), not in
  learning real rules.

The floor is a dark card room. Each table the player owns sits in its own
pool of warm lamp light, its felt the brightest thing on screen; empty spots
are faint outlines in the dark. Buying a table lights up its spot. Games are
told apart from afar by table shape and felt color. The chosen look, at the
start, the first reveal and a full floor, is on the "Table look" page of the
project's Claude Design canvas (see D5).

## Tables

| Table | How it pays | Upgrades |
| --- | --- | --- |
| Coins | Heads pays the coin value | Extra coin (up to 12), Heavier gold (+$1 per heads), Weighted coins (+5 % heads chance, up to 75 %), Hire a flipper (one flip every 2 s each) |
| Dice | Face value × $2 | Dice table (bought from the coin table's shop, opens the floor), Extra die (up to 6), Hire a thrower (one roll every 3 s each) |

Prices grow by a fixed factor per level (`growth` in `src/game/economy.ts`).
Helpers only play pieces at rest: with more helpers than pieces, the pieces
are the limit (a coin flip takes about a second), and the extra helpers wait.

## Direction

- **Bend luck.** Upgrades let the player cheat chance: weighted coins, loaded
  dice, marked cards. Pure chance with no lever feels passive.
- **Each table plays differently**, not only looks different: coin streaks,
  dice combinations, poker hands, roulette bet spreads.
- **Readable at scale.** Late game runs hundreds of automatic plays; the table
  you watch shows full animations, others simplify, and very high rates show
  numbers only.

## Open questions

Next question ID: Q4

- Q1 What does a prestige reset look like? One idea: the gambler becomes the
  casino owner, and the house edge works for the player.
- Q2 Which tables follow dice, and in what order (cards, roulette, slots, plinko)?
- Q3 Do tables interact (a dice double boosting the next coin flips), and how
  visibly?
