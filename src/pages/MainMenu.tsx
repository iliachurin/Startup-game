import { useState } from 'react';
import { account, games, useGames } from '../app/game';
import { formatMoney, getCountry, listCountries } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { SYNC_TEXT } from './AccountPage';

export function MainMenu() {
  const { saves, ready, user, sync, guestCount } = useGames();
  const [confirm, setConfirm] = useState<string | null>(null);
  const known = saves.filter((g) => listCountries().some((c) => c.id === g.company.countryId));
  return (
    <div className="menu">
      <div className="menu-card">
        <p className="eyebrow">Бизнес-симулятор</p>
        <h1>Startup <b>Life</b></h1>
        <p className="lead">От одного рабочего стола до корпоративной штаб-квартиры.</p>
        <div className="actions">
          <a className="btn primary" href="#/new">Новая игра</a>
          <a className="btn" href="#/game/office">Посмотреть разделы игры</a>
          {account.enabled && <a className="btn" href="#/account">{user ? `Аккаунт: ${user.name || user.email}` : 'Войти или зарегистрироваться'}</a>}
        </div>
        {user && <p className="hint">{SYNC_TEXT[sync]}{guestCount > 0 && <> · <a href="#/account"><b>перенести компании без аккаунта ({guestCount})</b></a></>}</p>}
        {!ready && <p className="hint" role="status">Загружаем компании…</p>}
        {known.length > 0 && <>
          <h3>Мои компании</h3>
          <ul className="saves">{known.map((g) => (
            <li key={g.id}>
              <button className="save-open" onClick={async () => { await games.select(g.id); window.location.hash = '/game/office'; }}>
                <b>{g.company.name}</b>
                <small>{getCountry(g.company.countryId).name} · {formatMoney(balanceOf(g.ledger), getCountry(g.company.countryId))}</small>
              </button>
              {confirm === g.id
                ? <span className="save-confirm">
                    <button className="danger" onClick={() => { setConfirm(null); void games.remove(g.id); }}>Удалить</button>
                    <button onClick={() => setConfirm(null)}>Отмена</button>
                  </span>
                : <button className="save-del" aria-label={`Удалить ${g.company.name}`} onClick={() => setConfirm(g.id)}>✕</button>}
            </li>
          ))}</ul>
          {!games.isPersistent() && <p className="hint">Браузер не даёт сохранить данные: после перезагрузки компании пропадут.</p>}
        </>}
        <p className="version">v0.8 · аккаунт и облачные сохранения</p>
      </div>
    </div>
  );
}
