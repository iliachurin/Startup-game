import { useState, type ReactNode } from 'react';
import { games, useGames } from '../app/game';
import { officeUi } from '../app/officeUi';
import { formatMoney, getCountry } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { nextDay } from '../modules/economy/cycle';
import { buy, buyEquipment, capacity, demand, EMPTY, equipmentPrice, productFor, salePrice, suppliers } from '../modules/production/factory';
import type { GameSave } from '../modules/saves';
import { candidates, changePosition, deskNumber, fire, freeSeats, POSITIONS, salaryFor, staffDesks } from '../modules/staff/team';
import type { Employee, Position } from '../modules/staff';
import { Icon } from '../ui/Icon';

type Run = (fn: (g: GameSave) => GameSave) => void;
export const run: Run = (fn) => { try { games.update(fn); } catch (e) { officeUi.toast((e as Error).message); } };

export function Shell({ title, icon, children }: { title: string; icon: string; children: (g: GameSave, money: (n: number) => string) => ReactNode }) {
  const { saves, activeId, ready } = useGames();
  if (!ready) return null;
  const g = saves.find((s) => s.id === activeId);
  if (!g) return <div className="page"><div className="notice"><h2>Компании пока нет</h2><a className="btn primary" href="#/new">Новая игра</a></div></div>;
  const money = (n: number) => formatMoney(Math.round(n), getCountry(g.company.countryId));
  return (
    <div className="page">
      <header className="page-head"><span className="page-icon"><Icon name={icon} /></span><h1>{title}</h1></header>
      <div className="summary">
        <div><span>Баланс</span><b className="money">{money(balanceOf(g.ledger))}</b></div>
        <div><span>День</span><b>{g.day}</b></div>
      </div>
      <div className="row"><button className="btn primary" onClick={() => run(nextDay)}>Следующий день</button></div>
      {children(g, money)}
    </div>
  );
}

const POSITION_IDS = Object.keys(POSITIONS) as Position[];
function PositionSelect({ value, onChange, label }: { value: Position; onChange: (p: Position) => void; label: string }) {
  return (
    <label className="pick">{label}
      <select value={value} onChange={(e) => onChange(e.target.value as Position)}>
        {POSITION_IDS.map((p) => <option key={p} value={p}>{POSITIONS[p].title}</option>)}
      </select>
    </label>
  );
}

function CandidateCard({ g, e, money }: { g: GameSave; e: Employee; money: (n: number) => string }) {
  const [position, setPosition] = useState<Position>(e.position);
  function choose() {
    if (freeSeats(g) <= 0) { officeUi.toast('Нет свободного стола. Купите стол в магазине мебели.'); return; }
    officeUi.setSeating({ kind: 'hire', candidateId: e.id, position });
    window.location.hash = '/game/office';
  }
  return (
    <div className="card">
      <b>{e.name}</b>
      <small>Эффективность {e.efficiency}%</small>
      <PositionSelect label="Должность" value={position} onChange={setPosition} />
      <small>Отдел «{POSITIONS[position].department}», {POSITIONS[position].effect}</small>
      <span className="money">{money(salaryFor(g, position, e.efficiency))} в месяц</span>
      <button className="btn" onClick={choose}>Нанять и выбрать стол</button>
    </div>
  );
}

export const StaffPage = () => (
  <Shell title="Персонал" icon="staff">{(g, money) => {
    const desks = staffDesks(g);
    return (<>
      <h3>Команда ({g.team?.length ?? 0})</h3>
      {!g.team?.length && <p className="muted">Пока вы работаете одни.</p>}
      {g.team?.map((e) => {
        const n = e.deskId && desks.some((d) => d.id === e.deskId) ? deskNumber(g, e.deskId) : 0;
        return (
          <div className="card" key={e.id}>
            <b>{e.name}</b>
            <small>Эффективность {e.efficiency}%. {n ? `Сидит за столом ${n}` : 'Без стола, в офисе его не видно'}</small>
            <PositionSelect label="Должность" value={e.position} onChange={(p) => run((s) => changePosition(s, e.id, p))} />
            <small>Отдел «{POSITIONS[e.position].department}», {POSITIONS[e.position].effect}</small>
            <span className="money">{money(e.salary)} в месяц</span>
            <div className="row">
              <button className="btn" onClick={() => { officeUi.setSeating({ kind: 'move', employeeId: e.id }); window.location.hash = '/game/office'; }}>{n ? 'Пересадить' : 'Посадить за стол'}</button>
              <button className="btn" onClick={() => run((s) => fire(s, e.id))}>Уволить (пособие {money(e.salary / 2)})</button>
            </div>
          </div>
        );
      })}
      <h3>Кандидаты</h3>
      <p className="muted">Свободных столов: {freeSeats(g)}. <a href="#/game/shop">Купить стол</a>. Стол выбирается в офисе, сотрудник появится за ним.</p>
      {candidates(g).map((e) => <CandidateCard key={e.id} g={g} e={e} money={money} />)}
    </>);
  }}</Shell>
);

export const SupplyPage = () => (
  <Shell title="Поставки" icon="supply">{(g, money) => {
    const f = g.factory ?? EMPTY;
    return (<>
      <h3>Склад</h3>
      <div className="summary">
        <div><span>{productFor(g)[1]}</span><b>{f.stock} шт.</b></div>
        <div><span>Качество</span><b>{Math.round(f.quality)} из 100</b></div>
        <div><span>Готовая продукция</span><b>{f.goods} шт.</b></div>
        {f.shipments.map((s, i) => <div key={i}><span>В пути: {s.qty} шт.</span><b>ожидается в день {s.day}</b></div>)}
      </div>
      <h3>Поставщики</h3>
      {suppliers(g).map((s) => (
        <div className="card" key={s.id}>
          <b>{s.name}</b>
          <small>Доставка, дней: {s.deliveryDays}. Надёжность {s.reliability}%, качество {s.quality}. До {s.maxOrder} шт. за раз</small>
          <div className="row">{[50, 150].map((n) => (
            <button className="btn" key={n} onClick={() => run((x) => buy(x, s.id, n))}>{n} шт. за {money(s.price * n)}</button>
          ))}</div>
        </div>
      ))}
    </>);
  }}</Shell>
);

export const ProductionPage = () => (
  <Shell title="Производство" icon="production">{(g, money) => {
    const f = g.factory ?? EMPTY;
    const wages = (g.team ?? []).reduce((s, e) => s + e.salary, 0) / 30;
    const set = (patch: Partial<typeof f>) => run((s) => ({ ...s, factory: { ...(s.factory ?? EMPTY), ...patch } }));
    return (<>
      <h3>{productFor(g)[0]}</h3>
      <div className="summary">
        <div><span>Линий оборудования</span><b>{f.equipment}</b></div>
        <div><span>Выпуск в день, до</span><b>{capacity(g)} шт.</b></div>
        <div><span>Спрос в день</span><b>{demand(g)} шт.</b></div>
        <div><span>Цена</span><b>{money(salePrice(g))}</b></div>
        <div><span>Себестоимость</span><b>{f.unitCost && capacity(g) ? money(f.unitCost + wages / capacity(g)) : 'нет данных'}</b></div>
        <div><span>Качество</span><b>{Math.round(f.quality)} из 100</b></div>
      </div>
      <div className="row">{([['Дешевле', 0.8], ['Обычная цена', 1], ['Дороже', 1.3]] as const).map(([label, m]) => (
        <button className={f.markup === m ? 'btn primary' : 'btn'} aria-pressed={f.markup === m} key={m} onClick={() => set({ markup: m })}>{label}</button>
      ))}</div>
      <div className="row">
        <button className="btn" onClick={() => run(buyEquipment)}>Купить линию за {money(equipmentPrice(g))}</button>
        <button className="btn" onClick={() => set({ running: !f.running })}>{f.running ? 'Остановить выпуск' : 'Запустить выпуск'}</button>
      </div>
      {!f.stock && <p className="muted">На складе пусто. <a href="#/game/supply">Заказать поставку</a></p>}
    </>);
  }}</Shell>
);
