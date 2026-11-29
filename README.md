# Casino Incremental

An incremental game where you flip coins and roll dice on a casino table, then spend the winnings on more coins, better odds and helpers who play for you.

![Coins and dice on the casino table, with the upgrade shop on the right](docs/screenshot.png)

Early prototype: one coin table and one dice table, no saving yet. It is planned for Steam, with a free browser version.

## How to play

Press a coin to flip it; heads pays. Hold the button and sweep across the table to flip every coin you pass over. Unlock the dice table to roll dice that pay twice their face value. The shop sells more coins and dice, weighted coins that land on heads more often, and helpers who flip and roll on their own.

## Run it

Requires Node 24 and the [`@pierre/ecs`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine) engine cloned next to this folder as `Entity-Cornponent-System-Engine`.

```sh
npm install
npm run dev
```

## Credits

Dice, coin and icon art and sounds by [Kenney](https://kenney.nl) (CC0).
