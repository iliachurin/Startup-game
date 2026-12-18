import { COUNTRIES } from './config';
import type { CountryConfig } from './types';

export type { CountryConfig };

export function listCountries(): readonly CountryConfig[] {
  return COUNTRIES;
}

export function getCountry(id: string): CountryConfig {
  const c = COUNTRIES.find((x) => x.id === id);
  if (!c) throw new Error(`Неизвестная страна: ${id}`);
  return c;
}

/**
 * Единственный способ получить стартовый капитал.
 * Намеренно принимает только страну: шаблон, идея и ответ ИИ повлиять не могут.
 */
export function getStartingCapital(countryId: string): number {
  return getCountry(countryId).startingCapital;
}

export function formatMoney(amount: number, country: CountryConfig): string {
  return new Intl.NumberFormat(country.currency.locale, {
    style: 'currency', currency: country.currency.code, maximumFractionDigits: 0,
  }).format(amount);
}
