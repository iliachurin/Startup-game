import { useEffect, useState } from 'react';
import { games } from '../app/game';
import { officeUi, useOfficeUi } from '../app/officeUi';
import { formatMoney, getCountry } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { LEVELS, STYLES, type StyleKind } from '../modules/office/catalog';
import { applyStyle, catalogItem, dropItem, planRotate, priceFor, sellPrice, upgradeOffice } from '../modules/office/engine';
import type { GameSave } from '../modules/saves';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const act = (fn: (g: GameSave) => GameSave) => {
  try { games.update(fn); return true; } catch (e) { officeUi.toast(e instanceof Error ? e.message : String(e)); return false; }
};
const KINDS: { kind: StyleKind; name: string; key: 'floorId' | 'wallId' | 'lightingId' }[] = [
  { kind: 'floor', name: 'Пол', key: 'floorId' },
  { kind: 'wall', name: 'Стены', key: 'wallId' },
  { kind: 'lighting', name: 'Освещение', key: 'lightingId' },
];

export function OfficePage({ game }: { game: GameSave | null }) {
  const { selectedId, camera } = useOfficeUi();
  const [sheet, setSheet] = useState<'interior' | 'room' | null>(null);
  const [confirm, setConfirm] = useState<'sell' | 'delete' | null>(null);
  useEffect(() => setConfirm(null), [selectedId]);

  const selected = game?.office.items.find((p) => p.id === selectedId) ?? null;
  const top = camera.pitch > 1.5;
  const cam = (patch: Partial<typeof camera>) => officeUi.setCamera({ ...camera, ...patch });
  const country = game ? getCountry(game.company.countryId) : null;
  const money = (n: number) => (country ? formatMoney(n, country) : '');
  const level = game ? LEVELS[game.office.level - 1]! : null;
  const next = game ? LEVELS[game.office.level] : undefined;

  function drop(mode: 'sell' | 'delete') {
    if (confirm !== mode) { setConfirm(mode); return; }
    if (act((g) => dropItem(g, selectedId!, mode, uid()))) officeUi.select(null);
    setConfirm(null);
  }
  function rotate() {
    act((g) => {
      const items = planRotate(g.office, selectedId!);
      if (!items) throw new Error('Нет места для поворота');
      return { ...g, office: { ...g.office, items } };
    });
  }

  return (
    <div className="hud">
      <div className="hud-top glass">
        <a href="#/" aria-label="Главное меню" className="hud-home">←</a>
        {game ? <>
          <div className="hud-name"><b>{game.company.name}</b><small>Уровень {level!.level} · {level!.name}</small></div>
          <span className="money">{money(balanceOf(game.ledger))}</span>
        </> : <div className="hud-name"><b>Демо-офис</b><small>Вращайте, приближайте, смотрите</small></div>}
      </div>

      <div className="cam glass" role="group" aria-label="Камера">
        <button onClick={() => cam({ yaw: camera.yaw - Math.PI / 4 })} aria-label="Повернуть офис влево">⟲</button>
        <button onClick={() => cam({ yaw: camera.yaw + Math.PI / 4 })} aria-label="Повернуть офис вправо">⟳</button>
        <button onClick={() => cam({ zoom: camera.zoom * 1.25 })} aria-label="Приблизить">+</button>
        <button onClick={() => cam({ zoom: camera.zoom / 1.25 })} aria-label="Отдалить">−</button>
        <button onClick={() => cam({ pitch: top ? 0.72 : Math.PI / 2 })} aria-pressed={top} aria-label="Вид сверху">{top ? '3D' : '2D'}</button>
        <button onClick={officeUi.resetCamera} aria-label="Сбросить камеру">◎</button>
      </div>

      {!game && <div className="hud-bottom"><div className="bar glass"><a className="btn primary" href="#/new">Создать свою компанию</a></div></div>}

      {game && selected && <div className="hud-bottom"><div className="bar glass col">
        <div className="bar-title"><b>{catalogItem(selected.catalogId).name}</b><small>Тяните предмет, чтобы передвинуть</small></div>
        <div className="bar-row">
          <button onClick={rotate}>Повернуть</button>
          <button onClick={() => drop('sell')}>{confirm === 'sell' ? 'Точно?' : sellPrice(selected) ? `Продать · ${money(sellPrice(selected))}` : 'Продать · 0'}</button>
          <button className="danger" onClick={() => drop('delete')}>{confirm === 'delete' ? 'Точно?' : 'Удалить'}</button>
          <button className="accent" onClick={() => officeUi.select(null)}>Готово</button>
        </div>
      </div></div>}

      {game && !selected && !sheet && <div className="hud-bottom"><div className="bar glass"><div className="bar-row">
        <a href="#/game/shop">Купить мебель</a>
        <button onClick={() => setSheet('interior')}>Интерьер</button>
        <button onClick={() => setSheet('room')}>Помещение</button>
      </div></div></div>}

      {game && !selected && sheet && <div className="hud-bottom"><div className="sheet-glass glass">
        <div className="sheet-head"><b>{sheet === 'interior' ? 'Интерьер' : 'Помещение'}</b><button onClick={() => setSheet(null)} aria-label="Закрыть">✕</button></div>
        {sheet === 'interior' && KINDS.map((k) => (
          <div key={k.kind} className="style-group">
            <small>{k.name}</small>
            <div className="swatches">{STYLES.filter((s) => s.kind === k.kind).map((s) => (
              <button key={s.id} aria-pressed={game.office[k.key] === s.id} onClick={() => act((g) => applyStyle(g, k.kind, s.id, uid()))}>
                <i style={{ background: s.color }} />
                <span>{s.name}</span>
                <em>{game.office.owned.includes(s.id) ? (game.office[k.key] === s.id ? 'Выбрано' : 'Есть') : money(priceFor(game, s.price))}</em>
              </button>
            ))}</div>
          </div>
        ))}
        {sheet === 'room' && <>
          <p>Сейчас: <b>{level!.name}</b>, {level!.cols / 2} × {level!.rows / 2} м</p>
          {next ? <>
            <p>Дальше: <b>{next.name}</b>, {next.cols / 2} × {next.rows / 2} м. Мебель останется на местах.</p>
            <button className="btn primary" disabled={balanceOf(game.ledger) < priceFor(game, next.price)}
              onClick={() => { if (act((g) => upgradeOffice(g, uid()))) { setSheet(null); officeUi.resetCamera(); officeUi.toast('Добро пожаловать в новый офис'); } }}>
              Расширить за {money(priceFor(game, next.price))}
            </button>
            {balanceOf(game.ledger) < priceFor(game, next.price) && <p className="muted">Не хватает {money(priceFor(game, next.price) - balanceOf(game.ledger))}</p>}
          </> : <p className="muted">Это максимальный уровень.</p>}
        </>}
      </div></div>}
    </div>
  );
}
