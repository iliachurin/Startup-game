import { useGames } from '../app/game';
import { TEMPLATES } from '../modules/company/templates';
import { formatMoney, getCountry, listCountries } from '../modules/countries';
import { balanceOf } from '../modules/economy';
import { SKILL_IDS, SKILL_INFO } from '../modules/skills';
import { Icon } from '../ui/Icon';
import { MODEL_FIELDS } from '../ui/modelFields';

export function CompanyPage() {
  const { saves, activeId, ready } = useGames();
  if (!ready) return null;
  const g = saves.find((s) => s.id === activeId);
  if (!g || !listCountries().some((c) => c.id === g.company.countryId)) {
    return (
      <div className="page"><div className="notice">
        <h2>Компании пока нет</h2>
        <p>Создайте новую или откройте сохранённую из главного меню.</p>
        <a className="btn primary" href="#/new">Новая игра</a>
      </div></div>
    );
  }
  const c = g.company, country = getCountry(c.countryId);
  const origin = c.origin;
  return (
    <div className="page">
      <header className="page-head">
        <span className="page-icon"><Icon name="company" /></span>
        <h1>{c.name}</h1>
      </header>
      {c.description && <p className="company-desc">{c.description}</p>}
      <div className="summary">
        <div><span>Баланс</span><b className="money">{formatMoney(balanceOf(g.ledger), country)}</b></div>
        <div><span>Страна</span><b>{country.name}</b></div>
        <div><span>Основа</span><b>{origin.kind === 'template' ? TEMPLATES.find((t) => t.id === origin.templateId)?.name : 'Своя идея'}</b></div>
        <div><span>День</span><b>{g.day}</b></div>
      </div>
      <h3>Навыки основателя</h3>
      <div className="summary">{SKILL_IDS.map((id) => <div key={id}><span>{SKILL_INFO[id].name}</span><b>Уровень {g.skills[id].level}</b></div>)}</div>
      {MODEL_FIELDS.some((f) => c.model[f.key].trim()) && <>
        <h3>Бизнес-модель</h3>
        <dl className="model flush">{MODEL_FIELDS.filter((f) => c.model[f.key].trim()).map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{c.model[f.key]}</dd></div>)}</dl>
      </>}
    </div>
  );
}
