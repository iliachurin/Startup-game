import { SECTIONS, goodById, type SectionId } from '../market/catalog';
import { LEVELS } from '../office/catalog';
import type { OfficeState, PlacedItem } from '../office';
import type { Branch } from './index';

/** Размер зала по уровню филиала: берём размеры комнат офиса 2–4 уровня. */
const ROOM = { 1: 2, 2: 3, 3: 4 } as const;

const SHELF: Record<SectionId, string> = {
  food: 'shelf_food', electronics: 'shelf_electronics', household: 'shelf_household',
  furniture: 'shelf_furniture', cars: 'shelf_cars', materials: 'shelf_empty',
};
const SIZE: Record<string, [number, number]> = { shelf_cars: [4, 2] };

/** Сколько секций выставлено в каждом отделе: растёт вместе с остатками на полках. */
function unitsBySection(b: Branch): Map<SectionId, number> {
  const qty = new Map<SectionId, number>();
  for (const [id, line] of Object.entries(b.stock)) {
    const good = goodById(id);
    if (good && line.qty > 0) qty.set(good.section, (qty.get(good.section) ?? 0) + line.qty);
  }
  const out = new Map<SectionId, number>();
  for (const s of SECTIONS) {
    const q = qty.get(s.id);
    if (q) out.set(s.id, Math.min(3, 1 + Math.floor(q / 40)));
  }
  return out;
}

/**
 * Зал филиала в том же формате, что и офис, поэтому рисует его тот же 3D-движок.
 * Полки расставляются по остаткам: чем больше товара в отделе, тем больше секций.
 */
export function branchScene(b: Branch): OfficeState {
  const level = ROOM[b.level], room = LEVELS[level - 1]!;
  const items: PlacedItem[] = [];
  const add = (catalogId: string, x: number, y: number) => items.push({ id: `b${items.length}`, catalogId, x, y, rotation: 0, paid: 0 });

  const units: string[] = [];
  for (const [section, n] of unitsBySection(b)) for (let i = 0; i < n; i++) units.push(SHELF[section]);
  while (units.length < 2) units.push('shelf_empty');

  // Раскладываем слева направо рядами; у кассы внизу место оставляем свободным
  let x = 1, y = 1, rowH = 0;
  for (const u of units) {
    const [w, d] = SIZE[u] ?? [3, 1];
    if (x + w > room.cols - 1) { x = 1; y += rowH + 2; rowH = 0; }
    if (y + d > room.rows - 4) break;
    add(u, x, y);
    x += w + 1;
    rowH = Math.max(rowH, d);
  }
  add('checkout', Math.floor(room.cols / 2) - 2, room.rows - 3);
  add('plant', room.cols - 2, 0);
  add('tree', 0, room.rows - 2);

  return { level, floorId: 'concrete', wallId: 'sage', lightingId: 'day', owned: ['concrete', 'sage', 'day'], items };
}
