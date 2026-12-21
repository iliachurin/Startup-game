import { getCountry } from '../countries';
import { balanceOf, type LedgerReason } from '../economy';
import { demandFactor } from '../events/effects';
import type { GameSave } from '../saves';
import { marketingFactor } from '../marketing';
import { researchEffects } from '../research';
import { effects } from '../staff/team';
import type { Supplier } from '../supply';

export interface Factory {
  stock: number; unitCost: number; quality: number; goods: number; equipment: number;
  running: boolean; markup: number;
  shipments: { day: number; qty: number; cost: number; quality: number }[];
}
export const EMPTY: Factory = { stock: 0, unitCost: 0, quality: 0, goods: 0, equipment: 0, running: true, markup: 1, shipments: [] };

const PRODUCTS: Record<string, [string, string]> = {
  tech: ['Подписка на сервис', 'Серверные мощности'], trade: ['Подарочный набор', 'Товар оптом'],
  industry: ['Упаковка', 'Сырьё'], services: ['Пакет услуг', 'Расходные материалы'], food: ['Обеденный набор', 'Продукты'],
};
export const productFor = (g: GameSave) => PRODUCTS[g.company.categoryId] ?? PRODUCTS.services!;

function scale(g: GameSave) {
  const c = getCountry(g.company.countryId);
  return c.priceIndex * c.multipliers.prices;
}
export function suppliers(g: GameSave): Supplier[] {
  const s = scale(g);
  return [
    { id: 'cheap', name: 'ОптБаза', price: 250 * s, deliveryDays: 5, reliability: 70, quality: 45, maxOrder: 500 },
    { id: 'mid', name: 'Снаб-Сервис', price: 330 * s, deliveryDays: 3, reliability: 90, quality: 65, maxOrder: 300 },
    { id: 'top', name: 'Premium Supply', price: 450 * s, deliveryDays: 2, reliability: 98, quality: 90, maxOrder: 150 },
  ];
}
export const equipmentPrice = (g: GameSave) => Math.round(100_000 * scale(g) * ((g.factory?.equipment ?? 0) + 1));
export const salePrice = (g: GameSave) => Math.round(900 * scale(g) * (g.factory?.markup ?? 1));
export const capacity = (g: GameSave) => Math.floor((g.factory?.equipment ?? 0) * (5 + (g.team?.length ?? 0)) * (1 + researchEffects(g).capacity));
export function demand(g: GameSave): number {
  const f = g.factory ?? EMPTY;
  return Math.round((8 * (0.5 + f.quality / 100) * (0.5 + g.reputation / 100) * (1 + effects(g).sales) * demandFactor(g) * marketingFactor(g) * (1 + researchEffects(g).demand)) / f.markup ** 2);
}

function spend(g: GameSave, amount: number, reason: LedgerReason, note: string): GameSave {
  if (balanceOf(g.ledger) < amount) throw new Error('Не хватает денег');
  return { ...g, ledger: [...g.ledger, { id: `${g.id}-${reason}-${g.ledger.length}`, day: g.day, amount: -amount, reason, note }] };
}

export function buy(g: GameSave, supplierId: string, qty: number): GameSave {
  const s = suppliers(g).find((x) => x.id === supplierId)!;
  const n = Math.min(qty, s.maxOrder);
  const cost = Math.round(s.price * n);
  const f = g.factory ?? EMPTY;
  // Задержка зависит от дня и числа поставок в пути, перезагрузка её не меняет.
  const late = (g.day * 37 + f.shipments.length * 53 + g.ledger.length * 11) % 100 >= s.reliability ? 3 : 0;
  const next = spend(g, cost, 'supplies', `Закупка: ${s.name}, ${n} шт.`);
  return { ...next, factory: { ...f, shipments: [...f.shipments, { day: g.day + s.deliveryDays + late, qty: n, cost, quality: s.quality }] } };
}

export function buyEquipment(g: GameSave): GameSave {
  const f = g.factory ?? EMPTY;
  if (f.equipment >= 5) throw new Error('Больше линий в этом офисе не разместить');
  const next = spend(g, equipmentPrice(g), 'production', `Оборудование, линия ${f.equipment + 1}`);
  return { ...next, factory: { ...f, equipment: f.equipment + 1 } };
}

/** Один день: приёмка поставок, выпуск, продажи. Возвращает склад и выручку. */
export function factoryDay(g: GameSave): { factory: Factory; revenue: number; sold: number } {
  let f = g.factory ?? EMPTY;
  for (const s of f.shipments.filter((x) => x.day <= g.day)) {
    const total = f.stock + s.qty;
    f = { ...f, stock: total, unitCost: (f.unitCost * f.stock + s.cost) / total, quality: (f.quality * f.stock + s.quality * s.qty) / total };
  }
  f = { ...f, shipments: f.shipments.filter((x) => x.day > g.day) };
  const made = f.running ? Math.min(f.stock, capacity(g)) : 0;
  const ready = f.goods + made;
  const sold = Math.min(ready, demand({ ...g, factory: f }));
  return { factory: { ...f, stock: f.stock - made, goods: ready - sold }, revenue: sold * salePrice(g), sold };
}
