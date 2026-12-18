import type { CountryConfig } from './types';

// Новая страна = новая запись в этом массиве. Логику менять не нужно.
// Числа черновые, баланс настраивается на этапе 4.
export const COUNTRIES: readonly CountryConfig[] = [
  {
    id: 'ru', name: 'Россия',
    currency: { code: 'RUB', locale: 'ru-RU' },
    startingCapital: 1_500_000, priceIndex: 1,
    multipliers: { prices: 1, salaries: 1, rent: 1, supplies: 1, marketSize: 1 },
    taxes: { profit: 0.25, payroll: 0.3 },
    economy: { inflationYearly: 0.06, volatility: 0.5 },
    restrictedBusinesses: [],
  },
  {
    id: 'us', name: 'США',
    currency: { code: 'USD', locale: 'en-US' },
    startingCapital: 50_000, priceIndex: 0.022,
    multipliers: { prices: 1.8, salaries: 3.2, rent: 2.8, supplies: 1.4, marketSize: 2.5 },
    taxes: { profit: 0.21, payroll: 0.0765 },
    economy: { inflationYearly: 0.03, volatility: 0.35 },
    restrictedBusinesses: [],
  },
  {
    id: 'de', name: 'Германия',
    currency: { code: 'EUR', locale: 'de-DE' },
    startingCapital: 40_000, priceIndex: 0.018,
    multipliers: { prices: 1.6, salaries: 2.6, rent: 2.1, supplies: 1.3, marketSize: 1.6 },
    taxes: { profit: 0.3, payroll: 0.21 },
    economy: { inflationYearly: 0.025, volatility: 0.25 },
    restrictedBusinesses: [],
  },
];
