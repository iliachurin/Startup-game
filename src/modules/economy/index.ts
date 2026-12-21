export type LedgerReason =
  | 'starting_capital' | 'sale' | 'contract' | 'salary' | 'rent' | 'tax'
  | 'supplies' | 'production' | 'marketing' | 'furniture' | 'office' | 'investment' | 'event'
  | 'branch' | 'research' | 'loan';

/** Дней в игровом месяце: в конце месяца списываются аренда, налоги, платежи по кредитам. */
export const MONTH = 30;

/** Каждое изменение денег — запись с причиной. Баланс отдельно не хранится. */
export interface LedgerEntry {
  id: string;
  day: number;
  amount: number;
  reason: LedgerReason;
  note: string;
}

export function balanceOf(ledger: readonly LedgerEntry[]): number {
  return ledger.reduce((sum, e) => sum + e.amount, 0);
}
