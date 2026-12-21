import { getCountry } from '../countries';
import { factoryDay } from '../production/factory';
import { dailyExtras } from './daily';
import { effects } from '../staff/team';
import type { GameSave } from '../saves';
import { MONTH, type LedgerEntry, type LedgerReason } from './index';

export { MONTH };

/** Аренда за месяц по уровням офиса, в базовых ценах. */
const RENT = [30_000, 80_000, 180_000, 450_000, 1_200_000];

export function rentFor(game: GameSave): number {
  const c = getCountry(game.company.countryId);
  return Math.round(RENT[game.office.level - 1]! * c.priceIndex * c.multipliers.rent);
}

/** Доходы и расходы за дни from..to. Капитал и инвестиции не считаются доходом. */
export function totals(ledger: readonly LedgerEntry[], from = 1, to = Infinity) {
  let income = 0, expenses = 0, tax = 0;
  for (const e of ledger) {
    if (e.day < from || e.day > to || e.reason === 'starting_capital' || e.reason === 'investment') continue;
    if (e.reason === 'tax') tax -= e.amount;
    else if (e.amount > 0) income += e.amount;
    else expenses -= e.amount;
  }
  return { income, expenses, tax, profit: income - expenses - tax };
}

/** Налог на прибыль за месяц, в который входит указанный день. */
export function taxEstimate(game: GameSave): number {
  const from = Math.floor((game.day - 1) / MONTH) * MONTH + 1;
  const t = totals(game.ledger, from, from + MONTH - 1);
  return Math.round(Math.max(0, t.income - t.expenses) * getCountry(game.company.countryId).taxes.profit * (1 - effects(game).taxCut));
}

/**
 * Проживает текущий день: работа над заказом, в конце месяца аренда и налог.
 * Обязательные платежи могут увести баланс в минус — это долг.
 */
export function nextDay(game: GameSave): GameSave {
  let { order, reputation } = game;
  let ledger = game.ledger;
  const add = (amount: number, reason: LedgerReason, note: string) => {
    if (amount) ledger = [...ledger, { id: `${game.id}-${game.day}-${reason}-${ledger.length}`, day: game.day, amount, reason, note }];
  };
  if (order) {
    order = { ...order, daysLeft: order.daysLeft - effects(game).speed };
    if (order.daysLeft <= 0) {
      add(order.reward, 'contract', `Заказ: ${order.title} (${order.client})`);
      reputation = Math.min(100, reputation + 2);
      order = null;
    }
  }
  const made = factoryDay({ ...game, reputation });
  add(made.revenue, 'sale', `Продажи: ${made.sold} шт.`);
  const extra = dailyExtras({ ...game, ledger, order, reputation, factory: made.factory });
  ledger = extra.ledger;
  reputation = extra.reputation;
  if (game.day % MONTH === 0) {
    const rate = getCountry(game.company.countryId).taxes.payroll;
    for (const e of game.team ?? []) {
      const pay = Math.round((e.salary * Math.min(MONTH, game.day - e.hiredDay + 1)) / MONTH);
      add(-pay, 'salary', `Зарплата: ${e.name}`);
      add(-Math.round(pay * rate), 'salary', `Налог на зарплату: ${e.name}`);
    }
    add(-rentFor(game), 'rent', 'Аренда офиса за месяц');
    add(-taxEstimate({ ...game, ledger }), 'tax', 'Налог на прибыль за месяц');
  }
  return { ...extra, day: game.day + 1, ledger, order, reputation, factory: made.factory };
}
