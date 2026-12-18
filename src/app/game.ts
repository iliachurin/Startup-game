import { useSyncExternalStore } from 'react';
import type { GameSave } from '../modules/saves';
import { createLocalRepository } from '../modules/saves/local';

const repo = createLocalRepository();
const ACTIVE = 'startup-life:active';
let state: { saves: GameSave[]; activeId: string | null; ready: boolean } = { saves: [], activeId: null, ready: false };
const listeners = new Set<() => void>();

async function refresh(activeId: string | null) {
  state = { saves: await repo.list(), activeId, ready: true };
  try {
    if (activeId) localStorage.setItem(ACTIVE, activeId); else localStorage.removeItem(ACTIVE);
  } catch { /* хранилище недоступно */ }
  listeners.forEach((l) => l());
}

let initial: string | null = null;
try { initial = localStorage.getItem(ACTIVE); } catch { /* хранилище недоступно */ }
void refresh(initial);

export const games = {
  isPersistent: () => repo.isPersistent(),
  select: (id: string) => refresh(id),
  add: async (g: GameSave) => { await repo.save(g); await refresh(g.id); },
  /** Применяет операцию движка к активной игре. Ошибки движка пробрасываются вызывающему. */
  update: (fn: (g: GameSave) => GameSave) => {
    const g = state.saves.find((s) => s.id === state.activeId);
    if (!g) throw new Error('Сначала создайте компанию');
    const next = { ...fn(g), updatedAt: new Date().toISOString() };
    state = { ...state, saves: state.saves.map((s) => (s.id === next.id ? next : s)) };
    listeners.forEach((l) => l());
    void repo.save(next);
  },
  remove: async (id: string) => { await repo.remove(id); await refresh(state.activeId === id ? null : state.activeId); },
};

export function useGames() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
  );
}
