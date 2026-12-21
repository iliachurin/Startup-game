export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Детерминированное число из [0, 1): одно и то же для одной строки, перезагрузка его не меняет. */
export const hash01 = (s: string) => hash(s) / 4294967296;

/** Целое число продаж из дробного ожидания: 0,4 в среднем даёт 4 продажи за 10 дней. */
export const rollCount = (expected: number, seed: string) => Math.max(0, Math.floor(expected + hash01(seed)));
