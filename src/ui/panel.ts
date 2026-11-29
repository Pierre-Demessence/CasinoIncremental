import type { Economy, UpgradeDef, UpgradeId } from '@/game/economy';

import { formatMoney, formatRate } from '@/format';
import { canBuy, isListed, nextCost, UPGRADES } from '@/game/economy';

interface Row {
  button: HTMLButtonElement;
  cost: HTMLElement;
  def: UpgradeDef;
  item: HTMLLIElement;
  level: HTMLElement;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Money and the upgrade shop, beside the table. */
export class Panel {
  private readonly eco: Economy;
  private readonly money = el('output', 'money');
  private readonly rate = el('span', 'rate');
  private readonly rows: Row[];
  /** Last text written to each node, so a frame only touches what changed. */
  private readonly shown = new WeakMap<Node, string>();

  constructor(root: HTMLElement, eco: Economy, onBuy: (id: UpgradeId) => void) {
    this.eco = eco;
    // <output> is a live region by default; money changes too often to be announced.
    this.money.setAttribute('aria-live', 'off');
    const header = el('header', 'bank');
    header.append(this.money, this.rate);

    const list = el('ul', 'shop');
    this.rows = UPGRADES.map((def) => {
      const item = el('li', '');
      const button = el('button', 'upgrade');
      button.type = 'button';
      const name = el('span', 'upgrade-name', def.name);
      const level = el('span', 'upgrade-level');
      const effect = el('span', 'upgrade-effect', def.effect);
      const cost = el('span', 'upgrade-cost');
      button.append(name, level, effect, cost);
      button.addEventListener('click', () => onBuy(def.id));
      item.append(button);
      list.append(item);
      return { button, cost, def, item, level };
    });

    root.append(header, list);
  }

  update(perSecond: number): void {
    this.setText(this.money, `$${formatMoney(this.eco.money)}`);
    this.setText(this.rate, `$${formatRate(perSecond)}/s`);
    for (const row of this.rows) {
      row.item.hidden = !isListed(this.eco, row.def);
      const level = this.eco.levels[row.def.id];
      this.setText(row.level, level > 0 ? `Lv ${level}` : '');
      const cost = nextCost(this.eco, row.def.id);
      this.setText(row.cost, cost === null ? 'Max' : `$${formatMoney(cost)}`);
      row.button.disabled = !canBuy(this.eco, row.def.id);
    }
  }

  private setText(node: HTMLElement, text: string): void {
    if (this.shown.get(node) === text)
      return;
    this.shown.set(node, text);
    node.textContent = text;
  }
}
