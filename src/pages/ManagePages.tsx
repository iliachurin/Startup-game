import type { ReactNode } from 'react';
import { games, useGames } from '../app/game';
import { officeUi } from '../app/officeUi';
import { formatMoney, getCountry } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { nextDay } from '../modules/economy/cycle';
import { buy, buyEquipment, capacity, demand, EMPTY, equipmentPrice, productFor, salePrice, suppliers } from '../modules/production/factory';
import type { GameSave } from '../modules/saves';
import { candidates, fire, freeSeats, hire, POSITIONS } from '../modules/staff/team';
import type { Employee } from '../modules/staff';
import { Icon } from '../ui/Icon';

type Run = (fn: (g: GameSave) => GameSave) => void;
const run: Run = (fn) => { try { games.update(fn); } catch (e) { officeUi.toast((e as Error).message); } };

function Shell({ title, icon, children }: { title: string; icon: string; children: (g: GameSave, money: (n: number) => string) => ReactNode }) {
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

export const StaffPage = () => (
  <Shell title="Персонал" icon="staff">{(g, money) => {
    const card = (e: Employee, action: ReactNode) => (
      <div className="card" key={e.id}>
        <b>{e.name}, {POSITIONS[e.position].title.toLowerCase()}</b>
        <small>Отдел «{POSITIONS[e.position].department}». Эффективность {e.efficiency}%, {POSITIONS[e.position].effect}</small>
        <span className="money">{money(e.salary)} в месяц</span>
        {action}
      </div>
    );
    return (<>
      <h3>Команда ({g.team?.length ?? 0})</h3>
      {!g.team?.length && <p className="muted">Пока вы работаете одни.</p>}
      {g.team?.map((e) => card(e, <button className="btn" onClick={() => run((s) => fire(s, e.id))}>Уволить (пособие {money(e.salary / 2)})</button>))}
      <h3>Кандидаты</h3>
      <p className="muted">Свободных столов: {Math.max(0, freeSeats(g))}. <a href="#/game/shop">Купить стол</a></p>
      {candidates(g).map((e) => card(e, <button className="btn" onClick={() => run((s) => hire(s, e.id))}>Нанять</button>))}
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
