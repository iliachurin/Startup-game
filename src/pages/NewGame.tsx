import { useEffect, useState } from 'react';
import { aiConfigured, narrator } from '../app/ai';
import { games } from '../app/game';
import type { BusinessModel } from '../modules/company';
import { createGame } from '../modules/company/createGame';
import { CATEGORIES, TEMPLATES } from '../modules/company/templates';
import { formatMoney, getCountry, getStartingCapital, listCountries } from '../modules/countries';
import { SKILL_IDS, SKILL_INFO, SKILL_RULES, emptyPoints, type SkillId } from '../modules/skills';
import { MODEL_FIELDS } from '../ui/modelFields';

const STEPS = ['Страна', 'Тип бизнеса', 'Шаблон или идея', 'Навыки', 'Компания', 'Старт'];
const CUSTOM = 'custom';
const emptyModel = (): BusinessModel => ({ sphere: '', products: '', audience: '', resources: '', income: '', expenses: '', risks: '', tasks: '' });

export function NewGame() {
  const [step, setStep] = useState(0);
  const [countryId, setCountry] = useState('');
  const [categoryId, setCategory] = useState('');
  const [choice, setChoice] = useState('');
  const [idea, setIdea] = useState('');
  const [custom, setCustom] = useState(emptyModel());
  const [points, setPoints] = useState(emptyPoints());
  const [name, setName] = useState('');
  const [description, setDescription] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [aiNote, setAiNote] = useState('');
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  const country = countryId ? getCountry(countryId) : null;
  const template = TEMPLATES.find((t) => t.id === choice) ?? null;
  const model = template ? template.model : custom;
  const desc = description ?? (template ? template.description : idea);
  const left = SKILL_RULES.points - SKILL_IDS.reduce((s, id) => s + points[id], 0);
  const maxAdd = SKILL_RULES.maxStartLevel - SKILL_RULES.baseLevel;

  const blocker = [
    countryId ? '' : 'Выберите страну',
    categoryId ? '' : 'Выберите тип бизнеса',
    !choice ? 'Выберите шаблон или свою идею' : choice === CUSTOM && !idea.trim() ? 'Опишите свою идею' : '',
    left === 0 ? '' : `Осталось распределить: ${left}`,
    name.trim() ? '' : 'Введите название компании',
    '',
  ][step];

  function bump(id: SkillId, d: number) {
    const v = points[id] + d;
    if (v < 0 || v > maxAdd || left - d < 0) return;
    setPoints({ ...points, [id]: v });
  }

  async function analyze() {
    setThinking(true); setAiNote('');
    try {
      const draft = await narrator.describeIdea(idea, CATEGORIES.find((c) => c.id === categoryId)?.name ?? '');
      setCustom(draft.model); setDescription(draft.description);
      setAiNote('Готово. Проверьте и поправьте поля ниже.');
    } catch (e) {
      setAiNote(e instanceof Error ? e.message : 'Не удалось разобрать идею');
    } finally {
      setThinking(false);
    }
  }

  async function start() {
    setBusy(true); setError('');
    try {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await games.add(createGame({ countryId, categoryId, templateId: template ? template.id : null, name, description: desc, model, points }, id, new Date()));
      window.location.hash = '/game/office';
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="wizard">
      <header className="wiz-head">
        <div className="wiz-top"><a href="#/">✕ Закрыть</a><span>Шаг {step + 1} из {STEPS.length}</span></div>
        <div className="progress">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>
      </header>

      <div className="wiz-body" key={step}>
        {step === 0 && <>
          <h1>Где откроем бизнес?</h1>
          <p className="lead">Стартовый капитал зависит только от страны.</p>
          <div className="options">{listCountries().map((c) => (
            <button key={c.id} className="option" aria-pressed={c.id === countryId}
              onClick={() => { if (c.id !== countryId) { setCountry(c.id); setCategory(''); setChoice(''); setDescription(null); } }}>
              <span className="opt-row"><b>{c.name}</b><span className="money">{formatMoney(getStartingCapital(c.id), c)}</span></span>
              <small>Налог на прибыль {Math.round(c.taxes.profit * 100)}% · зарплаты ×{c.multipliers.salaries} · аренда ×{c.multipliers.rent} · рынок ×{c.multipliers.marketSize}</small>
            </button>
          ))}</div>
        </>}

        {step === 1 && <>
          <h1>Чем займётесь?</h1>
          <p className="lead">На стартовый капитал выбор не влияет.</p>
          <div className="options">{CATEGORIES.map((c) => (
            <button key={c.id} className="option" aria-pressed={c.id === categoryId}
              onClick={() => { if (c.id !== categoryId) { setCategory(c.id); setChoice(''); setDescription(null); } }}>
              <b>{c.name}</b><small>{c.hint}</small>
            </button>
          ))}</div>
        </>}

        {step === 2 && <>
          <h1>Шаблон или своя идея</h1>
          <p className="lead">Капитал у всех вариантов одинаковый: {country && formatMoney(getStartingCapital(country.id), country)}</p>
          <div className="options">
            {TEMPLATES.filter((t) => t.categoryId === categoryId && !country?.restrictedBusinesses.includes(t.id)).map((t) => (
              <div key={t.id}>
                <button className="option" aria-pressed={t.id === choice} onClick={() => { setChoice(t.id); setDescription(null); }}>
                  <b>{t.name}</b><small>{t.description}</small>
                </button>
                {t.id === choice && <dl className="model">{MODEL_FIELDS.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{t.model[f.key]}</dd></div>)}</dl>}
              </div>
            ))}
            <button className="option dashed" aria-pressed={choice === CUSTOM} onClick={() => { setChoice(CUSTOM); setDescription(null); }}>
              <b>+ Своя идея</b><small>Придумайте компанию сами, в том числе вымышленную</small>
            </button>
          </div>
          {choice === CUSTOM && <div className="fields">
            <label>Опишите идею обычными словами
              <textarea rows={4} maxLength={2000} value={idea} placeholder="Хочу создать IT-компанию, которая делает софт для защиты данных"
                onChange={(e) => { setIdea(e.target.value); setDescription(null); }} />
            </label>
            {aiConfigured && <button type="button" className="btn" disabled={thinking || !idea.trim()} onClick={analyze}>{thinking ? 'ИИ думает…' : 'Разобрать идею с ИИ'}</button>}
            <p className="hint">{aiNote || (aiConfigured ? 'ИИ заполнит поля ниже, вы сможете их поправить.' : 'ИИ не подключён. Бизнес-модель можно заполнить вручную, все поля необязательные.')}</p>
            {MODEL_FIELDS.map((f) => <label key={f.key}>{f.label}
              <input value={custom[f.key]} maxLength={300} onChange={(e) => setCustom({ ...custom, [f.key]: e.target.value })} />
            </label>)}
          </div>}
        </>}

        {step === 3 && <>
          <h1>Ваши навыки</h1>
          <p className="lead">Навыки дают преимущества, но ничего не блокируют. Их можно будет развивать дальше.</p>
          <div className="points">Свободных очков: <b>{left}</b></div>
          <div className="skills">{SKILL_IDS.map((id) => (
            <div key={id} className="skill">
              <div><b>{SKILL_INFO[id].name}</b><small>{SKILL_INFO[id].effects}</small></div>
              <div className="stepper">
                <button aria-label={`Уменьшить: ${SKILL_INFO[id].name}`} disabled={points[id] === 0} onClick={() => bump(id, -1)}>−</button>
                <output>{SKILL_RULES.baseLevel + points[id]}</output>
                <button aria-label={`Увеличить: ${SKILL_INFO[id].name}`} disabled={left === 0 || points[id] === maxAdd} onClick={() => bump(id, 1)}>+</button>
              </div>
            </div>
          ))}</div>
        </>}

        {step === 4 && <>
          <h1>Назовите компанию</h1>
          <p className="lead">Название и описание — ваши, их можно написать как угодно.</p>
          <div className="fields">
            <label>Название
              <input value={name} maxLength={60} placeholder="Например, Север Софт" onChange={(e) => setName(e.target.value)} />
            </label>
            <label>Описание
              <textarea rows={5} maxLength={2000} value={desc} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>
        </>}

        {step === 5 && country && <>
          <h1>Всё готово</h1>
          <p className="lead">Проверьте компанию перед стартом.</p>
          <div className="summary">
            <div><span>Компания</span><b>{name.trim()}</b></div>
            <div><span>Страна</span><b>{country.name}</b></div>
            <div><span>Тип</span><b>{CATEGORIES.find((c) => c.id === categoryId)?.name}</b></div>
            <div><span>Основа</span><b>{template ? template.name : 'Своя идея'}</b></div>
            <div><span>Стартовый капитал</span><b className="money">{formatMoney(getStartingCapital(country.id), country)}</b></div>
            {SKILL_IDS.map((id) => <div key={id}><span>{SKILL_INFO[id].name}</span><b>{SKILL_RULES.baseLevel + points[id]}</b></div>)}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </>}
      </div>

      <footer className="wiz-foot">
        {blocker && <p>{blocker}</p>}
        <div>
          {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Назад</button>}
          {step < 5
            ? <button className="btn primary" disabled={!!blocker} onClick={() => setStep(step + 1)}>Далее</button>
            : <button className="btn primary" disabled={busy} onClick={start}>Начать игру</button>}
        </div>
      </footer>
    </div>
  );
}
