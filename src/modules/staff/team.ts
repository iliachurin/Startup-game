import { getCountry } from '../countries';
import { balanceOf } from '../economy';
import type { GameSave } from '../saves';
import type { Employee, Position } from './index';

export type Hired = Employee & { hiredDay: number };

export const POSITIONS: Record<Position, { title: string; department: string; pay: number; effect: string }> = {
  developer: { title: 'Разработчик', department: 'Разработка', pay: 70_000, effect: 'ускоряет заказы' },
  designer: { title: 'Дизайнер', department: 'Разработка', pay: 55_000, effect: 'ускоряет заказы' },
  manager: { title: 'Менеджер', department: 'Управление', pay: 60_000, effect: 'ускоряет заказы' },
  accountant: { title: 'Бухгалтер', department: 'Управление', pay: 50_000, effect: 'снижает налог на прибыль на 10%' },
  marketer: { title: 'Маркетолог', department: 'Продажи', pay: 55_000, effect: 'повышает спрос и оплату заказов' },
  sales: { title: 'Продавец', department: 'Продажи', pay: 45_000, effect: 'повышает спрос и оплату заказов' },
  department_head: { title: 'Руководитель отдела', department: 'Управление', pay: 100_000, effect: '+10% к эффективности всей команды' },
};
const NAMES = ['Анна Орлова', 'Илья Петров', 'Мария Ким', 'Тимур Алиев', 'Ольга Белова', 'Денис Ветров', 'Лиза Громова', 'Павел Юдин', 'Софья Лис', 'Артём Зуев'];

/** Кандидаты меняются раз в 10 дней и не зависят от перезагрузки. */
export function candidates(game: GameSave): Employee[] {
  const period = Math.floor((game.day - 1) / 10);
  const c = getCountry(game.company.countryId);
  const keys = Object.keys(POSITIONS) as Position[];
  return [0, 1, 2, 3].map((i) => {
    const n = period * 3 + i * 5 + game.id.length;
    const position = keys[(period * 4 + i) % keys.length]!;
    const efficiency = 60 + ((n * 17 + i * 11) % 41);
    return {
      id: `c${period}-${i}`, name: NAMES[n % NAMES.length]!, position, efficiency,
      departmentId: POSITIONS[position].department,
      salary: Math.round(POSITIONS[position].pay * c.priceIndex * c.multipliers.prices * (0.6 + efficiency / 200)),
    };
  }).filter((e) => !game.team?.some((t) => t.id === e.id));
}

/** Свободные рабочие места: все столы в офисе минус стол основателя. */
export function freeSeats(game: GameSave): number {
  const desks = game.office.items.filter((i) => i.catalogId === 'desk' || i.catalogId === 'exec_desk').length;
  return Math.max(0, desks - 1) - (game.team?.length ?? 0);
}

export function effects(game: GameSave) {
  const team = game.team ?? [];
  const head = team.some((e) => e.position === 'department_head') ? 1.1 : 1;
  const sum = (...p: Position[]) => team.filter((e) => p.includes(e.position)).reduce((s, e) => s + (e.efficiency / 100) * head, 0);
  return {
    speed: 1 + sum('developer', 'designer') * 0.3 + sum('manager') * 0.2,
    sales: sum('marketer', 'sales') * 0.1,
    taxCut: team.some((e) => e.position === 'accountant') ? 0.1 : 0,
  };
}

export function hire(game: GameSave, id: string): GameSave {
  const e = candidates(game).find((c) => c.id === id);
  if (!e) throw new Error('Кандидат уже недоступен');
  if (freeSeats(game) <= 0) throw new Error('Нет свободного стола. Купите стол в магазине мебели.');
  return { ...game, team: [...(game.team ?? []), { ...e, hiredDay: game.day }] };
}

/** Увольнение: выходное пособие в половину месячной зарплаты. */
export function fire(game: GameSave, id: string): GameSave {
  const e = game.team?.find((t) => t.id === id);
  if (!e) return game;
  const pay = Math.round(e.salary / 2);
  if (balanceOf(game.ledger) < pay) throw new Error('Не хватает денег на выходное пособие');
  return {
    ...game,
    team: game.team!.filter((t) => t.id !== id),
    ledger: [...game.ledger, { id: `${game.id}-fire-${game.ledger.length}`, day: game.day, amount: -pay, reason: 'salary', note: `Выходное пособие: ${e.name}` }],
  };
}
