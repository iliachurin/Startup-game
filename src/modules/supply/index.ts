export interface Supplier {
  id: string;
  name: string;
  price: number;
  deliveryDays: number;
  reliability: number;
  quality: number;
  maxOrder: number;
}

export type Inventory = Record<string, number>;
