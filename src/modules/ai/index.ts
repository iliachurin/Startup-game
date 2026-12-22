import type { BusinessModel } from '../company';
import { EVENT_KINDS, isEventKind, type EventKind, type GameEvent } from '../events';
import { isTaskKind, localDrafts, type TaskContext, type TaskDraft } from '../tasks';

/** Всё, что ИИ может вернуть про событие. Денежных полей нет, последствия считает events/effects. */
export type EventDraft = Pick<GameEvent, 'kind' | 'severity' | 'title' | 'text'>;

export interface EventContext {
  companyName: string;
  description: string;
  categoryId: string;
  day: number;
  reputation: number;
  /** Заголовки последних событий, чтобы не повторяться. */
  history: string[];
}

export interface IdeaDraft { description: string; model: BusinessModel }

/** Граница с ИИ. Реализации ходят на серверную функцию, а не в DeepSeek напрямую. */
export interface NarrativeProvider {
  generateEvent(context: EventContext): Promise<EventDraft>;
  describeIdea(idea: string, categoryName: string): Promise<IdeaDraft>;
  generateTasks(context: TaskContext): Promise<TaskDraft[]>;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Ответ ИИ — недоверенные данные: берём только известные поля и режем длину. */
export function sanitizeEvent(raw: unknown): EventDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, 80), text = str(r.text, 400);
  const severity = Math.round(Number(r.severity));
  if (!isEventKind(r.kind) || !title || !text || !(severity >= 1 && severity <= 3)) return null;
  return { kind: r.kind, severity: severity as 1 | 2 | 3, title, text };
}

const MODEL_KEYS: (keyof BusinessModel)[] = ['sphere', 'products', 'audience', 'resources', 'income', 'expenses', 'risks', 'tasks'];

export function sanitizeIdea(raw: unknown): IdeaDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const m = (r.model ?? {}) as Record<string, unknown>;
  const model = Object.fromEntries(MODEL_KEYS.map((k) => [k, str(m[k], 300)])) as unknown as BusinessModel;
  const description = str(r.description, 600);
  if (!description || MODEL_KEYS.every((k) => !model[k])) return null;
  return { description, model };
}

/** Задания от ИИ: только известные виды и товары из списка; количество и награду посчитает игра. */
export function sanitizeTasks(raw: unknown, ctx: TaskContext): TaskDraft[] {
  const list = raw && typeof raw === 'object' ? (raw as { tasks?: unknown }).tasks : null;
  if (!Array.isArray(list)) return [];
  const ids = new Set(ctx.goods.map((g) => g.id)), seen = new Set<string>(), out: TaskDraft[] = [];
  const left = { ...ctx.want };
  for (const item of list.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const title = str(r.title, 60), text = str(r.text, 300), tier = Math.round(Number(r.tier));
    if (!isTaskKind(r.kind) || !title || !text || !(tier >= 1 && tier <= 3) || seen.has(title)) continue;
    const slot = r.kind === 'stock_branch' ? 'stock' : r.kind;
    if (left[slot] <= 0) continue;
    if (r.kind !== 'work' && !(typeof r.goodId === 'string' && ids.has(r.goodId))) continue;
    left[slot]--;
    seen.add(title);
    out.push({ kind: r.kind, ...(r.kind === 'work' ? {} : { goodId: r.goodId as string }), tier: tier as 1 | 2 | 3, title, text });
  }
  return out;
}

// ---------- Встроенный запасной генератор (без сети) ----------

const LOCAL: Record<EventKind, [string, string]> = {
  shortage: ['Перебои с материалами', 'Поставщики не успевают за спросом, пришлось докупать часть материалов по высокой цене.'],
  delivery_delay: ['Задержка доставки', 'Курьерская служба сорвала сроки, клиенты ждут дольше обычного.'],
  competitor: ['Новый конкурент', 'На рынок вышла компания с похожим предложением и агрессивной рекламой.'],
  demand_up: ['Всплеск интереса', 'О вас написали в местном сообществе, заявок стало заметно больше.'],
  demand_down: ['Спад спроса', 'Клиенты стали экономить, обращений меньше обычного.'],
  bad_reviews: ['Недовольный клиент', 'Критичный отзыв разошёлся по соцсетям и задел репутацию.'],
  employee_leave: ['Сотрудник задумался об уходе', 'Один из коллег получил встречное предложение, пришлось срочно обсуждать условия.'],
  investor_offer: ['Интерес инвестора', 'Частный инвестор познакомился с проектом и вложил небольшую сумму.'],
  market_trend: ['Рыночный тренд', 'В вашей нише растёт интерес к новым форматам, это подталкивает спрос.'],
  crisis: ['Экономические трудности', 'В отрасли непростой период: растут цены, клиенты откладывают покупки.'],
  campaign_success: ['Удачная кампания', 'Недавняя акция сработала лучше ожиданий и привела новых клиентов.'],
  new_technology: ['Новая технология', 'Появился инструмент, который ускоряет работу. Его внедрение стоит денег, но обещает рост.'],
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Работает без сети. Вид события зависит от дня и состояния компании, повторы редки. */
export const localProvider: NarrativeProvider = {
  async generateEvent(ctx) {
    const h = hash(`${ctx.companyName}:${ctx.day}`);
    const recent = new Set(ctx.history);
    const pool = EVENT_KINDS.filter((k) => !recent.has(LOCAL[k][0]));
    const kinds = pool.length ? pool : EVENT_KINDS;
    // Репутация ниже 40 — чаще неприятности, выше 70 — чаще хорошие новости.
    const good: EventKind[] = ['demand_up', 'market_trend', 'campaign_success', 'investor_offer', 'new_technology'];
    const weighted = kinds.filter((k) => (ctx.reputation >= 70 ? good.includes(k) : ctx.reputation < 40 ? !good.includes(k) : true));
    const list = weighted.length ? weighted : kinds;
    const kind = list[h % list.length]!;
    const [title, text] = LOCAL[kind];
    return { kind, severity: (1 + ((h >>> 8) % 3)) as 1 | 2 | 3, title, text };
  },
  async describeIdea() {
    throw new Error('Разбор идеи требует подключения ИИ. Заполните модель вручную.');
  },
  async generateTasks(ctx) {
    return localDrafts(ctx);
  },
};

// ---------- Серверная функция Appwrite ----------

export interface RemoteConfig {
  endpoint: string; projectId: string; functionId: string;
  /** Заголовки сессии вошедшего игрока: с ними функцию можно закрыть от гостей. */
  sessionHeaders?: () => Record<string, string>;
}

/** Вызывает Appwrite Function через REST. Ключ DeepSeek хранится только в функции. */
export function createRemoteProvider(cfg: RemoteConfig): NarrativeProvider {
  async function call(task: 'event' | 'idea' | 'tasks', payload: unknown): Promise<unknown> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 40_000);
    try {
      const res = await fetch(`${cfg.endpoint.replace(/\/$/, '')}/functions/${encodeURIComponent(cfg.functionId)}/executions`, {
        method: 'POST',
        ...(Object.keys(cfg.sessionHeaders?.() ?? {}).length ? { credentials: 'include' as const } : {}),
        headers: { 'Content-Type': 'application/json', 'X-Appwrite-Project': cfg.projectId, ...cfg.sessionHeaders?.() },
        body: JSON.stringify({ body: JSON.stringify({ task, ...(payload as object) }), async: false, method: 'POST', path: '/' }),
        signal: ctrl.signal,
      });
      const exec = (await res.json()) as { responseStatusCode?: number; responseBody?: string; message?: string };
      if (!res.ok) throw new Error(exec.message ?? `Appwrite: ${res.status}`);
      if ((exec.responseStatusCode ?? 0) >= 400) throw new Error('Функция ИИ вернула ошибку');
      return JSON.parse(exec.responseBody ?? 'null');
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    async generateEvent(ctx) {
      const draft = sanitizeEvent(await call('event', { context: ctx }));
      if (!draft) throw new Error('ИИ вернул ответ в неверном формате');
      return draft;
    },
    async describeIdea(idea, categoryName) {
      const draft = sanitizeIdea(await call('idea', { idea: idea.slice(0, 2000), category: categoryName }));
      if (!draft) throw new Error('ИИ вернул ответ в неверном формате');
      return draft;
    },
    async generateTasks(ctx) {
      const drafts = sanitizeTasks(await call('tasks', { context: ctx }), ctx);
      if (!drafts.length) throw new Error('ИИ вернул ответ в неверном формате');
      return drafts;
    },
  };
}

/** Сначала ИИ; если он недоступен или ответил ерунду — запасной генератор. */
export function withFallback(primary: NarrativeProvider, primarySource: 'ai' | 'local' = 'ai', fallback: NarrativeProvider = localProvider): NarrativeProvider & { lastSource: 'ai' | 'local' } {
  const self = {
    lastSource: primarySource,
    async generateEvent(ctx: EventContext) {
      try { self.lastSource = primarySource; return await primary.generateEvent(ctx); }
      catch { self.lastSource = 'local'; return fallback.generateEvent(ctx); }
    },
    describeIdea: (idea: string, category: string) => primary.describeIdea(idea, category),
    async generateTasks(ctx: TaskContext) {
      try { self.lastSource = primarySource; return await primary.generateTasks(ctx); }
      catch { self.lastSource = 'local'; return fallback.generateTasks(ctx); }
    },
  };
  return self;
}
