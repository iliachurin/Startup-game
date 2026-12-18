import { getCountry } from '../countries';
import { balanceOf } from '../economy';
import type { PlacedItem } from '../office';
import type { GameSave } from '../saves';
import type { Employee, Position } from './index';

/** deskId — стол в офисе, за которым сидит сотрудник. В сохранениях этапа 5 его нет. */
export type Hired = Employee & { hiredDay: number; deskId?: string | null };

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

export function salaryFor(game: GameSave, position: Position, efficiency: number): number {
  const c = getCountry(game.company.countryId);
  return Math.round(POSITIONS[position].pay * c.priceIndex * c.multipliers.prices * (0.6 + efficiency / 200));
}

/** Кандидаты меняются раз в 10 дней и не зависят от перезагрузки. */
export function candidates(game: GameSave): Employee[] {
  const period = Math.floor((game.day - 1) / 10);
  const keys = Object.keys(POSITIONS) as Position[];
  return [0, 1, 2, 3].map((i) => {
    const n = period * 3 + i * 5 + game.id.length;
    const position = keys[(period * 4 + i) % keys.length]!;
    const efficiency = 60 + ((n * 17 + i * 11) % 41);
    return {
      id: `c${period}-${i}`, name: NAMES[(period * 3 + i * 3 + game.id.length) % NAMES.length]!, position, efficiency,
      departmentId: POSITIONS[position].department,
      salary: salaryFor(game, position, efficiency),
    };
  }).filter((e) => !game.team?.some((t) => t.id === e.id));
}

const isDesk = (catalogId: string) => catalogId === 'desk' || catalogId === 'exec_desk';

/** Стол основателя: стартовый, а если его убрали, то первый по списку. Сотрудников за него не сажаем. */
export function founderDeskId(game: GameSave): string | null {
  const desks = game.office.items.filter((i) => isDesk(i.catalogId));
  return (desks.find((i) => i.id === 'starter-desk') ?? desks[0])?.id ?? null;
}

/** Столы, за которые можно сажать сотрудников, в порядке нумерации. */
export function staffDesks(game: GameSave): PlacedItem[] {
  const founder = founderDeskId(game);
  return game.office.items.filter((i) => isDesk(i.catalogId) && i.id !== founder);
}

export const deskNumber = (game: GameSave, deskId: string) => staffDesks(game).findIndex((d) => d.id === deskId) + 1;
export const occupant = (game: GameSave, deskId: string) => game.team?.find((e) => e.deskId === deskId);
export const freeDesks = (game: GameSave) => staffDesks(game).filter((d) => !occupant(game, d.id));

/** Свободные рабочие места. Сотрудники без стола (старые сохранения) тоже занимают место. */
export function freeSeats(game: GameSave): number {
  const ids = new Set(staffDesks(game).map((d) => d.id));
  const unseated = (game.team ?? []).filter((e) => !e.deskId || !ids.has(e.deskId)).length;
  return Math.max(0, freeDesks(game).length - unseated);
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

export function hire(game: GameSave, id: string, position: Position, deskId: string): GameSave {
  const e = candidates(game).find((c) => c.id === id);
  if (!e) throw new Error('Кандидат уже недоступен');
  if (!POSITIONS[position]) throw new Error('Неизвестная должность');
  if (!freeDesks(game).some((d) => d.id === deskId) || freeSeats(game) <= 0) throw new Error('Этот стол недоступен. Выберите свободный.');
  const hired: Hired = { ...e, position, departmentId: POSITIONS[position].department, salary: salaryFor(game, position, e.efficiency), hiredDay: game.day, deskId };
  return { ...game, team: [...(game.team ?? []), hired] };
}

/** Пересаживает сотрудника за другой свободный стол. */
export function seat(game: GameSave, employeeId: string, deskId: string): GameSave {
  const e = game.team?.find((t) => t.id === employeeId);
  if (!e) throw new Error('Сотрудник не найден');
  if (!staffDesks(game).some((d) => d.id === deskId)) throw new Error('За этот стол сажать нельзя');
  const other = occupant(game, deskId);
  if (other && other.id !== e.id) throw new Error(`Стол занят: ${other.name}`);
  return { ...game, team: game.team!.map((t) => (t.id === e.id ? { ...t, deskId } : t)) };
}

/** Смена должности пересчитывает зарплату и влияние на компанию. */
export function changePosition(game: GameSave, employeeId: string, position: Position): GameSave {
  const e = game.team?.find((t) => t.id === employeeId);
  if (!e) throw new Error('Сотрудник не найден');
  if (!POSITIONS[position]) throw new Error('Неизвестная должность');
  return { ...game, team: game.team!.map((t) => (t.id === e.id ? { ...t, position, departmentId: POSITIONS[position].department, salary: salaryFor(game, position, t.efficiency) } : t)) };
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
