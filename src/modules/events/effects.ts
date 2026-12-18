import { getCountry } from '../countries';
import type { LedgerReason } from '../economy';
import type { GameSave } from '../saves';
import type { EventKind, GameEvent } from './index';

/** Минимум дней между событиями. */
export const EVENT_COOLDOWN = 3;
const KEEP_EVENTS = 50;

interface Rule {
  /** Базовая сумма на единицу тяжести, в базовых ценах. Минус — расход. */
  money: number;
  /** Изменение репутации на единицу тяжести. */
  rep: number;
  /** Изменение спроса на единицу тяжести (0.1 = +10%). */
  demand: number;
  /** Сколько дней действует изменение спроса. */
  days: number;
}

/** Все последствия событий задаются здесь, ИИ на них не влияет: он выбирает только вид и тяжесть. */
const RULES: Record<EventKind, Rule> = {
  shortage:         { money: -15_000, rep: 0,  demand: -0.05, days: 7 },
  delivery_delay:   { money: -8_000,  rep: -1, demand: 0,     days: 0 },
  competitor:       { money: 0,       rep: 0,  demand: -0.08, days: 10 },
  demand_up:        { money: 0,       rep: 0,  demand: 0.1,   days: 10 },
  demand_down:      { money: 0,       rep: 0,  demand: -0.1,  days: 10 },
  bad_reviews:      { money: 0,       rep: -3, demand: -0.05, days: 10 },
  employee_leave:   { money: -10_000, rep: 0,  demand: 0,     days: 0 },
  investor_offer:   { money: 25_000,  rep: 1,  demand: 0,     days: 0 },
  market_trend:     { money: 0,       rep: 0,  demand: 0.05,  days: 14 },
  crisis:           { money: -20_000, rep: 0,  demand: -0.1,  days: 14 },
  campaign_success: { money: 0,       rep: 2,  demand: 0.08,  days: 10 },
  new_technology:   { money: -10_000, rep: 1,  demand: 0.05,  days: 14 },
};

export interface Consequences { money: number; reputation: number; demand: number; days: number }

export function consequences(game: GameSave, kind: EventKind, severity: number): Consequences {
  const r = RULES[kind];
  const c = getCountry(game.company.countryId);
  const s = Math.min(3, Math.max(1, Math.round(severity)));
  return {
    money: Math.round(r.money * s * c.priceIndex * c.multipliers.prices),
    reputation: r.rep * s,
    demand: r.demand * s,
    days: r.days,
  };
}

/** Множитель спроса от действующих событий. Не меньше 0.3. */
export function demandFactor(game: GameSave): number {
  let f = 1;
  for (const e of game.events ?? []) {
    const c = consequences(game, e.kind, e.severity);
    if (c.days && game.day < e.day + c.days) f += c.demand;
  }
  return Math.max(0.3, f);
}

export function canGenerate(game: GameSave): { ok: boolean; daysLeft: number } {
  const last = (game.events ?? []).reduce((m, e) => Math.max(m, e.day), -Infinity);
  const daysLeft = Math.max(0, last + EVENT_COOLDOWN - game.day);
  return { ok: daysLeft === 0, daysLeft };
}

/** Добавляет событие и применяет его последствия: репутация, спрос, запись в журнале. */
export function applyEvent(game: GameSave, event: GameEvent): GameSave {
  const c = consequences(game, event.kind, event.severity);
  let ledger = game.ledger;
  if (c.money) {
    const reason: LedgerReason = c.money > 0 ? 'investment' : 'event';
    ledger = [...ledger, { id: `${game.id}-event-${event.id}`, day: game.day, amount: c.money, reason, note: `Событие: ${event.title}` }];
  }
  return {
    ...game,
    ledger,
    reputation: Math.min(100, Math.max(0, game.reputation + c.reputation)),
    events: [...(game.events ?? []), event].slice(-KEEP_EVENTS),
  };
}
