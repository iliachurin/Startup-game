export type SectionId = 'food' | 'electronics' | 'household' | 'furniture' | 'cars' | 'materials';

export interface Section { id: SectionId; name: string; /** Можно ли продавать в магазине (филиале) */ retail: boolean }

export const SECTIONS: readonly Section[] = [
  { id: 'food', name: 'Еда и продукты', retail: true },
  { id: 'electronics', name: 'Техника', retail: true },
  { id: 'household', name: 'Хозтовары', retail: true },
  { id: 'furniture', name: 'Мебель', retail: true },
  { id: 'cars', name: 'Машины и транспорт', retail: true },
  { id: 'materials', name: 'Сырьё и материалы', retail: false },
];

export interface Good {
  id: string;
  section: SectionId;
  name: string;
  unit: string;
  /** Базовая цена за единицу, умножается на масштаб цен страны */
  price: number;
  /** Размер партии: товар заказывается партиями */
  lot: number;
  /** Сколько единиц в день в среднем купят в магазине при обычной репутации */
  demand: number;
}

const g = (id: string, section: SectionId, name: string, unit: string, price: number, lot: number, demand: number): Good =>
  ({ id, section, name, unit, price, lot, demand });

export const GOODS: readonly Good[] = [
  g('apples', 'food', 'Яблоки', 'кг', 120, 20, 30),
  g('bread', 'food', 'Хлеб', 'шт.', 45, 30, 40),
  g('milk', 'food', 'Молоко', 'л', 90, 20, 25),
  g('meat', 'food', 'Мясо', 'кг', 520, 10, 8),
  g('veg', 'food', 'Овощи', 'кг', 110, 20, 25),
  g('water', 'food', 'Питьевая вода', 'бут.', 35, 40, 40),
  g('phone', 'electronics', 'Смартфоны', 'шт.', 32_000, 2, 1.2),
  g('laptop', 'electronics', 'Ноутбуки', 'шт.', 65_000, 1, 0.6),
  g('headphones', 'electronics', 'Наушники', 'шт.', 4_500, 4, 3),
  g('tv', 'electronics', 'Телевизоры', 'шт.', 42_000, 1, 0.5),
  g('kettle', 'electronics', 'Электрочайники', 'шт.', 3_200, 4, 2.5),
  g('soap', 'household', 'Моющие средства', 'шт.', 260, 20, 12),
  g('paper', 'household', 'Бумажные изделия', 'уп.', 180, 30, 15),
  g('dishes', 'household', 'Посуда', 'набор', 1_400, 6, 3),
  g('tools', 'household', 'Инструменты', 'набор', 3_800, 4, 1.5),
  g('chair', 'furniture', 'Стулья', 'шт.', 5_500, 4, 2),
  g('table', 'furniture', 'Столы', 'шт.', 14_000, 2, 1),
  g('wardrobe', 'furniture', 'Шкафы', 'шт.', 22_000, 1, 0.6),
  g('sofa', 'furniture', 'Диваны', 'шт.', 38_000, 1, 0.4),
  g('bike', 'cars', 'Велосипеды', 'шт.', 28_000, 2, 0.5),
  g('scooter', 'cars', 'Электросамокаты', 'шт.', 48_000, 2, 0.8),
  g('car', 'cars', 'Легковые автомобили', 'шт.', 1_100_000, 1, 0.15),
  g('van', 'cars', 'Фургоны', 'шт.', 1_900_000, 1, 0.08),
  g('boards', 'materials', 'Доски', 'м²', 650, 20, 0),
  g('metal', 'materials', 'Металл', 'кг', 210, 30, 0),
  g('packaging', 'materials', 'Упаковка', 'шт.', 90, 50, 0),
  g('raw', 'materials', 'Сырьё', 'кг', 250, 40, 0),
];

export interface Vendor {
  id: string;
  section: SectionId;
  name: string;
  /** Множитель цены относительно базовой */
  priceK: number;
  quality: number;
  deliveryDays: number;
  reliability: number;
  /** Максимум партий за один заказ */
  maxLots: number;
}

const TIERS = [
  { priceK: 0.85, quality: 45, deliveryDays: 5, reliability: 70, maxLots: 10 },
  { priceK: 1, quality: 65, deliveryDays: 3, reliability: 90, maxLots: 6 },
  { priceK: 1.25, quality: 90, deliveryDays: 2, reliability: 98, maxLots: 3 },
] as const;

const NAMES: Record<SectionId, [string, string, string]> = {
  food: ['Агро-Опт', 'Свежий Двор', 'Фермерский Союз'],
  electronics: ['ТехноОпт', 'ЭлектроМир Снаб', 'Prime Devices'],
  household: ['ХозБаза', 'Дом и Быт Опт', 'Home Select'],
  furniture: ['МебельОпт', 'Фабрика Уюта', 'Nordic Furniture'],
  cars: ['АвтоОпт', 'МоторСервис', 'Premium Motors'],
  materials: ['ОптБаза', 'Снаб-Сервис', 'Premium Supply'],
};

export const VENDORS: readonly Vendor[] = SECTIONS.flatMap((s) =>
  TIERS.map((t, i): Vendor => ({ id: `${s.id}-${i}`, section: s.id, name: NAMES[s.id][i]!, ...t })),
);

export const goodById = (id: string) => GOODS.find((x) => x.id === id);
export const vendorById = (id: string) => VENDORS.find((x) => x.id === id);
export const goodsOf = (section: SectionId) => GOODS.filter((x) => x.section === section);
export const vendorsOf = (section: SectionId) => VENDORS.filter((x) => x.section === section);
export const sectionName = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.name ?? id;
