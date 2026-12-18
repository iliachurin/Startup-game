export interface Product {
  id: string;
  name: string;
  materials: Record<string, number>;
  unitsPerDay: number;
  quality: number;
  price: number;
  audience: string;
}
