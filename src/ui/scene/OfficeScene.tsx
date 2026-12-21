import { useEffect, useRef, useState } from 'react';
import { games } from '../../app/game';
import { officeUi } from '../../app/officeUi';
import { planMove } from '../../modules/office/engine';
import type { OfficeState, PlacedItem } from '../../modules/office';
import type { Hired } from '../../modules/staff/team';
import { CELL, Renderer } from './renderer';

type Gesture =
  | { kind: 'orbit'; x: number; y: number; moved: number; tap: string | null }
  | { kind: 'drag'; id: string; base: number; gx: number; gz: number; ox: number; oy: number; x: number; y: number; items: readonly PlacedItem[]; valid: boolean }
  | { kind: 'pinch'; dist: number; angle: number; cx: number; cy: number }
  | null;

/** readOnly: зал можно вращать и приближать, но нельзя выбирать и двигать предметы (филиал). */
export function OfficeScene({ office, interactive, readOnly = false, employees, freeDeskIds }: { office: OfficeState; interactive: boolean; readOnly?: boolean; employees: readonly Hired[]; freeDeskIds: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ office, interactive, readOnly, employees, freeDeskIds });
  live.current = { office, interactive, readOnly, employees, freeDeskIds };
  const redraw = useRef<(rebuild: boolean) => void>(() => {});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = ref.current!;
    let r: Renderer;
    try { r = new Renderer(canvas); } catch (e) { console.error(e); setFailed(true); return; }
    let gesture: Gesture = null, frame = 0, dirty = true;
    const pointers = new Map<number, { x: number; y: number }>();

    const render = () => {
      frame = 0;
      const o = live.current.office, ui = officeUi.get(), sel = ui.selectedId;
      if (dirty) {
        const drag = gesture?.kind === 'drag' ? gesture : null;
        const items = drag ? drag.items : o.items;
        // Подсвечиваем выбранный предмет, а при выборе стола для сотрудника ещё и все свободные столы
        const ids = new Set<string>();
        if (sel) ids.add(sel);
        if (ui.seating) for (const id of live.current.freeDeskIds.split(',')) if (id) ids.add(id);
        r.build(o, items, live.current.interactive && ids.size ? { ids, valid: drag ? drag.valid : true } : null, live.current.employees);
        dirty = false;
      }
      r.draw(o, officeUi.get().camera);
    };
    const schedule = (rebuild: boolean) => { dirty ||= rebuild; if (!frame) frame = requestAnimationFrame(render); };
    redraw.current = schedule;
    const keyOf = () => `${officeUi.get().selectedId}|${officeUi.get().seating ? 1 : 0}`;
    let lastKey = keyOf();
    const unsub = officeUi.subscribe(() => { const k = keyOf(); schedule(k !== lastKey); lastKey = k; });

    const local = (e: { clientX: number; clientY: number }) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const pinchState = () => {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      return { kind: 'pinch' as const, dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    };

    const down = (e: PointerEvent) => {
      if (!live.current.interactive) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) { gesture = pinchState(); schedule(true); return; }
      if (pointers.size > 2) return;
      const o = live.current.office, ui = officeUi.get();
      const hit = r.pick(o, ui.camera, p.x, p.y);
      // Двигать можно только уже выбранный предмет, иначе поворот камеры сдвигал бы мебель
      if (hit && hit.id === ui.selectedId && e.button === 0 && !ui.seating && !live.current.readOnly) {
        const base = r.baseOf(o, hit), w = r.planePoint(o, ui.camera, p.x, p.y, base);
        gesture = { kind: 'drag', id: hit.id, base, gx: w.x, gz: w.z, ox: hit.x, oy: hit.y, x: hit.x, y: hit.y, items: o.items, valid: true };
      } else gesture = { kind: 'orbit', x: p.x, y: p.y, moved: 0, tap: hit?.id ?? null };
    };

    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) || !gesture) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      const o = live.current.office, cam = officeUi.get().camera;
      if (gesture.kind === 'pinch' && pointers.size >= 2) {
        const n = pinchState();
        let da = n.angle - gesture.angle;
        if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        officeUi.setCamera(r.pan(o, { ...cam, yaw: cam.yaw + da, zoom: cam.zoom * (n.dist / gesture.dist) }, n.cx - gesture.cx, n.cy - gesture.cy));
        gesture = n;
      } else if (gesture.kind === 'orbit') {
        const dx = p.x - gesture.x, dy = p.y - gesture.y;
        gesture.moved += Math.abs(dx) + Math.abs(dy);
        gesture.x = p.x; gesture.y = p.y;
        if (gesture.moved < 6) return;
        if (e.pointerType === 'mouse' && (e.buttons & 6)) officeUi.setCamera(r.pan(o, cam, dx, dy));
        else officeUi.setCamera({ ...cam, yaw: cam.yaw - dx * 0.008, pitch: cam.pitch + dy * 0.006 });
      } else if (gesture.kind === 'drag') {
        const w = r.planePoint(o, cam, p.x, p.y, gesture.base);
        const x = gesture.ox + Math.round((w.x - gesture.gx) / CELL), y = gesture.oy + Math.round((w.z - gesture.gz) / CELL);
        if (x === gesture.x && y === gesture.y) return;
        gesture.x = x; gesture.y = y;
        const ok = planMove(o, gesture.id, x, y), self = o.items.find((q) => q.id === (gesture as { id: string }).id)!;
        gesture.valid = !!ok;
        gesture.items = ok ?? o.items.map((q) => (q.id === self.id ? { ...q, x, y } : q));
        schedule(true);
      }
    };

    const end = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      const g = gesture;
      if (g?.kind === 'pinch') { gesture = null; return; }
      if (pointers.size) return;
      gesture = null;
      if (e.type === 'pointercancel') { schedule(true); return; }
      if (g?.kind === 'orbit' && g.moved < 6 && !live.current.readOnly) officeUi.select(g.tap);
      if (g?.kind === 'drag') {
        if (g.valid && (g.x !== g.ox || g.y !== g.oy)) {
          games.update((s) => { const items = planMove(s.office, g.id, g.x, g.y); return items ? { ...s, office: { ...s.office, items } } : s; });
        } else if (!g.valid) officeUi.toast('Сюда поставить нельзя');
        schedule(true);
      }
    };

    const wheel = (e: WheelEvent) => {
      if (!live.current.interactive) return;
      e.preventDefault();
      const cam = officeUi.get().camera;
      officeUi.setCamera({ ...cam, zoom: cam.zoom * Math.exp(-e.deltaY * 0.0012) });
    };
    const menu = (e: Event) => e.preventDefault();
    const lost = (e: Event) => e.preventDefault();
    const restored = () => { r.init(); schedule(true); };
    const ro = new ResizeObserver(() => schedule(false));
    ro.observe(canvas);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', menu);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    // Для автотестов: экранная позиция предмета
    (window as { __officeProject?: unknown }).__officeProject = (x: number, y: number, z: number) => r.project(live.current.office, officeUi.get().camera, x, y, z);
    schedule(true);
    return () => {
      unsub(); ro.disconnect(); cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', end);
      canvas.removeEventListener('pointercancel', end);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', menu);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, []);

  useEffect(() => { redraw.current(true); }, [office, interactive, employees, freeDeskIds]);

  return (
    <div className="scene">
      <canvas ref={ref} style={{ pointerEvents: interactive ? 'auto' : 'none' }} aria-label={readOnly ? '3D-филиал' : '3D-офис'} />
      {failed && <p className="scene-failed">Этот браузер не смог показать 3D-сцену (нет WebGL2). Остальная игра работает.</p>}
    </div>
  );
}
