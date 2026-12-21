import { games } from '../app/game';
import { officeUi } from '../app/officeUi';
import { formatMoney, getCountry } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { CATALOG } from '../modules/office/catalog';
import { buyItem, priceFor } from '../modules/office/engine';
import type { GameSave } from '../modules/saves';
import { Icon } from '../ui/Icon';

export function ShopPage({ game }: { game: GameSave | null }) {
  if (!game) return (
    <div className="page"><div className="notice">
      <h2>Сначала нужна компания</h2>
      <p>Мебель покупается на деньги компании.</p>
      <a className="btn primary" href="#/new">Новая игра</a>
    </div></div>
  );
  const country = getCountry(game.company.countryId), balance = balanceOf(game.ledger);
  const buy = (catalogId: string) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try {
      games.update((g) => buyItem(g, catalogId, id));
      officeUi.select(id);
      window.location.hash = '/game/office';
    } catch (e) { officeUi.toast(e instanceof Error ? e.message : String(e)); }
  };
  const groups = [...new Set(CATALOG.filter((c) => !c.hidden).map((c) => c.group))];
  return (
    <div className="page">
      <header className="page-head">
        <span className="page-icon"><Icon name="shop" /></span>
        <h1>Магазин мебели</h1>
      </header>
      <p className="company-desc">На счёте <b className="money">{formatMoney(balance, country)}</b>. Продать обратно можно за половину цены.</p>
      {groups.map((g) => <section key={g}>
        <h3>{g}</h3>
        <ul className="shop">{CATALOG.filter((c) => c.group === g).map((c) => {
          const price = priceFor(game, c.price), locked = game.office.level < c.minLevel;
          return <li key={c.id}>
            <div><b>{c.name}</b><small>{locked ? `С ${c.minLevel} уровня офиса` : c.layer === 'top' ? 'Ставится на стол' : `${c.w / 2} × ${c.d / 2} м`}</small></div>
            <span>{formatMoney(price, country)}</span>
            <button disabled={locked || price > balance} onClick={() => buy(c.id)}>{locked ? 'Закрыто' : price > balance ? 'Дорого' : 'Купить'}</button>
          </li>;
        })}</ul>
      </section>)}
    </div>
  );
}
