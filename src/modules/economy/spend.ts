import { getCountry } from '../countries';
import type { GameSave } from '../saves';
import { balanceOf, type LedgerReason } from './index';

/** Во сколько раз цены в этой стране отличаются от базовых (те же единицы, что и в мебели и поставках). */
export function scaleOf(g: GameSave): number {
  const c = getCountry(g.company.countryId);
  return c.priceIndex * c.multipliers.prices;
}

const entry = (g: GameSave, amount: number, reason: LedgerReason, note: string) =>
  ({ id: `${g.id}-${reason}-${g.ledger.length}`, day: g.day, amount, reason, note });

/** Добровольная трата: нельзя уйти в минус. */
export function charge(g: GameSave, amount: number, reason: LedgerReason, note: string): GameSave {
  const sum = Math.round(amount);
  if (sum <= 0) return g;
  if (balanceOf(g.ledger) < sum) throw new Error('Не хватает денег');
  return { ...g, ledger: [...g.ledger, entry(g, -sum, reason, note)] };
}

/** Обязательный платёж (аренда, кредит): баланс может уйти в минус, это долг. */
export function debit(g: GameSave, amount: number, reason: LedgerReason, note: string): GameSave {
  const sum = Math.round(amount);
  return sum > 0 ? { ...g, ledger: [...g.ledger, entry(g, -sum, reason, note)] } : g;
}

export function credit(g: GameSave, amount: number, reason: LedgerReason, note: string): GameSave {
  const sum = Math.round(amount);
  return sum > 0 ? { ...g, ledger: [...g.ledger, entry(g, sum, reason, note)] } : g;
}
