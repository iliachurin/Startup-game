export const EVENT_KINDS = [
  'shortage', 'delivery_delay', 'competitor', 'demand_up', 'demand_down',
  'bad_reviews', 'employee_leave', 'investor_offer', 'market_trend',
  'crisis', 'campaign_success', 'new_technology',
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Событие не содержит денежных полей: последствия считает events/effects. */
export interface GameEvent {
  id: string;
  day: number;
  kind: EventKind;
  severity: 1 | 2 | 3;
  title: string;
  text: string;
  /** Откуда текст: от ИИ или из встроенных шаблонов. */
  source?: 'ai' | 'local';
}

export const isEventKind = (v: unknown): v is EventKind => EVENT_KINDS.includes(v as EventKind);
