import type { RemoteEntry, RemoteSaves } from './cloud';
import type { GameSave, SaveRepository } from './index';

/** Что это устройство знает об облаке. */
export interface SyncMeta {
  /** id -> updatedAt версии, которая последний раз совпадала с облаком */
  base: Record<string, string>;
  /** Удалены здесь, но ещё не в облаке */
  deleted: string[];
}

export const emptyMeta = (): SyncMeta => ({ base: {}, deleted: [] });

export interface SyncContext {
  local: SaveRepository;
  remote: RemoteSaves;
  meta: SyncMeta;
  newId(): string;
}

/** Копия локальной версии, когда одну компанию успели изменить на двух устройствах. */
function conflictCopy(g: GameSave, id: string): GameSave {
  return { ...g, id, company: { ...g.company, id, name: `${g.company.name} (копия)`.slice(0, 60) } };
}

/**
 * Согласует одну компанию. Возвращает id копии, если был конфликт.
 * Правило: изменилась одна сторона — берём её; обе — побеждает облако, локальная остаётся копией.
 */
export async function reconcile(ctx: SyncContext, id: string, cloud: RemoteEntry | null): Promise<string | null> {
  const { local, remote, meta } = ctx;
  if (cloud && !cloud.game) return null;
  const there = cloud?.game ?? null;
  const here = await local.load(id);
  const base = meta.base[id];

  if (meta.deleted.includes(id)) {
    // Если после нашего последнего обмена компанию меняли на другом устройстве, удаление отменяется
    if (there && there.updatedAt === base) await remote.remove(id);
    else if (there) { await local.save(there); meta.base[id] = there.updatedAt; }
    if (!there || there.updatedAt === base) delete meta.base[id];
    meta.deleted = meta.deleted.filter((d) => d !== id);
    return null;
  }
  if (!here) {
    if (there) { await local.save(there); meta.base[id] = there.updatedAt; }
    return null;
  }
  if (!there) {
    if (base === here.updatedAt) { // удалена на другом устройстве
      await local.remove(id);
      delete meta.base[id];
    } else {
      await remote.create(here);
      meta.base[id] = here.updatedAt;
    }
    return null;
  }
  if (there.updatedAt === here.updatedAt) { meta.base[id] = there.updatedAt; return null; }
  if (there.updatedAt === base) {
    await remote.update(here);
    meta.base[id] = here.updatedAt;
    return null;
  }
  const changedHere = here.updatedAt !== base;
  let copyId: string | null = null;
  if (changedHere) {
    copyId = ctx.newId();
    await local.save(conflictCopy(here, copyId));
  }
  await local.save(there);
  meta.base[id] = there.updatedAt;
  if (copyId) await reconcile(ctx, copyId, null);
  return copyId;
}

/** Полный обмен: всё из облака и всё локальное. Возвращает число конфликтов. */
export async function syncAll(ctx: SyncContext): Promise<number> {
  const cloud = await ctx.remote.list();
  const byId = new Map(cloud.map((e) => [e.id, e]));
  const ids = new Set([...byId.keys(), ...(await ctx.local.list()).map((g) => g.id), ...ctx.meta.deleted]);
  let conflicts = 0;
  for (const id of ids) if (await reconcile(ctx, id, byId.get(id) ?? null)) conflicts++;
  return conflicts;
}

/** Есть ли изменения, ещё не попавшие в облако. */
export async function pendingIds(local: SaveRepository, meta: SyncMeta): Promise<string[]> {
  const changed = (await local.list()).filter((g) => meta.base[g.id] !== g.updatedAt).map((g) => g.id);
  return [...changed, ...meta.deleted];
}
