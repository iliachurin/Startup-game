import { normalizeOffice } from '../office';
import type { GameSave, SaveRepository } from './index';

const KEY = 'startup-life:saves:v1';

/** Сохранения в браузере до подключения Appwrite (этап 7). Если хранилище недоступно, держим в памяти. */
export function createLocalRepository(): SaveRepository & { isPersistent(): boolean } {
  let memory: GameSave[] = [];
  let persistent = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const data: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(data)) {
      memory = data.filter((g): g is GameSave => g?.schemaVersion === 1 && !!g.company?.model && Array.isArray(g.ledger))
        .map((g) => ({ ...g, office: normalizeOffice(g.office) }));
    }
  } catch {
    persistent = false;
  }
  const flush = () => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(memory));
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
