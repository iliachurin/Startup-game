import { getCountry, formatMoney } from '../countries';
import { balanceOf, type LedgerReason } from '../economy';
import type { GameSave } from '../saves';
import { CATALOG, LEVELS, STYLES, type CatalogItem, type StyleKind } from './catalog';
import type { OfficeState, PlacedItem, Rotation } from './index';

export function catalogItem(id: string): CatalogItem {
  const c = CATALOG.find((x) => x.id === id);
  if (!c) throw new Error(`Неизвестный предмет: ${id}`);
  return c;
}

export function sizeOf(p: Pick<PlacedItem, 'catalogId' | 'rotation'>) {
  const c = catalogItem(p.catalogId);
  return p.rotation % 180 ? { w: c.d, d: c.w } : { w: c.w, d: c.d };
}

function inside(inner: PlacedItem, outer: PlacedItem) {
  const a = sizeOf(inner), b = sizeOf(outer);
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + a.w <= outer.x + b.w && inner.y + a.d <= outer.y + b.d;
}

export function supportOf(items: readonly PlacedItem[], p: PlacedItem): PlacedItem | undefined {
  return items.find((o) => o.id !== p.id && catalogItem(o.catalogId).surface !== undefined && inside(p, o));
}

export function childrenOf(items: readonly PlacedItem[], p: PlacedItem): PlacedItem[] {
  if (catalogItem(p.catalogId).surface === undefined) return [];
  return items.filter((o) => catalogItem(o.catalogId).layer === 'top' && inside(o, p));
}

export function isValid(o: OfficeState, p: PlacedItem, items: readonly PlacedItem[] = o.items): boolean {
  const room = LEVELS[o.level - 1]!, s = sizeOf(p), layer = catalogItem(p.catalogId).layer;
  if (p.x < 0 || p.y < 0 || p.x + s.w > room.cols || p.y + s.d > room.rows) return false;
  for (const q of items) {
    if (q.id === p.id || catalogItem(q.catalogId).layer !== layer) continue;
    const t = sizeOf(q);
    if (p.x < q.x + t.w && q.x < p.x + s.w && p.y < q.y + t.d && q.y < p.y + s.d) return false;
  }
  return layer !== 'top' || supportOf(items, p) !== undefined;
}

/** Новые положения предмета и всего, что на нём стоит. null, если так поставить нельзя. */
export function planMove(o: OfficeState, id: string, x: number, y: number): PlacedItem[] | null {
  const p = o.items.find((q) => q.id === id);
  if (!p) return null;
  const kids = childrenOf(o.items, p);
  const moved = [p, ...kids].map((q) => ({ ...q, x: q.x + x - p.x, y: q.y + y - p.y }));
  const ids = new Set(moved.map((q) => q.id));
  const items = o.items.map((q) => (ids.has(q.id) ? moved.find((m) => m.id === q.id)! : q));
  return moved.every((m) => isValid(o, m, items)) ? items : null;
}

export function planRotate(o: OfficeState, id: string): PlacedItem[] | null {
  const p = o.items.find((q) => q.id === id);
  if (!p) return null;
  const s = sizeOf(p), kids = childrenOf(o.items, p);
  const turn = (r: Rotation) => ((r + 90) % 360) as Rotation;
  const offsets: [number, number][] = [];
  for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) offsets.push([dx, dy]);
  offsets.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
  for (const [dx, dy] of offsets) {
    const np = { ...p, x: p.x + dx, y: p.y + dy, rotation: turn(p.rotation) };
    const moved = [np, ...kids.map((k) => {
      const ks = sizeOf(k), cx = k.x - p.x, cy = k.y - p.y;
      return { ...k, x: np.x + s.d - cy - ks.d, y: np.y + cx, rotation: turn(k.rotation) };
    })];
    const items = o.items.map((q) => moved.find((m) => m.id === q.id) ?? q);
    if (moved.every((m) => isValid(o, m, items))) return items;
  }
  return null;
}

export function priceFor(game: GameSave, base: number): number {
  return Math.round(base * getCountry(game.company.countryId).priceIndex);
}

export const sellPrice = (p: PlacedItem) => Math.floor(p.paid / 2);

function withMoney(game: GameSave, amount: number, reason: LedgerReason, note: string, id: string): GameSave['ledger'] {
  const balance = balanceOf(game.ledger);
  if (amount < 0 && balance + amount < 0) {
    throw new Error(`Не хватает ${formatMoney(-(balance + amount), getCountry(game.company.countryId))}`);
  }
  return amount === 0 ? game.ledger : [...game.ledger, { id, day: game.day, amount, reason, note }];
}

export function buyItem(game: GameSave, catalogId: string, id: string): GameSave {
  const c = catalogItem(catalogId), o = game.office;
  if (o.level < c.minLevel) throw new Error(`Доступно с ${c.minLevel} уровня офиса`);
  const price = priceFor(game, c.price);
  const ledger = withMoney(game, -price, 'furniture', `Покупка: ${c.name}`, `${id}-buy`);
  const room = LEVELS[o.level - 1]!;
  let best: PlacedItem | null = null, bestDist = Infinity;
  for (const rotation of [0, 90] as const) for (let x = 0; x < room.cols; x++) for (let y = 0; y < room.rows; y++) {
    const p: PlacedItem = { id, catalogId, x, y, rotation, paid: price };
    const s = sizeOf(p), dist = (x + s.w / 2 - room.cols / 2) ** 2 + (y + s.d / 2 - room.rows / 2) ** 2;
    if (dist < bestDist && isValid(o, p)) { best = p; bestDist = dist; }
  }
  if (!best) throw new Error(c.layer === 'top' ? 'Нет места на столах. Купите ещё стол или освободите место.' : 'В офисе нет места. Переставьте мебель или расширьте помещение.');
  return { ...game, ledger, office: { ...o, items: [...o.items, best] } };
}

export function dropItem(game: GameSave, id: string, mode: 'sell' | 'delete', entryId: string): GameSave {
  const o = game.office, p = o.items.find((q) => q.id === id);
  if (!p) throw new Error('Предмет не найден');
  const sitter = game.team?.find((t) => t.deskId === id);
  if (sitter) throw new Error(`За этим столом сидит ${sitter.name}. Сначала пересадите сотрудника.`);
  if (childrenOf(o.items, p).length) throw new Error('Сначала уберите то, что стоит на этом предмете');
  const ledger = mode === 'sell'
    ? withMoney(game, sellPrice(p), 'furniture', `Продажа: ${catalogItem(p.catalogId).name}`, entryId)
    : game.ledger;
  return { ...game, ledger, office: { ...o, items: o.items.filter((q) => q.id !== id) } };
}

const styleKey = { floor: 'floorId', wall: 'wallId', lighting: 'lightingId' } as const;

export function applyStyle(game: GameSave, kind: StyleKind, styleId: string, entryId: string): GameSave {
  const s = STYLES.find((x) => x.id === styleId && x.kind === kind);
  if (!s) throw new Error('Неизвестная отделка');
  const o = game.office, owned = o.owned.includes(styleId);
  const ledger = owned ? game.ledger : withMoney(game, -priceFor(game, s.price), 'office', `Отделка: ${s.name}`, entryId);
  return { ...game, ledger, office: { ...o, [styleKey[kind]]: styleId, owned: owned ? o.owned : [...o.owned, styleId] } };
}

export function upgradeOffice(game: GameSave, entryId: string): GameSave {
  const next = LEVELS[game.office.level];
  if (!next) throw new Error('Это максимальный уровень');
  const ledger = withMoney(game, -priceFor(game, next.price), 'office', `Переезд: ${next.name}`, entryId);
  return { ...game, ledger, office: { ...game.office, level: next.level } };
}
