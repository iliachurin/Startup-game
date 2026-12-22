import { useEffect, useMemo } from 'react';
import { account, useGames } from './game';
import { officeUi, useOfficeUi } from './officeUi';
import { usePath } from './router';
import { SECTIONS } from './sections';
import { listCountries } from '../modules/countries';
import { newOffice } from '../modules/office';
import { freeDesks } from '../modules/staff/team';
import { MainMenu } from '../pages/MainMenu';
import { NewGame } from '../pages/NewGame';
import { SectionPage } from '../pages/SectionPage';
import { CompanyPage } from '../pages/CompanyPage';
import { OfficePage } from '../pages/OfficePage';
import { FinancePage } from '../pages/FinancePage';
import { ProductionPage, StaffPage, SupplyPage } from '../pages/ManagePages';
import { NewsPage } from '../pages/NewsPage';
import { BranchPage, GrowthPage, MarketPage, MarketingPage, ResearchPage, TasksPage } from '../pages/WorldPages';
import { branchScene } from '../modules/branch/scene';
import { useTaskAutoRefresh } from './tasksAuto';
import { ShopPage } from '../pages/ShopPage';
import { NotFound } from '../pages/NotFound';
import { AccountPage } from '../pages/AccountPage';
import { GameLayout } from '../ui/GameLayout';
import { OfficeScene } from '../ui/scene/OfficeScene';

const DEMO = newOffice();
const NO_TEAM: never[] = [];

export function App() {
  const path = usePath();
  const { saves, activeId, ready, user } = useGames();
  const { message } = useOfficeUi();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (path !== '/game/office') { officeUi.select(null); officeUi.setSeating(null); }
  }, [path]);

  const game = saves.find((s) => s.id === activeId && listCountries().some((c) => c.id === s.company.countryId)) ?? null;
  useTaskAutoRefresh(game);
  // Два фона: офис и (на странице филиала, если он открыт) зал магазина
  const onBranch = path === '/game/branch' && !!game?.branch;
  const hall = useMemo(() => (game?.branch ? branchScene(game.branch) : null), [game?.branch?.stock, game?.branch?.level]);
  const section = SECTIONS.find((s) => path === `/game/${s.id}`);
  let view;
  if (path === '/') view = <MainMenu />;
  else if (path === '/account') view = <AccountPage />;
  // Пока не известно, чьи это компании, новую создавать нельзя
  else if (!ready) view = <div className="menu"><div className="menu-card" role="status">Загружаем компании…</div></div>;
  else if (path === '/new') view = account.enabled && !user ? <AccountPage gate /> : <NewGame />;
  else if (section) {
    view = (
      <GameLayout active={section.id}>
        {section.id === 'office' ? <OfficePage game={game} />
          : section.id === 'shop' ? <ShopPage game={game} />
          : section.id === 'company' ? <CompanyPage />
          : section.id === 'finance' ? <FinancePage />
          : section.id === 'staff' ? <StaffPage />
          : section.id === 'supply' ? <SupplyPage />
          : section.id === 'production' ? <ProductionPage />
          : section.id === 'market' ? <MarketPage />
          : section.id === 'tasks' ? <TasksPage />
          : section.id === 'branch' ? <BranchPage />
          : section.id === 'marketing' ? <MarketingPage />
          : section.id === 'research' ? <ResearchPage />
          : section.id === 'growth' ? <GrowthPage />
          : section.id === 'news' ? <NewsPage />
          : <SectionPage section={section} />}
      </GameLayout>
    );
  } else view = <NotFound />;

  return (
    <>
      <OfficeScene office={onBranch && hall ? hall : (game?.office ?? DEMO)} interactive={path === '/game/office' || onBranch} readOnly={onBranch} employees={onBranch ? NO_TEAM : (game?.team ?? NO_TEAM)} freeDeskIds={game && !onBranch ? freeDesks(game).map((d) => d.id).join(',') : ''} />
      {view}
      {message && <div className="toast glass" role="status">{message}</div>}
    </>
  );
}
