import { useState } from 'react';
import { aiConfigured, narrator } from '../app/ai';
import { games, useGames } from '../app/game';
import { officeUi } from '../app/officeUi';
import { formatMoney, getCountry } from '../modules/countries';
import { applyEvent, canGenerate, consequences, EVENT_COOLDOWN } from '../modules/events/effects';
import type { GameEvent } from '../modules/events';
import { Icon } from '../ui/Icon';

const SEVERITY = ['', 'небольшое', 'заметное', 'серьёзное'];

export function NewsPage() {
  const { saves, activeId, ready } = useGames();
  const [busy, setBusy] = useState(false);
  if (!ready) return null;
  const g = saves.find((s) => s.id === activeId);
  if (!g) {
    return <div className="page"><div className="notice"><h2>Компании пока нет</h2><a className="btn primary" href="#/new">Новая игра</a></div></div>;
  }
  const country = getCountry(g.company.countryId);
  const money = (n: number) => formatMoney(n, country);
  const gate = canGenerate(g);
  const events = [...(g.events ?? [])].reverse();

  async function load() {
    if (!g || busy) return;
    setBusy(true);
    try {
      const day = g.day;
      const draft = await narrator.generateEvent({
        companyName: g.company.name, description: g.company.description, categoryId: g.company.categoryId,
        day, reputation: g.reputation, history: (g.events ?? []).slice(-8).map((e) => e.title),
      });
      const source = narrator.lastSource;
      // Состояние могло измениться, пока ждали ответ: применяем к актуальной игре и повторно проверяем паузу.
      games.update((s) => {
        if (!canGenerate(s).ok) throw new Error('Новости уже обновились');
        const event: GameEvent = { ...draft, id: `${s.id}-${s.day}-${(s.events ?? []).length}`, day: s.day, source };
        return applyEvent(s, event);
      });
    } catch (e) {
      officeUi.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head"><span className="page-icon"><Icon name="news" /></span><h1>Новости</h1></header>
      <div className="row">
        <button className="btn primary" disabled={busy || !gate.ok} onClick={load}>{busy ? 'Читаем новости…' : 'Узнать новости'}</button>
      </div>
      <p className="muted">
        {gate.ok ? `Новости выходят не чаще, чем раз в ${EVENT_COOLDOWN} дня.` : `Свежих новостей пока нет. Дней до следующих: ${gate.daysLeft}.`}
        {' '}{aiConfigured ? 'Тексты пишет ИИ.' : 'ИИ не подключён, используются встроенные шаблоны.'}
        {' '}Последствия считает игра, а не ИИ.
      </p>
      {events.length === 0 && <p className="muted">Пока ничего не произошло.</p>}
      {events.map((e) => {
        const c = consequences(g, e.kind, e.severity);
        const parts = [
          c.money ? `${c.money > 0 ? '+' : ''}${money(c.money)}` : '',
          c.reputation ? `репутация ${c.reputation > 0 ? '+' : '−'}${Math.abs(c.reputation)}` : '',
          c.demand ? `спрос ${c.demand > 0 ? '+' : '−'}${Math.round(Math.abs(c.demand) * 100)}% на ${c.days} дн.` : '',
        ].filter(Boolean);
        return (
          <div className="card" key={e.id}>
            <b>{e.title}</b>
            <small>День {e.day}, влияние {SEVERITY[e.severity]}{e.source === 'ai' ? ', написано ИИ' : ''}</small>
            <span>{e.text}</span>
            {parts.length > 0 && <small>Последствия: {parts.join(', ')}</small>}
          </div>
        );
      })}
    </div>
  );
}
