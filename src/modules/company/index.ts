/** Бизнес-модель: у шаблона готова, для своей идеи заполняет игрок (с этапа 6 поможет ИИ). */
export interface BusinessModel {
  sphere: string;
  products: string;
  audience: string;
  resources: string;
  income: string;
  expenses: string;
  risks: string;
  tasks: string;
}

export interface Company {
  id: string;
  name: string;
  description: string;
  countryId: string;
  categoryId: string;
  origin: { kind: 'template'; templateId: string } | { kind: 'custom' };
  model: BusinessModel;
  foundedAtDay: number;
}
