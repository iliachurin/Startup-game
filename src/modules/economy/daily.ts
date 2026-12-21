import { branchDay, branchMonth, levelOf } from '../branch';
import { holdingsMonth, loanMonth } from '../growth';
import { addStock, marketOf } from '../market';
import { marketingDay } from '../marketing';
import { researchDay } from '../research';
import type { GameSave } from '../saves';
import { taskDay } from '../tasks';
import { MONTH } from './index';

/** Приёмка поставок: на склад или в филиал. Если в филиале нет полки, товар остаётся на складе. */
export function receiveShipments(g: GameSave): GameSave {
  const m = marketOf(g);
  const arrived = m.shipments.filter((s) => s.arriveDay <= g.day);
  if (!arrived.length) return g;
  let stock = m.stock, branch = g.branch ?? null;
  for (const s of arrived) {
    const toBranch = s.to === 'branch' && branch && (branch.stock[s.goodId] || Object.keys(branch.stock).length < levelOf(branch).slots);
    if (toBranch && branch) branch = { ...branch, stock: addStock(branch.stock, s.goodId, s.qty, s.quality, s.cost) };
    else stock = addStock(stock, s.goodId, s.qty, s.quality, s.cost);
  }
  return { ...g, branch, market: { stock, shipments: m.shipments.filter((s) => s.arriveDay > g.day) } };
}

/**
 * Всё, что происходит за игровой день помимо заказа и производства: поставки, филиал, задания,
 * исследования, реклама, а в конце месяца аренда филиала и платежи по кредитам.
 * Вызывается до месячного налога, чтобы он учитывал эти доходы и расходы.
 */
export function dailyExtras(g: GameSave): GameSave {
  let s = receiveShipments(g);
  s = branchDay(s);
  s = taskDay(s);
  s = researchDay(s);
  s = marketingDay(s);
  if (s.day % MONTH === 0) s = holdingsMonth(loanMonth(branchMonth(s)));
  return s;
}
