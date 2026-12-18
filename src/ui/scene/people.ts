import type { Hired } from '../../modules/staff/team';
import { MODELS, type Part } from './models';

const SHIRT: Record<string, string> = {
  developer: '#3f6fb5', designer: '#b564a8', manager: '#d98b3f', accountant: '#4f9a7a',
  marketer: '#d1574b', sales: '#8a6fc0', department_head: '#2f3640',
};
const SKIN = ['#f1c9a5', '#e0a97d', '#c68863', '#8d5a3b'];
const HAIR = ['#2b2118', '#5a3a22', '#a0722f', '#1b1b1f', '#8a8a8f'];
const PANTS = '#2f3a4a', SHOE = '#1e2024';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string): Part => ({ t: 'box', x, y, z, w, h, d, c });
/** Кресло из каталога, развёрнутое спинкой назад: человек смотрит в −z, то есть на стол. */
const turned = (p: Part): Part => ({ ...p, x: -p.x, z: -p.z });

/**
 * Сидящий сотрудник с собственным креслом. Координаты в системе стола:
 * центр кресла сдвинут на seatZ за стол, лицо смотрит на стол (−z).
 */
export function personParts(e: Hired, seatZ: number): Part[] {
  const h = hash(e.id), skin = SKIN[h % SKIN.length]!, hair = HAIR[(h >>> 4) % HAIR.length]!, shirt = SHIRT[e.position] ?? '#3f6fb5';
  const body: Part[] = [
    ...[-0.1, 0.1].flatMap((x) => [
      box(x, 0.5, -0.16, 0.12, 0.12, 0.4, PANTS),
      box(x, 0.03, -0.32, 0.11, 0.55, 0.11, PANTS),
      box(x, 0, -0.35, 0.11, 0.05, 0.2, SHOE),
    ]),
    box(0, 0.5, 0.01, 0.36, 0.54, 0.2, shirt),
    ...[-0.22, 0.22].flatMap((x) => [
      box(x, 0.74, 0, 0.08, 0.3, 0.08, shirt),
      box(x * 0.9, 0.76, -0.19, 0.07, 0.05, 0.34, shirt),
      box(x * 0.9, 0.76, -0.4, 0.07, 0.05, 0.08, skin),
    ]),
    box(0, 1.04, -0.01, 0.09, 0.06, 0.09, skin),
    { t: 'ball', x: 0, y: 1.19, z: -0.01, r: 0.12, c: skin },
    { t: 'ball', x: 0, y: 1.24, z: 0.03, r: 0.115, c: hair },
  ];
  return [...(MODELS.chair ?? []).map(turned), ...body].map((p) => ({ ...p, z: p.z + seatZ }));
}
