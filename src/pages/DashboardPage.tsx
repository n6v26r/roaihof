import { dataset } from '../app/data';
import type { Indexes } from '../app/indexes';
import { yearLabel } from '../features/scoreboards/scoreboards';
import { LedgerHome } from '../components/home/LedgerHome';

export function DashboardPage({ indexes }: { indexes: Indexes }) {
  return (
    <div className="dashboard-page">
      <header className="home-masthead"><p className="home-years">{yearLabel(dataset.summary.years)}</p><h1>Romanian AI Hall Of Fame</h1></header>
      <div className="home-layout-new"><LedgerHome indexes={indexes} /></div>
    </div>
  );
}
