import { normalizeOffice } from '../office';
import type { GameSave, SaveRepository } from './index';

export const GUEST_KEY = 'startup-life:saves:v1';

/** Проверяет прочитанное из браузера или облака: чужой или битый объект не должен сломать игру. */
export function parseSave(raw: unknown): GameSave | null {
  const g = raw as GameSave | null;
  if (!g || g.schemaVersion !== 1 || typeof g.id !== 'string' || typeof g.updatedAt !== 'string' || !g.company?.model || !Array.isArray(g.ledger)) return null;
  return { ...g, office: normalizeOffice(g.office) };
}

export type LocalRepository = SaveRepository & { isPersistent(): boolean };

/** Сохранения в браузере: для игры без аккаунта и как копия облачных. Если хранилище недоступно, держим в памяти. */
export function createLocalRepository(key: string = GUEST_KEY): LocalRepository {
  let memory: GameSave[] = [];
  let persistent = true;
  try {
    const raw = window.localStorage.getItem(key);
    const data: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(data)) {
      memory = data.map(parseSave).filter((g): g is GameSave => g !== null);
    }
  } catch {
    persistent = false;
  }
  const flush = () => {
    try {
      window.localStorage.setItem(key, JSON.stringify(memory));
      persistent = true;
    } catch {
      persistent = false;
    }
  };
  return {
    isPersistent: () => persistent,
    list: async () => [...memory].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    load: async (id) => memory.find((g) => g.id === id) ?? null,
    save: async (game) => { memory = [...memory.filter((g) => g.id !== game.id), game]; flush(); },
    remove: async (id) => { memory = memory.filter((g) => g.id !== id); flush(); },
  };
}
