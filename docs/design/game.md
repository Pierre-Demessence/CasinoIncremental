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

## Tables

| Table | How it pays | Upgrades |
| --- | --- | --- |
| Coins | Heads pays the coin value | Extra coin (up to 12), Heavier gold (+$1 per heads), Weighted coins (+5 % heads chance, up to 75 %), Hire a flipper (one flip every 2 s each) |
| Dice | Face value × $2 | Dice table (unlock), Extra die (up to 6), Hire a thrower (one roll every 3 s each) |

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
