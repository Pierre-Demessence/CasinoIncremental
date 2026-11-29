/** Upgrade ids, one per row of the shop. */
export type UpgradeId
  = | 'coinValue'
    | 'diceTable'
    | 'extraCoin'
    | 'extraDie'
    | 'flipper'
    | 'luckyCoins'
    | 'thrower';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  baseCost: number;
  /** Shop line telling what one more level does. */
  effect: string;
  /** Cost multiplier per level owned. */
  growth: number;
  maxLevel: number;
  /** The row stays hidden until this upgrade has at least one level. */
  requires?: UpgradeId;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'extraCoin', name: 'Extra coin', baseCost: 10, effect: 'One more coin on the table', growth: 1.55, maxLevel: 11 },
  { id: 'coinValue', name: 'Heavier gold', baseCost: 25, effect: 'Heads pays $1 more', growth: 1.9, maxLevel: 50 },
  { id: 'luckyCoins', name: 'Weighted coins', baseCost: 60, effect: 'Heads +5% more often', growth: 2.6, maxLevel: 5 },
  { id: 'flipper', name: 'Hire a flipper', baseCost: 40, effect: 'Flips a coin every 2 s', growth: 1.7, maxLevel: 12 },
  { id: 'diceTable', name: 'Dice table', baseCost: 150, effect: 'Roll dice for the face value × $2', growth: 1, maxLevel: 1 },
  { id: 'extraDie', name: 'Extra die', baseCost: 250, effect: 'One more die on the table', growth: 1.9, maxLevel: 5, requires: 'diceTable' },
  { id: 'thrower', name: 'Hire a thrower', baseCost: 400, effect: 'Rolls a die every 3 s', growth: 1.8, maxLevel: 6, requires: 'diceTable' },
];

export interface Economy {
  levels: Record<UpgradeId, number>;
  money: number;
}

export function newEconomy(): Economy {
  return {
    levels: { coinValue: 0, diceTable: 0, extraCoin: 0, extraDie: 0, flipper: 0, luckyCoins: 0, thrower: 0 },
    money: 0,
  };
}

export function upgradeDef(id: UpgradeId): UpgradeDef {
  const def = UPGRADES.find(u => u.id === id);
  if (!def)
    throw new Error(`Unknown upgrade ${id}`);
  return def;
}

/** Price of the next level, or `null` once the upgrade is maxed. */
export function nextCost(eco: Economy, id: UpgradeId): number | null {
  const def = upgradeDef(id);
  const level = eco.levels[id];
  if (level >= def.maxLevel)
    return null;
  return Math.ceil(def.baseCost * def.growth ** level);
}

export function isVisible(eco: Economy, def: UpgradeDef): boolean {
  return def.requires === undefined || eco.levels[def.requires] > 0;
}

/** Whether the shop shows the row: unlocked, and not a one-time purchase already made. */
export function isListed(eco: Economy, def: UpgradeDef): boolean {
  return isVisible(eco, def) && !(def.maxLevel === 1 && eco.levels[def.id] > 0);
}

export function canBuy(eco: Economy, id: UpgradeId): boolean {
  const cost = nextCost(eco, id);
  return cost !== null && isVisible(eco, upgradeDef(id)) && eco.money >= cost;
}

/** Spends the money and raises the level; returns whether the purchase happened. */
export function buy(eco: Economy, id: UpgradeId): boolean {
  if (!canBuy(eco, id))
    return false;
  eco.money -= nextCost(eco, id)!;
  eco.levels[id] += 1;
  return true;
}

export const coinCount = (eco: Economy): number => 1 + eco.levels.extraCoin;
export const coinValue = (eco: Economy): number => 1 + eco.levels.coinValue;
export const headsChance = (eco: Economy): number => 0.5 + 0.05 * eco.levels.luckyCoins;
export const flipperCount = (eco: Economy): number => eco.levels.flipper;
export const diceCount = (eco: Economy): number => eco.levels.diceTable > 0 ? 1 + eco.levels.extraDie : 0;
export const dieMultiplier = (_eco: Economy): number => 2;
export const throwerCount = (eco: Economy): number => eco.levels.thrower;

/** Milliseconds between two automatic flips of one flipper. */
export const FLIPPER_INTERVAL_MS = 2000;
/** Milliseconds between two automatic rolls of one thrower. */
export const THROWER_INTERVAL_MS = 3000;
