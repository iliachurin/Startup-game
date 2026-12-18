export type Rotation = 0 | 90 | 180 | 270;

export interface PlacedItem {
  id: string;
  catalogId: string;
  /** Левая верхняя клетка занятого прямоугольника */
  x: number;
  y: number;
  rotation: Rotation;
  /** Сколько заплачено. От этого считается цена продажи; у стартовой мебели 0. */
  paid: number;
}

export interface OfficeState {
  level: 1 | 2 | 3 | 4 | 5;
  floorId: string;
  wallId: string;
  lightingId: string;
  owned: string[];
  items: PlacedItem[];
}

function starterItems(): PlacedItem[] {
  return [
    { id: 'starter-desk', catalogId: 'desk', x: 4, y: 2, rotation: 0, paid: 0 },
    { id: 'starter-chair', catalogId: 'chair', x: 5, y: 4, rotation: 180, paid: 0 },
    { id: 'starter-laptop', catalogId: 'laptop', x: 5, y: 2, rotation: 0, paid: 0 },
    { id: 'starter-plant', catalogId: 'plant', x: 10, y: 0, rotation: 0, paid: 0 },
  ];
}

export function newOffice(): OfficeState {
  return { level: 1, floorId: 'oak', wallId: 'white', lightingId: 'day', owned: ['oak', 'white', 'day'], items: starterItems() };
}

/** Сохранения этапа 2 ещё не знали про мебель: выдаём им стартовый офис. */
export function normalizeOffice(o: Partial<OfficeState> | undefined): OfficeState {
  return o && Array.isArray(o.owned) && Array.isArray(o.items) ? (o as OfficeState) : newOffice();
}
