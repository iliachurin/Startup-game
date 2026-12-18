export const SKILL_IDS = [
  'management', 'finance', 'marketing', 'negotiation', 'analytics', 'development',
] as const;

export type SkillId = (typeof SKILL_IDS)[number];
export type Skills = Record<SkillId, { level: number; xp: number }>;
export type SkillPoints = Record<SkillId, number>;

export const SKILL_RULES = { points: 12, baseLevel: 1, maxStartLevel: 6 } as const;

export const SKILL_INFO: Record<SkillId, { name: string; effects: string }> = {
  management: { name: 'Управление', effects: 'Эффективность сотрудников, отделы, скорость задач' },
  finance: { name: 'Финансы', effects: 'Контроль расходов, бюджет, анализ прибыли' },
  marketing: { name: 'Маркетинг', effects: 'Реклама, привлечение клиентов, узнаваемость' },
  negotiation: { name: 'Переговоры', effects: 'Условия поставщиков, партнёры, контракты' },
  analytics: { name: 'Аналитика', effects: 'Прогноз спроса, конкуренты, выявление рисков' },
  development: { name: 'Разработка', effects: 'Создание продуктов, скорость технических проектов' },
};

export function emptyPoints(): SkillPoints {
  return { management: 0, finance: 0, marketing: 0, negotiation: 0, analytics: 0, development: 0 };
}

export function skillsFromPoints(points: SkillPoints): Skills {
  const maxAdd = SKILL_RULES.maxStartLevel - SKILL_RULES.baseLevel;
  let total = 0;
  const out = {} as Skills;
  for (const id of SKILL_IDS) {
    const p = points[id];
    if (!Number.isInteger(p) || p < 0 || p > maxAdd) throw new Error(`Недопустимое значение навыка: ${id}`);
    total += p;
    out[id] = { level: SKILL_RULES.baseLevel + p, xp: 0 };
  }
  if (total !== SKILL_RULES.points) throw new Error(`Нужно распределить ровно ${SKILL_RULES.points} очков`);
  return out;
}
