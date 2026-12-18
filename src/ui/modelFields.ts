import type { BusinessModel } from '../modules/company';

export const MODEL_FIELDS: readonly { key: keyof BusinessModel; label: string }[] = [
  { key: 'sphere', label: 'Сфера деятельности' },
  { key: 'products', label: 'Продукты и услуги' },
  { key: 'audience', label: 'Целевая аудитория' },
  { key: 'resources', label: 'Необходимые ресурсы' },
  { key: 'income', label: 'Способы заработка' },
  { key: 'expenses', label: 'Основные расходы' },
  { key: 'risks', label: 'Риски' },
  { key: 'tasks', label: 'Стартовые задачи' },
];
