export interface CountryConfig {
  id: string;
  name: string;
  currency: { code: string; locale: string };
  /** Единственный источник стартового капитала. Целое число в валюте страны. */
  startingCapital: number;
  /** Сколько местной валюты стоит одна базовая единица цены (мебель, помещения). */
  priceIndex: number;
  /** Множители относительно базового уровня 1.0 */
  multipliers: {
    prices: number;
    salaries: number;
    rent: number;
    supplies: number;
    marketSize: number;
  };
  taxes: { profit: number; payroll: number };
  economy: { inflationYearly: number; volatility: number };
  /** id шаблонов бизнеса, недоступных в этой стране */
  restrictedBusinesses: readonly string[];
}
