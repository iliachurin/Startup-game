import { getStartingCapital } from '../countries';
import { balanceOf } from '../economy';
import { charge, credit, debit, scaleOf } from '../economy/spend';
import type { GameSave } from '../saves';

export interface Loan { id: string; principal: number; remaining: number; startDay: number }

/** Ставка за месяц и срок погашения (в месяцах) задаются здесь, а не интерфейсом. */
export const LOAN_RATE = 0.02;
export const LOAN_MONTHS = 6;

export const loansOf = (g: GameSave): Loan[] => g.loans ?? [];
export const debtOf = (g: GameSave) => loansOf(g).reduce((s, l) => s + l.remaining, 0);

/** Сколько ещё можно занять: зависит от стартового капитала страны и репутации. */
export function loanLimit(g: GameSave): number {
  const cap = getStartingCapital(g.company.countryId) * (0.5 + g.reputation / 100) * 2;
  return Math.max(0, Math.round(cap - debtOf(g)));
}

export function takeLoan(g: GameSave, amount: number): GameSave {
  const sum = Math.round(amount);
  if (!(sum > 0)) throw new Error('Введите сумму кредита');
  if (sum > loanLimit(g)) throw new Error('Сумма больше доступного лимита');
  const loan: Loan = { id: `${g.id}-loan-${g.day}-${loansOf(g).length}`, principal: sum, remaining: sum, startDay: g.day };
  return { ...credit(g, sum, 'investment', 'Кредит: получено'), loans: [...loansOf(g), loan] };
}

export function repayLoan(g: GameSave, id: string): GameSave {
  const l = loansOf(g).find((x) => x.id === id);
  if (!l) throw new Error('Кредит не найден');
  if (balanceOf(g.ledger) < l.remaining) throw new Error('Не хватает денег на полное погашение');
  return { ...debit(g, l.remaining, 'investment', 'Кредит: досрочное погашение'), loans: loansOf(g).filter((x) => x.id !== id) };
}

/** Конец месяца: проценты на остаток и доля основного долга. Может увести баланс в минус. */
export function loanMonth(g: GameSave): GameSave {
  let s = g;
  const next: Loan[] = [];
  for (const l of loansOf(g)) {
    const part = Math.min(l.remaining, Math.ceil(l.principal / LOAN_MONTHS));
    s = debit(s, l.remaining * LOAN_RATE, 'loan', 'Проценты по кредиту');
    s = debit(s, part, 'investment', 'Кредит: платёж по основному долгу');
    if (l.remaining - part > 0) next.push({ ...l, remaining: l.remaining - part });
  }
  return { ...s, loans: next };
}

/** Покупка небольших компаний: цена и доход в месяц в базовых единицах. Окупаются примерно за два года игры. */
export interface Holding { id: string; name: string; text: string; cost: number; income: number; minOffice: number }
export const HOLDINGS: readonly Holding[] = [
  { id: 'kiosk', name: 'Киоск у метро', text: 'Небольшой, но стабильный доход', cost: 600_000, income: 28_000, minOffice: 2 },
  { id: 'bakery', name: 'Пекарня', text: 'Постоянные покупатели в районе', cost: 2_400_000, income: 110_000, minOffice: 3 },
  { id: 'studio', name: 'Студия услуг', text: 'Клиенты и команда в комплекте', cost: 9_000_000, income: 420_000, minOffice: 4 },
];
export const holdingsOf = (g: GameSave): string[] => g.holdings ?? [];
export const holdingCost = (g: GameSave, h: Holding) => Math.round(h.cost * scaleOf(g));
export const holdingIncome = (g: GameSave, h: Holding) => Math.round(h.income * scaleOf(g));

export function buyHolding(g: GameSave, id: string): GameSave {
  const h = HOLDINGS.find((x) => x.id === id);
  if (!h) throw new Error('Такой компании нет');
  if (holdingsOf(g).includes(id)) throw new Error('Эта компания уже ваша');
  if (g.office.level < h.minOffice) throw new Error(`Нужен офис уровня ${h.minOffice}`);
  return { ...charge(g, holdingCost(g, h), 'investment', `Покупка компании: ${h.name}`), holdings: [...holdingsOf(g), id] };
}

/** Конец месяца: доход от купленных компаний. */
export function holdingsMonth(g: GameSave): GameSave {
  let s = g;
  for (const h of HOLDINGS) if (holdingsOf(g).includes(h.id)) s = credit(s, holdingIncome(g, h), 'sale', `Доход: ${h.name}`);
  return s;
}

export const monthlyLoanPayment = (g: GameSave) =>
  loansOf(g).reduce((s, l) => s + Math.min(l.remaining, Math.ceil(l.principal / LOAN_MONTHS)) + l.remaining * LOAN_RATE, 0);

