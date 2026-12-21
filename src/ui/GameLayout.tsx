import { useEffect, useState, type ReactNode } from 'react';
import { SECTIONS, type Section } from '../app/sections';
import { Icon } from './Icon';

const MOBILE_TABS = ['office', 'tasks', 'market', 'finance'];

function NavLink({ s, active }: { s: Section; active: string }) {
  return (
    <a className="nav-link" href={`#/game/${s.id}`} aria-current={s.id === active ? 'page' : undefined}>
      <Icon name={s.icon} />
      <span>{s.title}</span>
    </a>
  );
}

export function GameLayout({ active, children }: { active: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [active]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const tabs = SECTIONS.filter((s) => MOBILE_TABS.includes(s.id));
  const rest = SECTIONS.filter((s) => !MOBILE_TABS.includes(s.id));
  return (
    <div className={active === 'office' ? 'shell office-mode' : 'shell'}>
      <aside className="sidebar">
        <a className="brand" href="#/">Startup <b>Life</b></a>
        <nav aria-label="Разделы игры">
          {SECTIONS.map((s) => <NavLink key={s.id} s={s} active={active} />)}
        </nav>
        <a className="exit" href="#/">← В главное меню</a>
      </aside>

      <main className="content">{children}</main>

      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <nav className="sheet" aria-label="Остальные разделы" onClick={(e) => e.stopPropagation()}>
            {rest.map((s) => <NavLink key={s.id} s={s} active={active} />)}
            <a className="nav-link" href="#/">← В главное меню</a>
          </nav>
        </div>
      )}
      <nav className="tabbar" aria-label="Разделы игры">
        {tabs.map((s) => <NavLink key={s.id} s={s} active={active} />)}
        <button className="nav-link" aria-expanded={open}
          aria-current={rest.some((s) => s.id === active) ? 'page' : undefined}
          onClick={() => setOpen(!open)}>
          <Icon name="more" /><span>Ещё</span>
        </button>
      </nav>
    </div>
  );
}
