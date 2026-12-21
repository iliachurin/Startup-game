export interface Section {
  id: string;
  title: string;
  icon: string;
  stage: number | null;
  planned: string[];
}

export const SECTIONS: readonly Section[] = [
  { id: 'office', title: 'Офис', icon: 'office', stage: 3, planned: ['Изометрическая сцена', 'Расстановка и поворот мебели', 'Пол, стены, освещение', 'Сохранение интерьера'] },
  { id: 'company', title: 'Компания', icon: 'company', stage: 2, planned: ['Название и описание', 'Страна и сфера деятельности', 'Навыки основателя'] },
  { id: 'finance', title: 'Финансы', icon: 'finance', stage: 4, planned: ['Баланс и история операций', 'Доходы, расходы, прибыль', 'Налоги и аренда', 'Первые заказы'] },
  { id: 'staff', title: 'Персонал', icon: 'staff', stage: 5, planned: ['Найм и увольнение', 'Должности и зарплаты', 'Отделы', 'Эффективность'] },
  { id: 'supply', title: 'Поставки', icon: 'supply', stage: 5, planned: ['Поставщики', 'Закупки и доставка', 'Складские запасы'] },
  { id: 'market', title: 'Рынок', icon: 'market', stage: 7, planned: ['Разделы с товарами и поставщиками', 'Закупка на склад или в филиал'] },
  { id: 'tasks', title: 'Задания', icon: 'tasks', stage: 7, planned: ['Задания для вашего бизнеса раз в 24 часа'] },
  { id: 'production', title: 'Производство', icon: 'production', stage: 5, planned: ['Продукты', 'Оборудование', 'Себестоимость и качество'] },
  { id: 'marketing', title: 'Маркетинг', icon: 'marketing', stage: 7, planned: ['Рекламные кампании', 'Соцсети и блогеры', 'Цены и скидки', 'Изучение аудитории'] },
  { id: 'growth', title: 'Развитие', icon: 'growth', stage: 7, planned: ['Инвестиции', 'Филиалы', 'Покупка компаний', 'Новые рынки'] },
  { id: 'branch', title: 'Филиал', icon: 'branch', stage: 7, planned: ['Свой магазин с 3D-залом'] },
  { id: 'news', title: 'Новости', icon: 'news', stage: 6, planned: ['События от ИИ', 'Последствия для денег, репутации и спроса'] },
  { id: 'research', title: 'Исследования', icon: 'research', stage: 7, planned: ['Механика в ТЗ пока не описана, её нужно спроектировать'] },
  { id: 'shop', title: 'Магазин мебели', icon: 'shop', stage: 3, planned: ['Каталог мебели и техники', 'Покупка и продажа предметов'] },
];
