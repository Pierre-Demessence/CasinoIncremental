import { describe, expect, it } from 'vitest';

import { buy, canBuy, coinCount, diceCount, headsChance, isListed, isVisible, newEconomy, nextCost, upgradeDef } from '@/game/economy';

describe('economy', () => {
  it('prices each level by the growth rate', () => {
    const eco = newEconomy();
    expect(nextCost(eco, 'extraCoin')).toBe(10);
    eco.levels.extraCoin = 2;
    expect(nextCost(eco, 'extraCoin')).toBe(Math.ceil(10 * 1.55 ** 2));
  });

  it('buys when affordable and spends the money', () => {
    const eco = newEconomy();
    eco.money = 15;
    expect(buy(eco, 'extraCoin')).toBe(true);
    expect(eco.money).toBe(5);
    expect(coinCount(eco)).toBe(2);
    expect(buy(eco, 'extraCoin')).toBe(false);
  });

  it('stops at the max level', () => {
    const eco = newEconomy();
    eco.money = 1e9;
    for (let i = 0; i < 10; i++)
      buy(eco, 'luckyCoins');
    expect(eco.levels.luckyCoins).toBe(5);
    expect(nextCost(eco, 'luckyCoins')).toBeNull();
    expect(headsChance(eco)).toBeCloseTo(0.75);
  });

  it('hides and blocks dice upgrades until the dice table is bought', () => {
    const eco = newEconomy();
    eco.money = 1e9;
    expect(isVisible(eco, upgradeDef('extraDie'))).toBe(false);
    expect(canBuy(eco, 'extraDie')).toBe(false);
    expect(diceCount(eco)).toBe(0);
    buy(eco, 'diceTable');
    expect(isVisible(eco, upgradeDef('extraDie'))).toBe(true);
    expect(diceCount(eco)).toBe(1);
    buy(eco, 'extraDie');
    expect(diceCount(eco)).toBe(2);
  });

  it('removes a one-time purchase from the shop once bought, but keeps maxed levels listed', () => {
    const eco = newEconomy();
    eco.money = 1e9;
    expect(isListed(eco, upgradeDef('diceTable'))).toBe(true);
    buy(eco, 'diceTable');
    expect(isListed(eco, upgradeDef('diceTable'))).toBe(false);
    eco.levels.luckyCoins = 5;
    expect(isListed(eco, upgradeDef('luckyCoins'))).toBe(true);
  });
});
