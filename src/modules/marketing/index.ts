import { charge, scaleOf } from '../economy/spend';
import type { GameSave } from '../saves';

export interface Channel { id: string; name: string; text: string; cost: number; days: number; boost: number; rep: number }

export const CHANNELS: readonly Channel[] = [
  { id: 'social', name: 'Соцсети', text: 'Посты и реклама в соцсетях', cost: 40_000, days: 10, boost: 0.06, rep: 0 },
  { id: 'bloggers', name: 'Блогеры', text: 'Обзоры и интеграции у блогеров', cost: 120_000, days: 7, boost: 0.15, rep: 1 },
  { id: 'ads', name: 'Таргетированная реклама', text: 'Показы нужной аудитории', cost: 80_000, days: 14, boost: 0.1, rep: 0 },
  { id: 'offline', name: 'Листовки и радио', text: 'Офлайн-реклама в районе', cost: 60_000, days: 10, boost: 0.07, rep: 1 },
];

/** Исследования аудитории: каждый уровень навсегда повышает спрос. */
export const AUDIENCE_COST = [50_000, 120_000, 250_000] as const;
export const AUDIENCE_BOOST = 0.04;

/** Новые рынки сбыта: каждый следующий открывается с более крупным офисом. */
export const REGIONS = [
  { name: 'Соседний город', cost: 300_000, boost: 0.1, minOffice: 2 },
  { name: 'Вся страна', cost: 1_200_000, boost: 0.1, minOffice: 3 },
  { name: 'Экспорт', cost: 4_000_000, boost: 0.1, minOffice: 4 },
] as const;

export interface Campaign { id: string; channelId: string; startDay: number; endDay: number }
export interface MarketingState { campaigns: Campaign[]; audience: number; regions: number }
export const EMPTY_MARKETING: MarketingState = { campaigns: [], audience: 0, regions: 0 };

export const marketingOf = (g: GameSave): MarketingState => g.marketing ?? EMPTY_MARKETING;
export const isRunning = (g: GameSave, channelId: string) => marketingOf(g).campaigns.some((c) => c.channelId === channelId && g.day <= c.endDay);

/** Сильнее реклама у основателя с высоким навыком маркетинга. */
const skillK = (g: GameSave) => 1 + (g.skills.marketing.level - 1) * 0.05;

/** Множитель спроса от рекламы, аудитории и рынков сбыта. */
export function marketingFactor(g: GameSave): number {
  const m = marketingOf(g);
  let f = 1 + m.audience * AUDIENCE_BOOST;
  for (const c of m.campaigns) {
    if (g.day <= c.endDay) f += (CHANNELS.find((x) => x.id === c.channelId)?.boost ?? 0) * skillK(g);
  }
  for (let i = 0; i < m.regions; i++) f += REGIONS[i]!.boost;
  return Math.min(2.2, f);
}

export const channelCost = (g: GameSave, c: Channel) => Math.round(c.cost * scaleOf(g));

export function launchCampaign(g: GameSave, channelId: string): GameSave {
  const c = CHANNELS.find((x) => x.id === channelId);
  if (!c) throw new Error('Неизвестный канал');
  if (isRunning(g, channelId)) throw new Error('Эта кампания ещё идёт');
  const paid = charge(g, channelCost(g, c), 'marketing', `Кампания: ${c.name}`);
  const m = marketingOf(paid);
  return {
    ...paid,
    reputation: Math.min(100, paid.reputation + c.rep),
    marketing: { ...m, campaigns: [...m.campaigns.filter((x) => paid.day <= x.endDay), { id: `${paid.id}-${paid.day}-${channelId}`, channelId, startDay: paid.day, endDay: paid.day + c.days - 1 }] },
  };
}

export const audienceCost = (g: GameSave) => { const n = marketingOf(g).audience; return n < AUDIENCE_COST.length ? Math.round(AUDIENCE_COST[n]! * scaleOf(g)) : null; };

export function researchAudience(g: GameSave): GameSave {
  const cost = audienceCost(g), m = marketingOf(g);
  if (cost === null) throw new Error('Аудитория уже изучена полностью');
  return { ...charge(g, cost, 'marketing', `Исследование аудитории, уровень ${m.audience + 1}`), marketing: { ...m, audience: m.audience + 1 } };
}

export const regionCost = (g: GameSave) => { const r = REGIONS[marketingOf(g).regions]; return r ? Math.round(r.cost * scaleOf(g)) : null; };

export function expandRegion(g: GameSave): GameSave {
  const m = marketingOf(g), r = REGIONS[m.regions];
  if (!r) throw new Error('Все рынки уже открыты');
  if (g.office.level < r.minOffice) throw new Error(`Нужен офис уровня ${r.minOffice}`);
  return { ...charge(g, regionCost(g)!, 'marketing', `Новый рынок: ${r.name}`), marketing: { ...m, regions: m.regions + 1 } };
}

export function marketingDay(g: GameSave): GameSave {
  const m = marketingOf(g), alive = m.campaigns.filter((c) => g.day < c.endDay);
  return alive.length === m.campaigns.length ? g : { ...g, marketing: { ...m, campaigns: alive } };
}
