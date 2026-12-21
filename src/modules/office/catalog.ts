export type Layer = 'floor' | 'rug' | 'top';

export interface CatalogItem {
  id: string;
  name: string;
  group: string;
  /** Размер в клетках по 0,5 м */
  w: number;
  d: number;
  layer: Layer;
  /** Базовая цена, умножается на priceIndex страны */
  price: number;
  minLevel: number;
  /** Высота столешницы в метрах, если на предмет можно ставить технику */
  surface?: number;
  /** Не продаётся в магазине мебели (оборудование филиала) */
  hidden?: boolean;
}

const i = (id: string, name: string, group: string, w: number, d: number, price: number, extra: Partial<CatalogItem> = {}): CatalogItem =>
  ({ id, name, group, w, d, price, layer: 'floor', minLevel: 1, ...extra });

export const CATALOG: readonly CatalogItem[] = [
  i('desk', 'Рабочий стол', 'Столы', 3, 2, 18_000, { surface: 0.76 }),
  i('exec_desk', 'Стол руководителя', 'Столы', 4, 2, 60_000, { surface: 0.78, minLevel: 2 }),
  i('coffee_table', 'Журнальный столик', 'Столы', 2, 1, 12_000, { surface: 0.43 }),
  i('meeting_table', 'Стол для переговоров', 'Столы', 6, 3, 85_000, { surface: 0.76, minLevel: 3 }),
  i('chair', 'Офисное кресло', 'Сидения', 1, 1, 9_000),
  i('sofa', 'Диван', 'Сидения', 4, 2, 48_000),
  i('cabinet', 'Шкаф', 'Хранение', 2, 1, 16_000),
  i('shelf', 'Стеллаж', 'Хранение', 3, 1, 14_000),
  i('laptop', 'Ноутбук', 'Техника', 1, 1, 70_000, { layer: 'top' }),
  i('monitor', 'Монитор', 'Техника', 1, 1, 22_000, { layer: 'top' }),
  i('coffee_machine', 'Кофемашина', 'Техника', 1, 1, 28_000, { layer: 'top' }),
  i('pc', 'Системный блок', 'Техника', 1, 1, 95_000),
  i('cooler', 'Кулер', 'Техника', 1, 1, 15_000),
  i('server', 'Серверная стойка', 'Техника', 2, 2, 220_000, { minLevel: 3 }),
  i('plant', 'Растение', 'Декор', 1, 1, 3_500),
  i('tree', 'Фикус', 'Декор', 2, 2, 7_000),
  i('lamp', 'Торшер', 'Декор', 1, 1, 6_500),
  i('rug', 'Ковёр', 'Декор', 6, 4, 9_000, { layer: 'rug' }),
  i('whiteboard', 'Маркерная доска', 'Декор', 3, 1, 11_000),
  i('partition', 'Перегородка', 'Перегородки', 4, 1, 8_000),
  i('glass_partition', 'Стеклянная перегородка', 'Перегородки', 4, 1, 19_000, { minLevel: 2 }),
  // Оборудование филиала: расставляется игрой, в магазин мебели не попадает
  ...(['food', 'electronics', 'household', 'furniture', 'empty'] as const).map((k) =>
    i(`shelf_${k}`, 'Торговый стеллаж', 'Магазин', 3, 1, 0, { hidden: true })),
  i('shelf_cars', 'Витрина транспорта', 'Магазин', 4, 2, 0, { hidden: true }),
  i('checkout', 'Касса', 'Магазин', 4, 1, 0, { hidden: true }),
];

export interface Level { level: 1 | 2 | 3 | 4 | 5; name: string; cols: number; rows: number; price: number }

export const LEVELS: readonly Level[] = [
  { level: 1, name: 'Небольшое помещение', cols: 12, rows: 10, price: 0 },
  { level: 2, name: 'Офис для первой команды', cols: 16, rows: 14, price: 400_000 },
  { level: 3, name: 'Полноценный офис', cols: 22, rows: 18, price: 1_500_000 },
  { level: 4, name: 'Штаб-квартира', cols: 28, rows: 24, price: 6_000_000 },
  { level: 5, name: 'Корпоративная штаб-квартира', cols: 36, rows: 30, price: 25_000_000 },
];

export type StyleKind = 'floor' | 'wall' | 'lighting';
export interface Style { id: string; kind: StyleKind; name: string; price: number; color: string }

export const STYLES: readonly Style[] = [
  { id: 'oak', kind: 'floor', name: 'Дуб', price: 0, color: '#b98b5e' },
  { id: 'walnut', kind: 'floor', name: 'Орех', price: 60_000, color: '#6e4a32' },
  { id: 'concrete', kind: 'floor', name: 'Бетон', price: 45_000, color: '#9b9d9f' },
  { id: 'carpet', kind: 'floor', name: 'Ковролин', price: 40_000, color: '#56616e' },
  { id: 'white', kind: 'wall', name: 'Тёплый белый', price: 0, color: '#e9e4da' },
  { id: 'sage', kind: 'wall', name: 'Шалфей', price: 25_000, color: '#9fae9a' },
  { id: 'navy', kind: 'wall', name: 'Графитовый синий', price: 25_000, color: '#425066' },
  { id: 'terracotta', kind: 'wall', name: 'Терракота', price: 25_000, color: '#b9775e' },
  { id: 'day', kind: 'lighting', name: 'Дневной', price: 0, color: '#dfeaf5' },
  { id: 'sunset', kind: 'lighting', name: 'Закат', price: 15_000, color: '#f2a65e' },
  { id: 'night', kind: 'lighting', name: 'Вечерний', price: 15_000, color: '#4b5b91' },
  { id: 'studio', kind: 'lighting', name: 'Студийный', price: 15_000, color: '#ffffff' },
];
