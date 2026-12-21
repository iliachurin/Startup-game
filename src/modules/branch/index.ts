import { demandFactor } from '../events/effects';
import { credit, charge, debit, scaleOf } from '../economy/spend';
import { goodById, GOODS, SECTIONS } from '../market/catalog';
import { addStock, marketOf, takeStock, type Stock } from '../market';
import { marketingFactor } from '../marketing';
import { researchEffects } from '../research';
import type { GameSave } from '../saves';
import { rollCount } from '../util/hash';

export interface Branch {
  name: string;
  openedDay: number;
  level: 1 | 2 | 3;
  stock: Stock;
  /** Наценка на розничные цены: 0,85 / 1 / 1,2 */
  markup: number;
  sold: number;
  revenue: number;
  lastSold: number;
  lastRevenue: number;
}

export interface BranchLevel { level: 1 | 2 | 3; name: string; price: number; rent: number; traffic: number; slots: number; officeLevel: number }

/** Цена и аренда в базовых единицах. traffic — поток покупателей, slots — сколько разных товаров можно выставить. */
export const BRANCH_LEVELS: readonly BranchLevel[] = [
  { level: 1, name: 'Небольшая точка', price: 700_000, rent: 90_000, traffic: 1, slots: 6, officeLevel: 2 },
  { level: 2, name: 'Магазин', price: 1_600_000, rent: 200_000, traffic: 1.8, slots: 12, officeLevel: 3 },
  { level: 3, name: 'Универмаг', price: 4_500_000, rent: 480_000, traffic: 3, slots: 20, officeLevel: 4 },
];

export const RETAIL_MARKUP = 1.4;
export const levelOf = (b: Branch) => BRANCH_LEVELS[b.level - 1]!;
export const branchPrice = (g: GameSave, l: BranchLevel) => Math.round(l.price * scaleOf(g));
export const branchRent = (g: GameSave, b: Branch) => Math.round(levelOf(b).rent * scaleOf(g));
export const retailPrice = (g: GameSave, goodId: string, markup: number) => Math.max(1, Math.round((goodById(goodId)?.price ?? 0) * scaleOf(g) * RETAIL_MARKUP * markup));

export function openBranch(g: GameSave, name: string): GameSave {
  if (g.branch) throw new Error('Филиал уже открыт');
  const l = BRANCH_LEVELS[0]!;
  if (g.office.level < l.officeLevel) throw new Error(`Нужен офис уровня ${l.officeLevel}`);
  const title = name.trim().slice(0, 40) || `${g.company.name}: филиал`;
  const paid = charge(g, branchPrice(g, l), 'branch', `Открытие филиала: ${title}`);
  return { ...paid, branch: { name: title, openedDay: g.day, level: 1, stock: {}, markup: 1, sold: 0, revenue: 0, lastSold: 0, lastRevenue: 0 } };
}

export function upgradeBranch(g: GameSave): GameSave {
  const b = g.branch;
  if (!b) throw new Error('Сначала откройте филиал');
  const next = BRANCH_LEVELS[b.level];
  if (!next) throw new Error('Это максимальный уровень');
  if (g.office.level < next.officeLevel) throw new Error(`Нужен офис уровня ${next.officeLevel}`);
  const paid = charge(g, branchPrice(g, next), 'branch', `Филиал: ${next.name}`);
  return { ...paid, branch: { ...b, level: next.level } };
}

export function setMarkup(g: GameSave, markup: number): GameSave {
  if (!g.branch) throw new Error('Сначала откройте филиал');
  if (![0.85, 1, 1.2].includes(markup)) throw new Error('Недопустимая наценка');
  return { ...g, branch: { ...g.branch, markup } };
}

/** Перевозит товар со склада на полки филиала. Количество ограничено складом и числом полок. */
export function moveToBranch(g: GameSave, goodId: string, qty: number): GameSave {
  const b = g.branch, good = goodById(goodId);
  if (!b || !good) throw new Error('Сначала откройте филиал');
  if (!SECTIONS.find((s) => s.id === good.section)?.retail) throw new Error('Это не продаётся в магазине');
  if (!b.stock[goodId] && Object.keys(b.stock).length >= levelOf(b).slots) throw new Error('В филиале нет свободных полок. Расширьте магазин.');
  const m = marketOf(g), line = m.stock[goodId];
  if (!line) throw new Error('На складе нет этого товара');
  const n = Math.min(qty, line.qty);
  return {
    ...g,
    market: { ...m, stock: takeStock(m.stock, goodId, n) },
    branch: { ...b, stock: addStock(b.stock, goodId, n, line.quality, line.unitCost * n) },
  };
}

/** Один день торговли: каждый товар на полках продаётся по своему спросу. */
export function branchDay(g: GameSave): GameSave {
  const b = g.branch;
  if (!b) return g;
  const boost = demandFactor(g) * marketingFactor(g) * (1 + researchEffects(g).demand);
  const traffic = levelOf(b).traffic * (0.5 + g.reputation / 100) * boost;
  let stock = b.stock, revenue = 0, sold = 0;
  for (const good of GOODS) {
    const line = stock[good.id];
    if (!line) continue;
    const quality = 0.6 + line.quality / 125;
    const expected = (good.demand * traffic * quality) / b.markup ** 2;
    const n = Math.min(line.qty, rollCount(expected, `${g.id}:${g.day}:${good.id}`));
    if (!n) continue;
    stock = takeStock(stock, good.id, n);
    sold += n;
    revenue += n * retailPrice(g, good.id, b.markup);
  }
  const next = credit({ ...g, branch: { ...b, stock, sold: b.sold + sold, revenue: b.revenue + revenue, lastSold: sold, lastRevenue: revenue } }, revenue, 'sale', `Филиал: продажи ${sold} шт.`);
  return next;
}

export function branchMonth(g: GameSave): GameSave {
  return g.branch ? debit(g, branchRent(g, g.branch), 'branch', `Аренда филиала: ${g.branch.name}`) : g;
}

export const stockTotal = (s: Stock) => Object.values(s).reduce((n, l) => n + l.qty, 0);
