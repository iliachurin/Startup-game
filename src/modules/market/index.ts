import { scaleOf, charge } from '../economy/spend';
import { researchEffects } from '../research';
import type { GameSave } from '../saves';
import { hash, hash01 } from '../util/hash';
import { goodById, vendorById, type Good, type Vendor } from './catalog';

export interface StockLine { qty: number; quality: number; unitCost: number }
export type Stock = Record<string, StockLine>;
export interface Shipment { id: string; goodId: string; vendorName: string; qty: number; cost: number; quality: number; arriveDay: number; to: 'warehouse' | 'branch' }
export interface MarketState { stock: Stock; shipments: Shipment[] }
export const EMPTY_MARKET: MarketState = { stock: {}, shipments: [] };

export const marketOf = (g: GameSave): MarketState => g.market ?? EMPTY_MARKET;

export function addStock(stock: Stock, goodId: string, qty: number, quality: number, cost: number): Stock {
  const cur = stock[goodId], have = cur?.qty ?? 0, total = have + qty;
  return {
    ...stock,
    [goodId]: {
      qty: total,
      quality: ((cur?.quality ?? 0) * have + quality * qty) / total,
      unitCost: ((cur?.unitCost ?? 0) * have + cost) / total,
    },
  };
}

export function takeStock(stock: Stock, goodId: string, qty: number): Stock {
  const cur = stock[goodId];
  if (!cur || cur.qty < qty) throw new Error('Не хватает товара на складе');
  const next = { ...stock };
  if (cur.qty === qty) delete next[goodId]; else next[goodId] = { ...cur, qty: cur.qty - qty };
  return next;
}

/** Рыночная цена меняется раз в два дня на ±10% и одинакова после перезагрузки. */
export const trendOf = (goodId: string, day: number) => 0.9 + 0.2 * hash01(`${goodId}:${Math.floor(day / 2)}`);

/** Цена за единицу у поставщика: страна, поставщик, рынок, навык переговоров и исследования. */
export function unitPrice(g: GameSave, good: Good, vendor: Vendor): number {
  const skill = 1 - (g.skills.negotiation.level - 1) * 0.01;
  return Math.max(1, Math.round(good.price * scaleOf(g) * vendor.priceK * trendOf(good.id, g.day) * skill * (1 - researchEffects(g).discount)));
}

/** Цена без поставщика и скидок, чтобы показывать рост и падение рынка. */
export const basePrice = (g: GameSave, good: Good) => Math.max(1, Math.round(good.price * scaleOf(g)));

export const deliveryDays = (g: GameSave, v: Vendor) => Math.max(1, v.deliveryDays - researchEffects(g).deliveryCut);
export const qualityOf = (g: GameSave, v: Vendor) => Math.min(100, v.quality + researchEffects(g).quality);

export function buyGoods(g: GameSave, goodId: string, vendorId: string, lots: number, to: 'warehouse' | 'branch'): GameSave {
  const good = goodById(goodId), vendor = vendorById(vendorId);
  if (!good || !vendor || good.section !== vendor.section) throw new Error('Такого предложения нет');
  if (!Number.isInteger(lots) || lots < 1 || lots > vendor.maxLots) throw new Error(`Можно заказать от 1 до ${vendor.maxLots} партий`);
  if (to === 'branch' && !g.branch) throw new Error('Сначала откройте филиал');
  const qty = lots * good.lot, cost = unitPrice(g, good, vendor) * qty, m = marketOf(g);
  // Задержка зависит от дня и числа заказов, перезагрузка её не меняет.
  const late = hash(`${g.id}:${g.day}:${m.shipments.length}:${g.ledger.length}`) % 100 >= vendor.reliability ? 2 : 0;
  const paid = charge(g, cost, 'supplies', `Закупка: ${good.name}, ${qty} ${good.unit} (${vendor.name})`);
  const shipment: Shipment = {
    id: `${g.id}-s${g.ledger.length}`, goodId, vendorName: vendor.name, qty, cost, quality: qualityOf(g, vendor),
    arriveDay: g.day + deliveryDays(g, vendor) + late, to,
  };
  return { ...paid, market: { ...m, shipments: [...m.shipments, shipment] } };
}
