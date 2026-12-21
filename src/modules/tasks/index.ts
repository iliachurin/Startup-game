import type { Company } from '../company';
import { credit, scaleOf } from '../economy/spend';
import { goodById, GOODS, SECTIONS, type Good, type SectionId } from '../market/catalog';
import { marketOf, takeStock } from '../market';
import { researchEffects } from '../research';
import type { GameSave } from '../saves';
import { effects } from '../staff/team';
import { hash, hash01 } from '../util/hash';

export const TASK_KINDS = ['deliver', 'work', 'stock_branch'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const isTaskKind = (v: unknown): v is TaskKind => TASK_KINDS.includes(v as TaskKind);

/** Всё, что ИИ может вернуть про задание. Количество, срок и награду считает игра. */
export interface TaskDraft { kind: TaskKind; goodId?: string; tier: 1 | 2 | 3; title: string; text: string }

export interface Task {
  id: string;
  kind: TaskKind;
  tier: 1 | 2 | 3;
  title: string;
  text: string;
  goodId?: string;
  qty?: number;
  /** Работа: сколько дней нужно команде */
  days?: number;
  daysLeft?: number;
  reward: number;
  deadlineDay: number;
  status: 'open' | 'active';
  source: 'ai' | 'local';
}

export interface TaskBoard { generatedAt: string; source: 'ai' | 'local'; seq: number; tasks: Task[]; history: string[]; done: number; failed: number }

/** Задания обновляются раз в 24 часа реального времени. */
export const TASK_PERIOD_MS = 24 * 60 * 60 * 1000;

export interface TaskContext {
  companyName: string;
  description: string;
  categoryId: string;
  businessId: string;
  day: number;
  seed: string;
  hasBranch: boolean;
  goods: { id: string; name: string; section: SectionId }[];
  want: { deliver: number; work: number; stock: number };
  workIdeas: string[];
  history: string[];
}

// ---------- Профиль бизнеса: что ему заказывают ----------

interface Profile { sections: SectionId[]; work: boolean }

const BY_TEMPLATE: Record<string, Profile> = {
  it: { sections: ['electronics'], work: true },
  software: { sections: ['electronics'], work: true },
  games: { sections: ['electronics'], work: true },
  eshop: { sections: ['household', 'electronics', 'food'], work: false },
  electronics: { sections: ['electronics'], work: false },
  factory: { sections: ['materials', 'furniture'], work: false },
  logistics: { sections: ['food', 'household', 'furniture', 'electronics', 'cars'], work: false },
  marketing: { sections: [], work: true },
  consulting: { sections: [], work: true },
  restaurant: { sections: ['food', 'household'], work: false },
};
const BY_CATEGORY: Record<string, string> = { tech: 'it', trade: 'eshop', industry: 'factory', services: 'marketing', food: 'restaurant' };

export function businessId(c: Company): string {
  return c.origin.kind === 'template' ? c.origin.templateId : (BY_CATEGORY[c.categoryId] ?? 'marketing');
}
export const profileFor = (c: Company): Profile => BY_TEMPLATE[businessId(c)] ?? BY_TEMPLATE.marketing!;

/** Товары, которые заказчики просят у этого бизнеса. */
export function allowedGoods(c: Company): Good[] {
  const p = profileFor(c);
  return GOODS.filter((g) => p.sections.includes(g.section));
}

export const boardOf = (g: GameSave): TaskBoard | null => g.tasks ?? null;

export function tasksDue(g: GameSave, now: number): boolean {
  const b = boardOf(g);
  return !b || !(now - Date.parse(b.generatedAt) < TASK_PERIOD_MS);
}

export function msUntilRefresh(g: GameSave, now: number): number {
  const b = boardOf(g);
  return b ? Math.max(0, TASK_PERIOD_MS - (now - Date.parse(b.generatedAt))) : 0;
}

/** Сколько заданий каждого вида просим у ИИ. Всего четыре. */
export function wantMix(g: GameSave): TaskContext['want'] {
  const p = profileFor(g.company), goods = allowedGoods(g.company).length > 0;
  if (!goods) return { deliver: 0, work: 4, stock: 0 };
  if (!p.work) return g.branch ? { deliver: 3, work: 0, stock: 1 } : { deliver: 4, work: 0, stock: 0 };
  return g.branch ? { deliver: 1, work: 2, stock: 1 } : { deliver: 2, work: 2, stock: 0 };
}

export function contextFor(g: GameSave, nowMs: number): TaskContext {
  const goods = allowedGoods(g.company).map((x) => ({ id: x.id, name: x.name, section: x.section }));
  // Для филиала просим только то, что можно продавать в магазине
  const retail = goods.filter((x) => SECTIONS.find((s) => s.id === x.section)?.retail);
  return {
    companyName: g.company.name, description: g.company.description, categoryId: g.company.categoryId, businessId: businessId(g.company),
    day: g.day, seed: `${g.id}:${Math.floor(nowMs / TASK_PERIOD_MS)}`, hasBranch: !!g.branch,
    goods: g.branch ? retail.length ? retail : goods : goods,
    want: wantMix(g),
    workIdeas: g.company.model.tasks.split(/[;\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 5),
    history: (boardOf(g)?.history ?? []).slice(-12),
  };
}

// ---------- Игровые правила: количество, срок, награда ----------

const LOT_TIER = [1, 2, 3] as const;
const DEADLINE = { deliver: [4, 6, 9], stock_branch: [6, 9, 12], work: [6, 10, 15] } as const;
const WORK = { days: [3, 6, 10], reward: [20_000, 60_000, 130_000] } as const;
const MARGIN = [1.3, 1.4, 1.5] as const;

function bonus(g: GameSave): number {
  return 1 + (g.skills.negotiation.level - 1) * 0.04 + (g.reputation - 50) / 250 + researchEffects(g).taskBonus;
}

export function buildTask(g: GameSave, d: TaskDraft, id: string, source: 'ai' | 'local'): Task | null {
  const t = d.tier - 1, scale = scaleOf(g), common = { id, kind: d.kind, tier: d.tier, title: d.title, text: d.text, status: 'open' as const, source };
  if (d.kind === 'work') {
    return { ...common, days: WORK.days[t]!, reward: Math.round(WORK.reward[t]! * scale * bonus(g)), deadlineDay: g.day + DEADLINE.work[t]! };
  }
  const good = d.goodId ? goodById(d.goodId) : undefined;
  if (!good || !allowedGoods(g.company).some((x) => x.id === good.id)) return null;
  if (d.kind === 'stock_branch' && (!g.branch || !SECTIONS.find((s) => s.id === good.section)?.retail)) return null;
  const qty = good.lot * LOT_TIER[t]!, cost = good.price * scale * qty;
  const reward = d.kind === 'deliver' ? cost * MARGIN[t]! * bonus(g) : cost * 0.25 * bonus(g);
  return { ...common, goodId: good.id, qty, reward: Math.round(reward), deadlineDay: g.day + DEADLINE[d.kind][t]! };
}

/** Новая доска: открытые задания заменяются, начатая работа остаётся. */
export function applyBoard(g: GameSave, drafts: readonly TaskDraft[], source: 'ai' | 'local', nowISO: string): GameSave {
  const old = boardOf(g);
  let seq = old?.seq ?? 0;
  const keep = (old?.tasks ?? []).filter((t) => t.status === 'active');
  const titles = new Set(keep.map((t) => t.title));
  const fresh: Task[] = [];
  for (const d of drafts) {
    if (titles.has(d.title)) continue;
    const task = buildTask(g, d, `${g.id}-t${++seq}`, source);
    if (task) { fresh.push(task); titles.add(d.title); }
  }
  return { ...g, tasks: { generatedAt: nowISO, source, seq, tasks: [...keep, ...fresh], history: [...(old?.history ?? []), ...fresh.map((t) => t.title)].slice(-30), done: old?.done ?? 0, failed: old?.failed ?? 0 } };
}

// ---------- Действия игрока ----------

const mustBoard = (g: GameSave) => { const b = boardOf(g); if (!b) throw new Error('Заданий пока нет'); return b; };
const without = (b: TaskBoard, id: string) => b.tasks.filter((t) => t.id !== id);

export function acceptWork(g: GameSave, id: string): GameSave {
  const b = mustBoard(g), t = b.tasks.find((x) => x.id === id);
  if (!t || t.kind !== 'work' || t.status !== 'open') throw new Error('Это задание уже недоступно');
  if (b.tasks.some((x) => x.kind === 'work' && x.status === 'active')) throw new Error('Сначала закончите текущую работу');
  return { ...g, tasks: { ...b, tasks: b.tasks.map((x) => (x.id === id ? { ...x, status: 'active' as const, daysLeft: x.days } : x)) } };
}

/** Сдать доставку со склада или выставить товар в филиале. Награда зависит от качества товара. */
export function completeTask(g: GameSave, id: string): GameSave {
  const b = mustBoard(g), t = b.tasks.find((x) => x.id === id);
  if (!t || t.kind === 'work' || !t.goodId || !t.qty) throw new Error('Это задание уже недоступно');
  const m = marketOf(g);
  let next = g, reward = t.reward;
  if (t.kind === 'deliver') {
    const line = m.stock[t.goodId];
    if (!line || line.qty < t.qty) throw new Error(`На складе не хватает: нужно ${t.qty}, есть ${line?.qty ?? 0}`);
    reward = Math.round(t.reward * (0.8 + line.quality / 500));
    next = { ...g, market: { ...m, stock: takeStock(m.stock, t.goodId, t.qty) } };
  } else {
    const line = g.branch?.stock[t.goodId];
    if (!line || line.qty < t.qty) throw new Error(`В филиале не хватает: нужно ${t.qty}, есть ${line?.qty ?? 0}`);
  }
  next = credit(next, reward, 'contract', `Задание: ${t.title}`);
  return { ...next, reputation: Math.min(100, next.reputation + 1), tasks: { ...b, tasks: without(b, id), done: b.done + 1 } };
}

export function dropTask(g: GameSave, id: string): GameSave {
  const b = mustBoard(g), t = b.tasks.find((x) => x.id === id);
  if (!t) return g;
  const penalty = t.status === 'active' ? 3 : 0;
  return { ...g, reputation: Math.max(0, g.reputation - penalty), tasks: { ...b, tasks: without(b, id), failed: b.failed + (penalty ? 1 : 0) } };
}

/** Один день: работа продвигается, просроченное снимается (начатое с потерей репутации). */
export function taskDay(g: GameSave): GameSave {
  const b = boardOf(g);
  if (!b) return g;
  let s = g, failed = 0, done = 0;
  const left: Task[] = [];
  for (const t of b.tasks) {
    let cur = t;
    if (t.kind === 'work' && t.status === 'active') {
      const daysLeft = (t.daysLeft ?? 0) - effects(g).speed;
      if (daysLeft <= 0) {
        s = credit(s, t.reward, 'contract', `Работа: ${t.title}`);
        s = { ...s, reputation: Math.min(100, s.reputation + 2) };
        done++;
        continue;
      }
      cur = { ...t, daysLeft };
    }
    if (g.day >= cur.deadlineDay) {
      if (cur.status === 'active') { failed++; s = { ...s, reputation: Math.max(0, s.reputation - 3) }; }
      continue;
    }
    left.push(cur);
  }
  return { ...s, tasks: { ...b, tasks: left, done: b.done + done, failed: b.failed + failed } };
}

// ---------- Запасной генератор (без сети) ----------

const CLIENTS = ['ИП Соколов', 'Студия «Маяк»', '«Север Групп»', 'Семейная пекарня', '«Орбита»', 'Клиника «Линия»', 'Школа №12', 'Кафе «Причал»'];
const DELIVER_TEXT = [
  (c: string, n: string) => `${c} просит срочно привезти ${n}. Закупите на рынке и доставьте со склада.`,
  (c: string, n: string) => `У ${c} закончились запасы: нужны ${n}. Подберите поставщика и привезите партию.`,
  (c: string, n: string) => `${c} готов платить за быструю поставку: ${n}. Проверьте склад и отвезите заказ.`,
];
const GENERIC_WORK = ['Консультация для клиента', 'Небольшой проект на заказ', 'Разовая услуга для соседнего бизнеса', 'Подготовка отчёта'];

/** Детерминированно по seed: те же входные данные дают те же задания. */
export function localDrafts(ctx: TaskContext): TaskDraft[] {
  const out: TaskDraft[] = [];
  const pick = <T,>(arr: readonly T[], k: string) => arr[hash(`${ctx.seed}:${k}`) % arr.length]!;
  const tier = (k: string) => (1 + (hash(`${ctx.seed}:${k}:tier`) % 3)) as 1 | 2 | 3;
  const used = new Set<string>();
  const goods = ctx.goods, recent = new Set(ctx.history);
  const goodFor = (k: string) => {
    const pool = goods.filter((x) => !used.has(x.id));
    const list = pool.length ? pool : goods;
    return list.length ? list[hash(`${ctx.seed}:${k}`) % list.length]! : null;
  };
  for (let i = 0; i < ctx.want.deliver; i++) {
    const good = goodFor(`d${i}`);
    if (!good) break;
    used.add(good.id);
    out.push({ kind: 'deliver', goodId: good.id, tier: tier(`d${i}`), title: `Поставка: ${good.name}`, text: pick(DELIVER_TEXT, `dt${i}`)(pick(CLIENTS, `dc${i}`), good.name.toLowerCase()) });
  }
  for (let i = 0; i < ctx.want.stock; i++) {
    const good = goodFor(`s${i}`);
    if (!good) break;
    used.add(good.id);
    out.push({ kind: 'stock_branch', goodId: good.id, tier: tier(`s${i}`), title: `Заполнить полки: ${good.name}`, text: `Покупатели спрашивают ${good.name.toLowerCase()}. Привезите товар в филиал, пока полки не опустели.` });
  }
  // Идеи компании, дополненные общими: разные задания в одной выдаче не повторяются
  const rot = ctx.workIdeas.length ? hash(ctx.seed) % ctx.workIdeas.length : 0;
  const ideas = [...new Set([...ctx.workIdeas.slice(rot), ...ctx.workIdeas.slice(0, rot), ...GENERIC_WORK])];
  for (let i = 0; i < ctx.want.work; i++) {
    const idea = ideas[i % ideas.length]!, client = pick(CLIENTS, `wc${i}`);
    const title = `${idea.charAt(0).toUpperCase()}${idea.slice(1)}`.slice(0, 60);
    out.push({ kind: 'work', tier: tier(`w${i}`), title: recent.has(title) ? `${title} (${client})` : title, text: `${client} обратился с просьбой: ${idea.toLowerCase()}. Команда возьмёт работу и сдаст в срок.` });
  }
  return out.map((d, i) => ({ ...d, tier: (hash01(`${ctx.seed}:${i}`) < 0.2 ? 3 : d.tier) as 1 | 2 | 3 }));
}
