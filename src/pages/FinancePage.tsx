import { useState } from 'react';
import { games, useGames } from '../app/game';
import { officeUi } from '../app/officeUi';
import { formatMoney, getCountry, listCountries } from '../modules/countries';
import { balanceOf, type LedgerReason } from '../modules/economy';
import { MONTH, nextDay, rentFor, taxEstimate, totals } from '../modules/economy/cycle';
import { acceptOrder, cancelOrder, offersFor, OFFER_PERIOD } from '../modules/economy/orders';
import type { GameSave } from '../modules/saves';
import { effects } from '../modules/staff/team';
import { Icon } from '../ui/Icon';

const REASONS: Record<LedgerReason, string> = {
  starting_capital: 'Капитал', sale: 'Продажи', contract: 'Заказы', salary: 'Зарплаты', rent: 'Аренда', tax: 'Налоги',
  supplies: 'Закупки', production: 'Производство', marketing: 'Маркетинг', furniture: 'Мебель и техника', office: 'Помещение', investment: 'Кредиты и инвестиции', event: 'События',
  branch: 'Филиал', research: 'Исследования', loan: 'Проценты по кредитам',
};

export function FinancePage() {
  const { saves, activeId, ready } = useGames();
  const [all, setAll] = useState(false);
  if (!ready) return null;
  const g = saves.find((s) => s.id === activeId);
  if (!g || !listCountries().some((c) => c.id === g.company.countryId)) {
    return (
      <div className="page"><div className="notice">
        <h2>Компании пока нет</h2>
        <p>Создайте компанию, чтобы вести финансы и брать заказы.</p>
        <a className="btn primary" href="#/new">Новая игра</a>
      </div></div>
    );
  }
  const country = getCountry(g.company.countryId);
  const money = (n: number) => formatMoney(n, country);
  const balance = balanceOf(g.ledger);
  const from = Math.floor((g.day - 1) / MONTH) * MONTH + 1;
  const month = totals(g.ledger, from), life = totals(g.ledger);
  const offers = offersFor(g);
  const history = [...g.ledger].reverse();

  const run = (fn: (s: GameSave) => GameSave) => {
    try { games.update(fn); } catch (e) { officeUi.toast((e as Error).message); }
  };
  /** Несколько дней подряд; останавливается, когда заказ сдан. */
  const skip = (days: number) => run((s) => {
    let next = s;
    for (let i = 0; i < days; i++) {
      next = nextDay(next);
      if (s.order && !next.order) break;
    }
    const got = next.ledger.slice(s.ledger.length).reduce((sum, e) => sum + e.amount, 0);
    if (got) officeUi.toast(`День ${next.day}: ${got > 0 ? '+' : ''}${money(got)}`);
    return next;
  });

  return (
    <div className="page">
      <header className="page-head">
        <span className="page-icon"><Icon name="finance" /></span>
        <h1>Финансы</h1>
      </header>

      <div className="summary">
        <div><span>Баланс</span><b className="money">{money(balance)}</b></div>
        <div><span>День</span><b>{g.day}</b></div>
        <div><span>Репутация</span><b>{g.reputation} из 100</b></div>
      </div>
      {balance < 0 && <p className="warn" role="alert">Компания в долгу. Покупки закрыты, пока заказы не вернут баланс в плюс.</p>}
      <div className="row">
        <button className="btn primary" onClick={() => skip(1)}>Следующий день</button>
        <button className="btn" onClick={() => skip(7)}>Промотать неделю</button>
      </div>

      <h3>Заказы</h3>
      {g.order ? (
        <div className="card">
          <b>{g.order.title}</b>
          <small>{g.order.client}. Оплата {money(g.order.reward)}, осталось дней: {Math.ceil(g.order.daysLeft / effects(g).speed)}</small>
          <progress max={g.order.days} value={g.order.days - g.order.daysLeft} aria-label="Готовность заказа" />
          <button className="btn" onClick={() => run(cancelOrder)}>Отказаться (репутация −5)</button>
        </div>
      ) : offers.length === 0 ? <p className="muted">Предложения закончились. Новые появятся в течение {OFFER_PERIOD} дней.</p> : null}
      {offers.map((o) => (
        <div className="card" key={o.id}>
          <b>{o.title}</b>
          <small>{o.client}. Срок в днях: {o.days}</small>
          <span className="money">{money(o.reward)}</span>
          <button className="btn" disabled={!!g.order} onClick={() => run((s) => acceptOrder(s, o.id))}>Взять заказ</button>
        </div>
      ))}

      <h3>Доходы и расходы</h3>
      <table className="fin">
        <thead><tr><th /><th>Этот месяц</th><th>Всего</th></tr></thead>
        <tbody>
          {([['Доходы', 'income'], ['Расходы', 'expenses'], ['Налоги', 'tax'], ['Прибыль', 'profit']] as const).map(([label, k]) => (
            <tr key={k}><th>{label}</th><td>{money(month[k])}</td><td>{money(life[k])}</td></tr>
          ))}
        </tbody>
      </table>

      <h3>Платежи в конце месяца</h3>
      <div className="summary">
        <div><span>Дней до оплаты</span><b>{from + MONTH - g.day}</b></div>
        <div><span>Зарплаты за полный месяц, без налога</span><b>{money((g.team ?? []).reduce((s, e) => s + e.salary, 0))}</b></div>
        <div><span>Аренда</span><b>{money(rentFor(g))}</b></div>
        <div><span>Налог на прибыль, {Math.round(country.taxes.profit * 100)}%</span><b>{money(taxEstimate(g))}</b></div>
      </div>

      <h3>История операций</h3>
      <div className="summary">
        {(all ? history : history.slice(0, 10)).map((e) => (
          <div key={e.id}>
            <span>{e.note}<br /><small>День {e.day}, {REASONS[e.reason].toLowerCase()}</small></span>
            <b className={e.amount > 0 ? 'plus' : ''}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</b>
          </div>
        ))}
      </div>
      {!all && history.length > 10 && <button className="btn" onClick={() => setAll(true)}>Показать все операции ({history.length})</button>}
    </div>
  );
}
