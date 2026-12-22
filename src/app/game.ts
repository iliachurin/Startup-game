import { useSyncExternalStore } from 'react';
import { authMessage, type User } from '../modules/appwrite/auth';
import { AppwriteError } from '../modules/appwrite/client';
import type { GameSave } from '../modules/saves';
import { createRemoteSaves } from '../modules/saves/cloud';
import { createLocalRepository, GUEST_KEY, type LocalRepository } from '../modules/saves/local';
import { emptyMeta, pendingIds, reconcile, syncAll, type SyncContext } from '../modules/saves/sync';
import { appwrite, auth, savesTable } from './appwrite';
import { officeUi } from './officeUi';

const ACTIVE = 'startup-life:active';
const USER = 'startup-life:user';

export type SyncStatus = 'idle' | 'syncing' | 'saved' | 'offline' | 'error';

interface State {
  saves: GameSave[];
  activeId: string | null;
  ready: boolean;
  user: User | null;
  sync: SyncStatus;
  syncError: string;
  /** Компании без аккаунта на этом устройстве, которые можно перенести в аккаунт */
  guestCount: number;
}

/** Всё, что относится к вошедшему пользователю. При выходе объект выбрасывается целиком. */
interface Cloud {
  ctx: SyncContext;
  metaKey: string;
  cacheKey: string;
  /** Очередь: обмены с облаком не должны идти параллельно */
  queue: Promise<unknown>;
  timer: number;
}

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  } catch { /* хранилище недоступно */ }
};

const guest = createLocalRepository(GUEST_KEY);
let repo: LocalRepository = guest;
let cloud: Cloud | null = null;
let state: State = { saves: [], activeId: null, ready: false, user: null, sync: 'idle', syncError: '', guestCount: 0 };
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

async function refresh(activeId: string | null) {
  const saves = await repo.list();
  const guestCount = cloud ? (await guest.list()).length : 0;
  write(ACTIVE, activeId);
  set({ saves, activeId, guestCount, ready: true });
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const persistMeta = (c: Cloud) => write(c.metaKey, JSON.stringify(c.ctx.meta));

function openCloud(user: User): Cloud {
  const cacheKey = `${GUEST_KEY}:user:${user.id}`;
  // Метки обмена привязаны к таблице: при смене таблицы локальные компании зальются в новую, а не удалятся
  const metaKey = `${cacheKey}:meta:${savesTable.databaseId}/${savesTable.tableId}`;
  let meta = emptyMeta();
  try { meta = { ...meta, ...JSON.parse(read(metaKey) ?? '{}') }; } catch { /* начнём заново */ }
  repo = createLocalRepository(cacheKey);
  const remote = createRemoteSaves(appwrite!, savesTable, user.id);
  return { ctx: { local: repo, remote, meta, newId }, cacheKey, metaKey, queue: Promise.resolve(), timer: 0 };
}

function closeCloud(clearCache: boolean) {
  const c = cloud;
  if (!c) return;
  window.clearTimeout(c.timer);
  cloud = null;
  repo = guest;
  if (clearCache) { write(c.cacheKey, null); write(c.metaKey, null); }
  write(USER, null);
  set({ user: null, sync: 'idle', syncError: '' });
}

/** 401 бывает и при неверных правах таблицы, поэтому проверяем, жива ли сама сессия. */
async function sessionLost(e: unknown) {
  if (!(e instanceof AppwriteError) || e.status !== 401) return false;
  try { await auth!.current(); return false; } catch (again) { return again instanceof AppwriteError && again.status === 401; }
}

async function failed(c: Cloud, e: unknown) {
  if (cloud !== c) return;
  const lost = await sessionLost(e);
  if (cloud !== c) return;
  if (lost) {
    // Копию на устройстве не удаляем: после входа несохранённое уйдёт в облако
    appwrite?.clearSession();
    closeCloud(false);
    void refresh(null);
    officeUi.toast('Сессия истекла, войдите снова');
    return;
  }
  const offline = e instanceof AppwriteError && e.status === 0;
  if (!offline && state.sync !== 'error') officeUi.toast('Не удалось сохранить в облако');
  set({ sync: offline ? 'offline' : 'error', syncError: authMessage(e) });
  schedule(c, 30_000);
}

/** Ставит обмен в очередь. full: забрать всё из облака, иначе только отправить изменения. */
function sync(full: boolean): Promise<void> {
  const c = cloud;
  if (!c) return Promise.resolve();
  window.clearTimeout(c.timer);
  c.timer = 0;
  const run = async () => {
    if (cloud !== c) return;
    set({ sync: 'syncing' });
    try {
      let conflicts = 0;
      if (full) conflicts = await syncAll(c.ctx);
      else {
        for (const id of await pendingIds(c.ctx.local, c.ctx.meta)) {
          if (await reconcile(c.ctx, id, await c.ctx.remote.get(id))) conflicts++;
        }
      }
      persistMeta(c);
      if (cloud !== c) return;
      const activeId = state.activeId && (await repo.load(state.activeId)) ? state.activeId : null;
      if (state.ready) await refresh(activeId);
      set({ sync: 'saved', syncError: '' });
      if (conflicts) officeUi.toast('Компанию меняли на другом устройстве. Ваша версия сохранена как копия.');
      // Пока шёл обмен, игрок мог сделать ещё ход
      if ((await pendingIds(c.ctx.local, c.ctx.meta)).length) schedule(c, 2000);
    } catch (e) {
      persistMeta(c);
      await failed(c, e);
    }
  };
  const next = c.queue.then(run);
  c.queue = next;
  return next;
}

/** Не чаще раза в две секунды, чтобы не слать запрос на каждое действие. */
function schedule(c: Cloud, delay = 2000) {
  if (cloud !== c || c.timer) return;
  c.timer = window.setTimeout(() => { c.timer = 0; void sync(false); }, delay);
}

const changed = () => { if (cloud) schedule(cloud); };

/** Вход в аккаунт: открываем копию этого пользователя и обмениваемся с облаком. */
async function enter(user: User) {
  write(USER, JSON.stringify(user));
  cloud = openCloud(user);
  set({ user, ready: false, saves: [] });
  const wanted = read(ACTIVE);
  // Игру показываем только после обмена, чтобы не играть поверх устаревшей копии
  await sync(true);
  await refresh(wanted && (await repo.load(wanted)) ? wanted : null);
}

async function boot() {
  let cached: User | null = null;
  try { cached = JSON.parse(read(USER) ?? 'null') as User | null; } catch { /* войдёт заново */ }
  if (!auth || !cached?.id) return refresh(read(ACTIVE));
  try {
    await enter(await auth.current());
  } catch (e) {
    if (e instanceof AppwriteError && e.status === 401) {
      appwrite?.clearSession();
      write(USER, null);
      await refresh(null);
    } else {
      await enter(cached); // нет связи: играем с копией на устройстве
    }
  }
}

void boot();

document.addEventListener('visibilitychange', () => { void sync(document.visibilityState === 'visible'); });
window.addEventListener('online', () => { void sync(true); });

export const account = {
  enabled: Boolean(auth),
  async login(email: string, password: string) {
    await enter(await auth!.login(email, password));
  },
  async register(name: string, email: string, password: string) {
    await enter(await auth!.register(name, email, password));
  },
  syncNow: () => sync(true),
  /** false = есть несохранённые в облако изменения, нужен force. */
  async logout(force = false): Promise<boolean> {
    const c = cloud;
    if (!c) return true;
    await sync(false);
    if (cloud !== c) return true;
    const clean = (await pendingIds(c.ctx.local, c.ctx.meta)).length === 0;
    if (!clean && !force) return false;
    try { await auth!.logout(); } catch { /* без связи: забываем сессию на устройстве */ }
    closeCloud(clean);
    await refresh(null);
    return true;
  },
  /** Переносит компании, созданные без аккаунта, в аккаунт. */
  async importGuest() {
    if (!cloud) return;
    for (const g of await guest.list()) {
      await repo.save(g);
      await guest.remove(g.id);
    }
    await refresh(state.activeId);
    await sync(true);
  },
};

export const games = {
  isPersistent: () => repo.isPersistent(),
  select: (id: string) => refresh(id),
  add: async (g: GameSave) => {
    if (auth && !cloud) throw new Error('Войдите в аккаунт, чтобы создать компанию');
    await repo.save(g); await refresh(g.id);
    changed();
  },
  /** Применяет операцию движка к активной игре. Ошибки движка пробрасываются вызывающему. */
  update: (fn: (g: GameSave) => GameSave) => {
    const g = state.saves.find((s) => s.id === state.activeId);
    if (!g) throw new Error('Сначала создайте компанию');
    const result = fn(g);
    if (result === g) return; // ничего не изменилось: не помечаем компанию как изменённую
    const next = { ...result, updatedAt: new Date().toISOString() };
    set({ saves: state.saves.map((s) => (s.id === next.id ? next : s)) });
    void repo.save(next).then(changed);
  },
  remove: async (id: string) => {
    await repo.remove(id);
    if (cloud?.ctx.meta.base[id]) { cloud.ctx.meta.deleted.push(id); persistMeta(cloud); }
    await refresh(state.activeId === id ? null : state.activeId);
    changed();
  },
};

export function useGames() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
  );
}
