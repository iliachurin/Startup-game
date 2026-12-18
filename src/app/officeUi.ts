import { useSyncExternalStore } from 'react';
import type { Position } from '../modules/staff';
import { defaultCamera, type Camera } from '../ui/scene/renderer';

/** Режим выбора стола: найм нового сотрудника или пересадка. */
export type Seating = { kind: 'hire'; candidateId: string; position: Position } | { kind: 'move'; employeeId: string };

let state = { selectedId: null as string | null, camera: defaultCamera(), message: '', seating: null as Seating | null };
const listeners = new Set<() => void>();
let timer = 0;
const set = (patch: Partial<typeof state>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const officeUi = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  select: (id: string | null) => set({ selectedId: id }),
  setSeating: (seating: Seating | null) => set({ seating, selectedId: null }),
  setCamera: (c: Camera) => set({ camera: { ...c, pitch: clamp(c.pitch, 0.35, Math.PI / 2 - 0.001), zoom: clamp(c.zoom, 0.55, 5) } }),
  resetCamera: () => set({ camera: defaultCamera() }),
  toast: (message: string) => {
    clearTimeout(timer);
    set({ message });
    timer = window.setTimeout(() => set({ message: '' }), 2800);
  },
};

export function useOfficeUi() {
  return useSyncExternalStore(officeUi.subscribe, officeUi.get);
}
