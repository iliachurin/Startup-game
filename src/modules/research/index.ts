import { charge, scaleOf } from '../economy/spend';
import type { GameSave } from '../saves';

export interface Tech { id: string; name: string; text: string; cost: number; days: number }

/** Цена в базовых единицах (умножается на масштаб цен страны), срок в игровых днях. */
export const TECHS: readonly Tech[] = [
  { id: 'automation', name: 'Автоматизация линий', text: '+15% к выпуску производства', cost: 150_000, days: 8 },
  { id: 'quality', name: 'Контроль качества', text: '+10 к качеству всех закупок', cost: 120_000, days: 6 },
  { id: 'routes', name: 'Логистические маршруты', text: 'Доставка закупок быстрее на 1 день', cost: 100_000, days: 6 },
  { id: 'wholesale', name: 'Оптовые контракты', text: 'Закупки на рынке дешевле на 6%', cost: 200_000, days: 10 },
  { id: 'brand', name: 'Узнаваемый бренд', text: '+6% к спросу в производстве и филиале', cost: 250_000, days: 12 },
  { id: 'crm', name: 'CRM и аналитика', text: '+10% к наградам за задания', cost: 180_000, days: 8 },
];

export interface ResearchState { done: string[]; active: { id: string; daysLeft: number } | null }
export const EMPTY_RESEARCH: ResearchState = { done: [], active: null };

export const researchOf = (g: GameSave): ResearchState => g.research ?? EMPTY_RESEARCH;
export const techCost = (g: GameSave, t: Tech) => Math.round(t.cost * scaleOf(g));

export function researchEffects(g: GameSave) {
  const d = new Set(researchOf(g).done);
  return {
    capacity: d.has('automation') ? 0.15 : 0,
    quality: d.has('quality') ? 10 : 0,
    deliveryCut: d.has('routes') ? 1 : 0,
    discount: d.has('wholesale') ? 0.06 : 0,
    demand: d.has('brand') ? 0.06 : 0,
    taskBonus: d.has('crm') ? 0.1 : 0,
  };
}

export function startResearch(g: GameSave, id: string): GameSave {
  const t = TECHS.find((x) => x.id === id), r = researchOf(g);
  if (!t) throw new Error('Неизвестное исследование');
  if (r.done.includes(id)) throw new Error('Это уже изучено');
  if (r.active) throw new Error('Сначала закончите текущее исследование');
  const paid = charge(g, techCost(g, t), 'research', `Исследование: ${t.name}`);
  return { ...paid, research: { ...r, active: { id, daysLeft: t.days } } };
}

/** Один день исследований: меньше срок, по окончании эффект включается. */
export function researchDay(g: GameSave): GameSave {
  const r = researchOf(g);
  if (!r.active) return g;
  const daysLeft = r.active.daysLeft - 1;
  if (daysLeft > 0) return { ...g, research: { ...r, active: { ...r.active, daysLeft } } };
  return { ...g, research: { done: [...r.done, r.active.id], active: null }, reputation: Math.min(100, g.reputation + 1) };
}
