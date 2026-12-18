import { getCountry, getStartingCapital } from '../countries';
import type { GameSave } from '../saves';
import { newOffice } from '../office';
import { skillsFromPoints, type SkillPoints } from '../skills';
import type { BusinessModel } from './index';
import { CATEGORIES, TEMPLATES } from './templates';

export interface NewGameInput {
  countryId: string;
  categoryId: string;
  /** null = собственная идея */
  templateId: string | null;
  name: string;
  description: string;
  model: BusinessModel;
  points: SkillPoints;
}

/** Все правила создания игры проверяются здесь, а не в интерфейсе. Суммы во входных данных нет. */
export function createGame(input: NewGameInput, id: string, now: Date): GameSave {
  const country = getCountry(input.countryId);
  if (!CATEGORIES.some((c) => c.id === input.categoryId)) throw new Error('Выберите тип бизнеса');
  if (input.templateId !== null) {
    const t = TEMPLATES.find((x) => x.id === input.templateId);
    if (!t || t.categoryId !== input.categoryId) throw new Error('Шаблон не подходит к типу бизнеса');
    if (country.restrictedBusinesses.includes(t.id)) throw new Error('Этот бизнес недоступен в выбранной стране');
  }
  const name = input.name.trim();
  if (!name) throw new Error('Введите название компании');
  const skills = skillsFromPoints(input.points);

  return {
    schemaVersion: 1,
    id,
    updatedAt: now.toISOString(),
    day: 1,
    company: {
      id, name,
      description: input.description.trim(),
      countryId: country.id,
      categoryId: input.categoryId,
      origin: input.templateId ? { kind: 'template', templateId: input.templateId } : { kind: 'custom' },
      model: { ...input.model },
      foundedAtDay: 1,
    },
    ledger: [{ id: `${id}-start`, day: 1, amount: getStartingCapital(country.id), reason: 'starting_capital', note: `Стартовый капитал (${country.name})` }],
    skills,
    employees: [], suppliers: [], inventory: {}, products: [],
    reputation: 50,
    office: newOffice(),
    events: [], decisions: [],
  };
}
