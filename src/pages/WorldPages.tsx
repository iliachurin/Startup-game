import { useEffect, useState } from 'react';
import { aiConfigured } from '../app/ai';
import { officeUi } from '../app/officeUi';
import { BRANCH_LEVELS, branchPrice, branchRent, levelOf, moveToBranch, openBranch, retailPrice, setMarkup, stockTotal, upgradeBranch } from '../modules/branch';
import { balanceOf } from '../modules/economy';
import { HOLDINGS, buyHolding, debtOf, holdingCost, holdingIncome, holdingsOf, LOAN_MONTHS, LOAN_RATE, loanLimit, loansOf, monthlyLoanPayment, repayLoan, takeLoan } from '../modules/growth';
import { SECTIONS, goodById, goodsOf, sectionName, vendorsOf, type SectionId } from '../modules/market/catalog';
import { basePrice, buyGoods, deliveryDays, marketOf, qualityOf, unitPrice } from '../modules/market';
import { AUDIENCE_BOOST, CHANNELS, REGIONS, audienceCost, channelCost, expandRegion, isRunning, launchCampaign, marketingFactor, marketingOf, regionCost, researchAudience } from '../modules/marketing';
import { TECHS, researchOf, startResearch, techCost } from '../modules/research';
import type { GameSave } from '../modules/saves';
import { acceptWork, boardOf, completeTask, dropTask, msUntilRefresh, type Task } from '../modules/tasks';
import { Shell, run } from './ManagePages';

type Money = (n: number) => string;
/** Выполняет операцию и показывает короткое сообщение об успехе; ошибки движка покажет run. */
const act = (fn: (g: GameSave) => GameSave, ok?: string) => {
  run((g) => { const next = fn(g); if (ok) officeUi.toast(ok); return next; });
};
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;

// ---------- Рынок ----------

function MarketBody({ g, money }: { g: GameSave; money: Money }) {
  const [section, setSection] = useState<SectionId>('food');
  const [vendorIdx, setVendorIdx] = useState(1);
  const [to, setTo] = useState<'warehouse' | 'branch'>('warehouse');
  const vendors = vendorsOf(section), vendor = vendors[vendorIdx]!;
  const m = marketOf(g);
  const stockLines = Object.entries(m.stock);
  const dest = to === 'branch' && !g.branch ? 'warehouse' : to;
  return (<>
    <p className="company-desc">Цены на рынке меняются каждые два дня. Заказ приходит через несколько дней, дешёвые поставщики опаздывают чаще.</p>
    <div className="row">{SECTIONS.map((s) => (
      <button key={s.id} className={s.id === section ? 'btn primary' : 'btn'} aria-pressed={s.id === section} onClick={() => setSection(s.id)}>{s.name}</button>
    ))}</div>
    <div className="row">
      <button className={dest === 'warehouse' ? 'btn primary' : 'btn'} aria-pressed={dest === 'warehouse'} onClick={() => setTo('warehouse')}>Везти на склад</button>
      <button className={dest === 'branch' ? 'btn primary' : 'btn'} aria-pressed={dest === 'branch'} disabled={!g.branch || !SECTIONS.find((s) => s.id === section)?.retail} onClick={() => setTo('branch')}>Везти в филиал</button>
    </div>
    <h3>Поставщики: {sectionName(section)}</h3>
    <div className="row">{vendors.map((v, i) => (
      <button key={v.id} className={i === vendorIdx ? 'btn primary' : 'btn'} aria-pressed={i === vendorIdx} onClick={() => setVendorIdx(i)}>{v.name}</button>
    ))}</div>
    <p className="muted">Качество {qualityOf(g, vendor)} из 100, доставка {deliveryDays(g, vendor)} дн., надёжность {vendor.reliability}%, до {vendor.maxLots} партий за раз.</p>
    <ul className="shop">{goodsOf(section).map((good) => {
      const price = unitPrice(g, good, vendor), base = basePrice(g, good) * vendor.priceK;
      const diff = price / base - 1;
      const buy = (lots: number) => act((s) => buyGoods(s, good.id, vendor.id, lots, dest), `Заказано: ${good.name}, ${lots * good.lot} ${good.unit}`);
      return (
        <li key={good.id} className="wide">
          <div>
            <b>{good.name}</b>
            <small>{money(price)} за {good.unit}. Партия {good.lot} {good.unit}. <span className={diff > 0.02 ? 'up' : diff < -0.02 ? 'down' : ''}>{Math.abs(diff) < 0.02 ? 'цена обычная' : `рынок ${pct(diff)}`}</span></small>
          </div>
          <div className="acts">
            {[1, Math.min(3, vendor.maxLots)].filter((n, i, a) => a.indexOf(n) === i).map((n) => (
              <button key={n} onClick={() => buy(n)}>{n} × {money(price * good.lot * n)}</button>
            ))}
          </div>
        </li>
      );
    })}</ul>
    <h3>Склад</h3>
    {stockLines.length === 0 ? <p className="muted">На складе пусто. Закажите товар выше.</p> : (
      <div className="summary">{stockLines.map(([id, l]) => {
        const good = goodById(id)!;
        return <div key={id}><span>{good.name} <small>качество {Math.round(l.quality)}</small></span><b>{l.qty} {good.unit}</b></div>;
      })}</div>
    )}
    {m.shipments.length > 0 && <>
      <h3>В пути</h3>
      <div className="summary">{m.shipments.map((s) => {
        const good = goodById(s.goodId)!;
        return <div key={s.id}><span>{good.name}, {s.qty} {good.unit} <small>({s.vendorName}, {s.to === 'branch' ? 'в филиал' : 'на склад'})</small></span><b>день {s.arriveDay}</b></div>;
      })}</div>
    </>}
  </>);
}
export const MarketPage = () => <Shell title="Рынок" icon="market">{(g, money) => <MarketBody g={g} money={money} />}</Shell>;

// ---------- Задания ----------

function useNow(step = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), step); return () => window.clearInterval(t); }, [step]);
  return now;
}
const hoursText = (ms: number) => { const m = Math.ceil(ms / 60_000); return m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин`; };

function TaskCard({ g, t, money }: { g: GameSave; t: Task; money: Money }) {
  const good = t.goodId ? goodById(t.goodId) : undefined;
  const have = t.kind === 'deliver' ? marketOf(g).stock[t.goodId ?? '']?.qty ?? 0 : g.branch?.stock[t.goodId ?? '']?.qty ?? 0;
  const left = t.deadlineDay - g.day;
  const kind = t.kind === 'deliver' ? 'Доставка' : t.kind === 'work' ? 'Работа' : 'Полки филиала';
  return (
    <div className="card">
      <b>{t.title}</b>
      <small><span className="tag">{kind}</span> {t.source === 'ai' ? 'Написано ИИ. ' : ''}Срок до дня {t.deadlineDay} (дней: {Math.max(0, left)})</small>
      <span>{t.text}</span>
      {good && t.qty && <small>{t.kind === 'deliver' ? 'Привезти со склада' : 'Выставить в филиале'}: {t.qty} {good.unit} ({good.name.toLowerCase()}). Сейчас {t.kind === 'deliver' ? 'на складе' : 'в филиале'}: {have}.</small>}
      {t.kind === 'work' && <small>Работа займёт {t.days} дн.{t.status === 'active' ? ` Осталось примерно: ${Math.max(1, Math.ceil(t.daysLeft ?? 0))}.` : ''}</small>}
      {t.kind === 'work' && t.status === 'active' && <progress max={t.days} value={(t.days ?? 0) - (t.daysLeft ?? 0)} aria-label="Готовность работы" />}
      <span className="money">Награда: {money(t.reward)}</span>
      <div className="row">
        {t.kind === 'work' && t.status === 'open' && <button className="btn primary" onClick={() => act((s) => acceptWork(s, t.id), 'Работа начата')}>Взять в работу</button>}
        {t.kind !== 'work' && <button className="btn primary" disabled={have < (t.qty ?? 0)} onClick={() => act((s) => completeTask(s, t.id), `Задание выполнено: +${money(t.reward)}`)}>{t.kind === 'deliver' ? 'Доставить' : 'Подтвердить'}</button>}
        {t.kind !== 'work' && have < (t.qty ?? 0) && <a className="btn" href="#/game/market">Купить на рынке</a>}
        {t.status === 'active' ? <button className="btn" onClick={() => act((s) => dropTask(s, t.id))}>Отказаться (репутация −3)</button>
          : <button className="btn" onClick={() => act((s) => dropTask(s, t.id))}>Скрыть</button>}
      </div>
    </div>
  );
}

function TasksBody({ g, money }: { g: GameSave; money: Money }) {
  const now = useNow(), board = boardOf(g);
  return (<>
    <p className="company-desc">
      Задания для вашего бизнеса обновляются раз в 24 часа. {aiConfigured ? 'Тексты пишет ИИ.' : 'ИИ не подключён, используются встроенные шаблоны.'} Награду и сроки считает игра.
    </p>
    <div className="summary">
      <div><span>До обновления</span><b>{board ? hoursText(msUntilRefresh(g, now)) : 'готовим задания…'}</b></div>
      <div><span>Выполнено / провалено</span><b>{board?.done ?? 0} / {board?.failed ?? 0}</b></div>
    </div>
    {board && board.tasks.length === 0 && <p className="muted">Все задания выполнены или сняты. Новые появятся после обновления.</p>}
    {board?.tasks.map((t) => <TaskCard key={t.id} g={g} t={t} money={money} />)}
  </>);
}
export const TasksPage = () => <Shell title="Задания" icon="tasks">{(g, money) => <TasksBody g={g} money={money} />}</Shell>;

// ---------- Филиал ----------

function BranchBody({ g, money }: { g: GameSave; money: Money }) {
  const [name, setName] = useState('');
  const b = g.branch;
  if (!b) {
    const l = BRANCH_LEVELS[0]!;
    return (<>
      <p className="company-desc">Свой магазин: закупайте товары на рынке, привозите на полки, и покупатели будут разбирать их каждый день.</p>
      <div className="card">
        <b>{l.name}</b>
        <small>Открытие {money(branchPrice(g, l))}, аренда {money(Math.round(l.rent * branchPrice(g, l) / l.price))} в месяц. Нужен офис уровня {l.officeLevel} (сейчас {g.office.level}).</small>
        <label className="fields-inline">Название
          <input value={name} maxLength={40} placeholder={`${g.company.name}: филиал`} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn primary" onClick={() => act((s) => openBranch(s, name), 'Филиал открыт. Загляните в 3D-зал.')}>Открыть филиал</button>
      </div>
    </>);
  }
  const level = levelOf(b), next = BRANCH_LEVELS[b.level];
  const lines = Object.entries(b.stock), shelves = Object.keys(b.stock).length;
  const warehouse = Object.entries(marketOf(g).stock).filter(([id]) => SECTIONS.find((s) => s.id === goodById(id)?.section)?.retail);
  return (<>
    <p className="company-desc">Зал виден на заднем плане: чем больше товара на полках, тем больше стеллажей. Его можно вращать и приближать.</p>
    <div className="summary">
      <div><span>{b.name}</span><b>{level.name}</b></div>
      <div><span>Полок занято</span><b>{shelves} из {level.slots}</b></div>
      <div><span>Товара на полках</span><b>{stockTotal(b.stock)} шт.</b></div>
      <div><span>Вчера продано</span><b>{b.lastSold} шт. на {money(b.lastRevenue)}</b></div>
      <div><span>Продано за всё время</span><b>{b.sold} шт. на {money(b.revenue)}</b></div>
      <div><span>Аренда в месяц</span><b>{money(branchRent(g, b))}</b></div>
    </div>
    <h3>Цены в магазине</h3>
    <div className="row">{([['Дешевле', 0.85], ['Обычные', 1], ['Дороже', 1.2]] as const).map(([label, m]) => (
      <button key={m} className={b.markup === m ? 'btn primary' : 'btn'} aria-pressed={b.markup === m} onClick={() => act((s) => setMarkup(s, m))}>{label}</button>
    ))}</div>
    <p className="muted">Дороже: каждая продажа выгоднее, но покупателей заметно меньше.</p>
    <h3>Полки</h3>
    {lines.length === 0 ? <p className="muted">Полки пусты. <a href="#/game/market">Закажите товар на рынке</a> прямо в филиал или перевезите со склада ниже.</p> : (
      <div className="summary">{lines.map(([id, l]) => {
        const good = goodById(id)!;
        return <div key={id}><span>{good.name} <small>качество {Math.round(l.quality)}, цена {money(retailPrice(g, id, b.markup))}</small></span><b>{l.qty} {good.unit}</b></div>;
      })}</div>
    )}
    {warehouse.length > 0 && <>
      <h3>Со склада на полки</h3>
      <ul className="shop">{warehouse.map(([id, l]) => {
        const good = goodById(id)!;
        return (
          <li key={id} className="wide">
            <div><b>{good.name}</b><small>На складе {l.qty} {good.unit}</small></div>
            <div className="acts"><button onClick={() => act((s) => moveToBranch(s, id, l.qty), `Перевезено: ${good.name}`)}>Всё на полки</button></div>
          </li>
        );
      })}</ul>
    </>}
    {next && <>
      <h3>Расширение</h3>
      <div className="card">
        <b>{next.name}</b>
        <small>Больше полок ({next.slots}) и покупателей. Нужен офис уровня {next.officeLevel}.</small>
        <button className="btn" onClick={() => act((s) => upgradeBranch(s), 'Магазин расширен')}>Расширить за {money(branchPrice(g, next))}</button>
      </div>
    </>}
  </>);
}
export const BranchPage = () => <Shell title="Филиал" icon="branch">{(g, money) => <BranchBody g={g} money={money} />}</Shell>;

// ---------- Маркетинг ----------

export const MarketingPage = () => (
  <Shell title="Маркетинг" icon="marketing">{(g, money) => {
    const m = marketingOf(g), cost = audienceCost(g);
    return (<>
      <p className="company-desc">Реклама повышает спрос в производстве и в филиале. Цены меняются в разделах «Производство» и «Филиал». Навык маркетинга усиливает кампании.</p>
      <div className="summary">
        <div><span>Спрос от рекламы и рынков</span><b>{pct(marketingFactor(g) - 1)}</b></div>
        <div><span>Изучение аудитории</span><b>уровень {m.audience} из 3</b></div>
      </div>
      <h3>Рекламные кампании</h3>
      {CHANNELS.map((c) => {
        const run_ = m.campaigns.find((x) => x.channelId === c.id && g.day <= x.endDay);
        return (
          <div className="card" key={c.id}>
            <b>{c.name}</b>
            <small>{c.text}. Спрос около {pct(c.boost)} на {c.days} дн.{c.rep ? ', репутация +1' : ''}</small>
            {run_ ? <small>Идёт, осталось дней: {run_.endDay - g.day + 1}</small> : null}
            <button className="btn" disabled={isRunning(g, c.id)} onClick={() => act((s) => launchCampaign(s, c.id), 'Кампания запущена')}>Запустить за {money(channelCost(g, c))}</button>
          </div>
        );
      })}
      <h3>Аудитория</h3>
      <div className="card">
        <b>Исследование аудитории</b>
        <small>Каждый уровень навсегда даёт {pct(AUDIENCE_BOOST)} к спросу.</small>
        <button className="btn" disabled={cost === null} onClick={() => act(researchAudience, 'Исследование завершено')}>{cost === null ? 'Изучено полностью' : `Изучить за ${money(cost)}`}</button>
      </div>
    </>);
  }}</Shell>
);

// ---------- Исследования ----------

export const ResearchPage = () => (
  <Shell title="Исследования" icon="research">{(g, money) => {
    const r = researchOf(g);
    return (<>
      <p className="company-desc">Изучается одна технология за раз, по одному дню за игровой день. Эффект включается после завершения.</p>
      {TECHS.map((t) => {
        const done = r.done.includes(t.id), active = r.active?.id === t.id;
        return (
          <div className="card" key={t.id}>
            <b>{t.name} {done && <span className="tag">изучено</span>}</b>
            <small>{t.text}. Срок {t.days} дн.</small>
            {active && <progress max={t.days} value={t.days - r.active!.daysLeft} aria-label="Ход исследования" />}
            {!done && <button className="btn" disabled={!!r.active} onClick={() => act((s) => startResearch(s, t.id), 'Исследование начато')}>{active ? `Идёт, осталось дней: ${r.active!.daysLeft}` : `Начать за ${money(techCost(g, t))}`}</button>}
          </div>
        );
      })}
    </>);
  }}</Shell>
);

// ---------- Развитие ----------

export const GrowthPage = () => (
  <Shell title="Развитие" icon="growth">{(g, money) => {
    const limit = loanLimit(g), loans = loansOf(g), mk = marketingOf(g), nextRegion = REGIONS[mk.regions];
    return (<>
      <div className="summary">
        <div><span>Офис</span><b>уровень {g.office.level} из 5 <a href="#/game/office">сменить</a></b></div>
        <div><span>Филиал</span><b>{g.branch ? <a href="#/game/branch">{levelOf(g.branch).name}</a> : <a href="#/game/branch">не открыт</a>}</b></div>
        <div><span>Долг по кредитам</span><b>{money(debtOf(g))}</b></div>
      </div>

      <h3>Новые рынки</h3>
      <p className="muted">Каждый рынок навсегда добавляет {pct(REGIONS[0]!.boost)} к спросу. Открыто: {mk.regions} из {REGIONS.length}.</p>
      {nextRegion ? (
        <div className="card">
          <b>{nextRegion.name}</b>
          <small>Нужен офис уровня {nextRegion.minOffice}.</small>
          <button className="btn" onClick={() => act(expandRegion, 'Новый рынок открыт')}>Выйти на рынок за {money(regionCost(g)!)}</button>
        </div>
      ) : <p className="muted">Все рынки открыты.</p>}

      <h3>Покупка компаний</h3>
      {HOLDINGS.map((h) => {
        const own = holdingsOf(g).includes(h.id);
        return (
          <div className="card" key={h.id}>
            <b>{h.name} {own && <span className="tag">ваша</span>}</b>
            <small>{h.text}. Доход {money(holdingIncome(g, h))} в месяц. Нужен офис уровня {h.minOffice}.</small>
            {!own && <button className="btn" onClick={() => act((s) => buyHolding(s, h.id), `Куплено: ${h.name}`)}>Купить за {money(holdingCost(g, h))}</button>}
          </div>
        );
      })}

      <h3>Кредиты и инвестиции</h3>
      <p className="muted">Ставка {Math.round(LOAN_RATE * 100)}% в месяц на остаток, погашение за {LOAN_MONTHS} мес. Доступно: {money(limit)}. Платежи списываются в конце месяца: {money(monthlyLoanPayment(g))}.</p>
      <div className="row">{[0.25, 0.5, 1].map((k) => (
        <button key={k} className="btn" disabled={limit <= 0} onClick={() => act((s) => takeLoan(s, loanLimit(s) * k), 'Кредит получен')}>Взять {money(Math.round(limit * k))}</button>
      ))}</div>
      {loans.map((l) => (
        <div className="card" key={l.id}>
          <b>Кредит {money(l.principal)}</b>
          <small>С дня {l.startDay}. Осталось выплатить основного долга: {money(l.remaining)}.</small>
          <button className="btn" disabled={balanceOf(g.ledger) < l.remaining} onClick={() => act((s) => repayLoan(s, l.id), 'Кредит погашен')}>Погасить досрочно</button>
        </div>
      ))}
    </>);
  }}</Shell>
);

