import type { Section } from '../app/sections';
import { Icon } from '../ui/Icon';

export function SectionPage({ section }: { section: Section }) {
  return (
    <div className="page" key={section.id}>
      <header className="page-head">
        <span className="page-icon"><Icon name={section.icon} /></span>
        <h1>{section.title}</h1>
      </header>
      <div className="notice">
        <p className="badge">{section.stage ? `Этап ${section.stage}` : 'Этап не назначен'}</p>
        <h2>Раздел ещё не реализован</h2>
        <p>Здесь появится:</p>
        <ul>{section.planned.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </div>
  );
}
