import { useEffect, useRef } from 'react';
import type { GameSave } from '../modules/saves';
import { applyBoard, contextFor, tasksDue } from '../modules/tasks';
import { narrator } from './ai';
import { games } from './game';

let busy = false;

/** Раз в 24 часа реального времени просит у ИИ новые задания (если ИИ недоступен, берёт запасной генератор). */
async function refresh(game: GameSave) {
  if (busy || !tasksDue(game, Date.now())) return;
  busy = true;
  try {
    const drafts = await narrator.generateTasks(contextFor(game, Date.now()));
    const source = narrator.lastSource;
    // Игра могла измениться, пока ждали ответ: применяем к актуальной и повторно проверяем срок
    games.update((s) => (s.id === game.id && tasksDue(s, Date.now()) ? applyBoard(s, drafts, source, new Date().toISOString()) : s));
  } catch { /* нет активной игры или хранилище недоступно: попробуем при следующей проверке */ } finally {
    busy = false;
  }
}

/** Запускается при открытии игры и затем раз в 5 минут, пока вкладка открыта. */
export function useTaskAutoRefresh(game: GameSave | null) {
  const latest = useRef(game);
  latest.current = game;
  const id = game?.id;
  useEffect(() => {
    if (!id) return;
    const check = () => { if (latest.current) void refresh(latest.current); };
    check();
    const timer = window.setInterval(check, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [id]);
}
