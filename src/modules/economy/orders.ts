import { getCountry } from '../countries';
import { effects } from '../staff/team';
import type { GameSave } from '../saves';

export interface Offer { id: string; title: string; client: string; days: number; reward: number }
export interface ActiveOrder extends Offer { daysLeft: number }

export const OFFER_PERIOD = 5;

const TITLES: Record<string, [string, string, string]> = {
  tech: ['Лендинг для кафе', 'Бот для записи клиентов', 'Приложение для доставки'],
  trade: ['Партия сувениров', 'Корпоративные подарки', 'Поставка для сети магазинов'],
  industry: ['Пробная партия деталей', 'Серия упаковки', 'Контракт на перевозки'],
  services: ['Разовая консультация', 'Аудит для малого бизнеса', 'Годовой план для клиента'],
  food: ['Кофе-брейк для офиса', 'Фуршет на юбилей', 'Питание для конференции'],
};
const CLIENTS = ['ИП Соколов', 'Студия «Маяк»', '«Север Групп»', 'Семейная пекарня', '«Орбита»', 'Клиника «Линия»'];
// [дней, базовая оплата в тех же единицах, что и цены мебели]
const SIZES = [[3, 18_000], [7, 50_000], [14, 120_000]] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Предложения выводятся из id компании и номера пятидневки: перезагрузка их не меняет. */
export function offersFor(game: GameSave): Offer[] {
  const period = Math.floor((game.day - 1) / OFFER_PERIOD);
  const country = getCountry(game.company.countryId);
  const scale = country.priceIndex * country.multipliers.prices;
  const titles = TITLES[game.company.categoryId] ?? TITLES.services!;
  return SIZES.map(([days, base], i) => {
    const h = hash(`${game.id}:${period}:${i}`);
    const bonus = 1 + (game.skills.negotiation.level - 1) * 0.05 + (game.reputation - 50) / 200 + effects(game).sales;
    const speed = 1 - (game.skills.development.level + game.skills.management.level - 2) * 0.02;
    return {
      id: `${period}-${i}`,
      title: titles[i]!,
      client: CLIENTS[h % CLIENTS.length]!,
      days: Math.max(1, Math.round(days * speed)),
      reward: Math.round(base * scale * bonus * (0.85 + ((h >>> 8) % 31) / 100)),
    };
  }).filter((o) => !game.takenOffers?.includes(o.id));
}

export function acceptOrder(game: GameSave, offerId: string): GameSave {
  if (game.order) throw new Error('Сначала закончите текущий заказ');
  const offer = offersFor(game).find((o) => o.id === offerId);
  if (!offer) throw new Error('Это предложение уже недоступно');
  return {
    ...game,
    order: { ...offer, daysLeft: offer.days },
    takenOffers: [...(game.takenOffers ?? []), offer.id].slice(-12),
  };
}

export function cancelOrder(game: GameSave): GameSave {
  return { ...game, order: null, reputation: Math.max(0, game.reputation - 5) };
}
