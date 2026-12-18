import { useEffect } from 'react';
import { useGames } from './game';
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
import { ShopPage } from '../pages/ShopPage';
import { NotFound } from '../pages/NotFound';
import { GameLayout } from '../ui/GameLayout';
import { OfficeScene } from '../ui/scene/OfficeScene';

const DEMO = newOffice();
const NO_TEAM: never[] = [];

export function App() {
  const path = usePath();
  const { saves, activeId } = useGames();
  const { message } = useOfficeUi();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (path !== '/game/office') { officeUi.select(null); officeUi.setSeating(null); }
  }, [path]);

  const game = saves.find((s) => s.id === activeId && listCountries().some((c) => c.id === s.company.countryId)) ?? null;
  const section = SECTIONS.find((s) => path === `/game/${s.id}`);
  let view;
  if (path === '/') view = <MainMenu />;
  else if (path === '/new') view = <NewGame />;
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
          : section.id === 'news' ? <NewsPage />
          : <SectionPage section={section} />}
      </GameLayout>
    );
  } else view = <NotFound />;

  return (
    <>
      <OfficeScene office={game?.office ?? DEMO} interactive={path === '/game/office'} employees={game?.team ?? NO_TEAM} freeDeskIds={game ? freeDesks(game).map((d) => d.id).join(',') : ''} />
      {view}
      {message && <div className="toast glass" role="status">{message}</div>}
    </>
  );
}
