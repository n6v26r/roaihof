import type { Indexes } from '../app/indexes';
import type { Route } from '../app/routes';
import { ContestFamilyPage } from './pages/ContestFamilyPage';
import { DashboardPage } from './pages/DashboardPage';
import { CountyPage, PersonPage, SchoolPage } from './pages/EntityPages';
import { NotFoundPage } from './pages/NotFoundPage';
import { RankingPage } from './pages/RankingPage';
import { ScoreboardPage } from './pages/ScoreboardPage';
import { SourcesPage } from './pages/SourcesPage';

/** Original f6ba424 presentation; all routes use the live shared data and indexes. */
export function ClassicContent({ route, indexes }: { route: Route; indexes: Indexes }) {
  switch (route.name) {
    case 'home': return <DashboardPage indexes={indexes} />;
    case 'rankings': return <RankingPage kind={route.kind} />;
    case 'person': return <PersonPage person={indexes.people.get(route.id)} indexes={indexes} />;
    case 'school': return <SchoolPage school={indexes.schools.get(route.id)} indexes={indexes} />;
    case 'county': return <CountyPage county={indexes.counties.get(route.id)} indexes={indexes} />;
    case 'contest-family': return <ContestFamilyPage family={route.family} indexes={indexes} />;
    case 'scoreboard': return <ScoreboardPage scoreboard={indexes.scoreboards.get(route.id)} indexes={indexes} />;
    case 'sources': return <SourcesPage />;
    case 'not-found': return <NotFoundPage />;
  }
}
