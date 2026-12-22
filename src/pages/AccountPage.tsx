import { useState, type FormEvent } from 'react';
import { account, games, useGames, type SyncStatus } from '../app/game';
import { authMessage } from '../modules/appwrite/auth';

export const SYNC_TEXT: Record<SyncStatus, string> = {
  idle: 'Аккаунт подключён',
  syncing: 'Сохраняем…',
  saved: 'Сохранено в облаке',
  offline: 'Нет связи: изменения на устройстве, отправим позже',
  error: 'Не удалось сохранить в облако',
};

/** gate: экран открыт вместо «Новой игры», потому что игрок ещё не вошёл. */
export function AccountPage({ gate = false }: { gate?: boolean }) {
  const { user, ready, sync, syncError, guestCount } = useGames();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unsaved, setUnsaved] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(authMessage(e)); } finally { setBusy(false); }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (mode === 'login') await account.login(email.trim(), password);
      else await account.register(name.trim(), email.trim(), password);
      setPassword('');
    });
  }

  let body;
  if (!account.enabled) {
    body = <p className="lead">Аккаунты не настроены: компании сохраняются только в этом браузере.</p>;
  } else if (user) {
    body = <>
      <h1 className="small">{user.name || 'Аккаунт'}</h1>
      <p className="lead">{user.email}</p>
      <p role="status" className={sync === 'error' ? 'error' : 'muted'}>{SYNC_TEXT[sync]}{sync === 'error' && syncError ? `: ${syncError}` : ''}</p>
      {guestCount > 0 && <div className="card">
        <b>Компаний без аккаунта на этом устройстве: {guestCount}</b>
        <small>Перенесите их, чтобы они сохранялись в облаке.</small>
        <button className="btn primary" disabled={busy} onClick={() => void run(account.importGuest)}>Перенести в аккаунт</button>
      </div>}
      {!games.isPersistent() && <p className="warn">Браузер не даёт хранить копию на устройстве.</p>}
      <div className="actions">
        <a className="btn primary" href="#/">К моим компаниям</a>
        <button className="btn" disabled={busy || sync === 'syncing'} onClick={() => void run(account.syncNow)}>Синхронизировать</button>
        {unsaved
          ? <button className="btn" disabled={busy} onClick={() => void run(async () => { await account.logout(true); setUnsaved(false); })}>Выйти: изменения останутся только на устройстве</button>
          : <button className="btn" disabled={busy} onClick={() => void run(async () => setUnsaved(!(await account.logout())))}>Выйти</button>}
      </div>
    </>;
  } else {
    body = <>
      <h1 className="small">{mode === 'login' ? 'Вход' : 'Регистрация'}</h1>
      <p className="lead">{gate ? 'Чтобы создать компанию, войдите или зарегистрируйтесь. ' : ''}С аккаунтом компании сохраняются в облаке и открываются на любом устройстве.</p>
      <form className="fields" onSubmit={submit}>
        {mode === 'register' && <label>Имя
          <input value={name} maxLength={128} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </label>}
        <label>Почта
          <input type="email" required value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Пароль (не короче 8 символов)
          <input type="password" required minLength={8} maxLength={256} value={password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy || !ready}>{busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}</button>
      </form>
      <div className="actions">
        <button className="btn" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
        </button>
        <a className="btn" href="#/">Назад в меню</a>
      </div>
    </>;
  }

  return (
    <div className="menu">
      <div className="menu-card">
        <p className="eyebrow"><a href="#/">← Главное меню</a></p>
        {body}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
