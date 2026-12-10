import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { dataset } from './app/data';
import { buildIndexes } from './app/indexes';
import { parseRoute } from './app/routes';
import { ClassicContent } from './classic/ClassicContent';
import { Header } from './components/layout/Header';
import { PageTrail } from './components/layout/PageTrail';
import { usePathname } from './lib/router';
import { ContestFamilyPage } from './pages/ContestFamilyPage';
import { DashboardPage } from './pages/DashboardPage';
import { CountyPage, PersonPage, SchoolPage } from './pages/EntityPages';
import { NotFoundPage } from './pages/NotFoundPage';
import { RankingPage } from './pages/RankingPage';
import { ScoreboardPage } from './pages/ScoreboardPage';
import { SourcesPage } from './pages/SourcesPage';
import { applySeoMetadata, seoForRoute } from './lib/seo';
import { observeSystemTheme, toggleTheme } from './lib/appearance';
import { getDesign, subscribeDesign, type Design } from './lib/design';

export function App({ initialPath, initialDesign = 'new' }: { initialPath?: string; initialDesign?: Design }) {
  const pathname = usePathname(initialPath);
  const design = useSyncExternalStore(subscribeDesign, getDesign, () => initialDesign);
  const indexes = useMemo(() => buildIndexes(dataset), []);
  const route = useMemo(() => parseRoute(pathname), [pathname]);
  const seo = useMemo(() => seoForRoute(route, indexes, dataset, pathname), [indexes, pathname, route]);
  const previousPath = useRef(pathname);

  useEffect(() => {
    applySeoMetadata(seo);
  }, [seo]);

  useEffect(observeSystemTheme, []);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
      previousPath.current = pathname;
    }
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header pathname={pathname} design={design} onToggleTheme={toggleTheme} />
      <main className={design === 'classic' ? 'page-main home-layout-classic' : 'page-main'} id="main-content" tabIndex={-1}>
        {design === 'classic' ? <ClassicContent route={route} indexes={indexes} /> : <>
          <PageTrail route={route} indexes={indexes} />
          {route.name === 'home' ? <DashboardPage indexes={indexes} /> : null}
          {route.name === 'rankings' ? <RankingPage kind={route.kind} /> : null}
          {route.name === 'person' ? <PersonPage person={indexes.people.get(route.id)} indexes={indexes} /> : null}
          {route.name === 'school' ? <SchoolPage school={indexes.schools.get(route.id)} indexes={indexes} /> : null}
          {route.name === 'county' ? <CountyPage county={indexes.counties.get(route.id)} indexes={indexes} /> : null}
          {route.name === 'contest-family' ? <ContestFamilyPage family={route.family} indexes={indexes} /> : null}
          {route.name === 'scoreboard' ? <ScoreboardPage scoreboard={indexes.scoreboards.get(route.id)} indexes={indexes} /> : null}
          {route.name === 'sources' ? <SourcesPage /> : null}
          {route.name === 'not-found' ? <NotFoundPage /> : null}
        </>}
      </main>
      {route.name === 'home' ? <Footer /> : null}
    </div>
  );
}

function Footer() {
  const commit = __ROAIHOF_COMMIT__;

  return (
    <footer className="site-footer">
      <a href={commit.url} target="_blank" rel="noreferrer" title={commit.hash}>
        <span>Last commit</span>
        <code>{commit.shortHash || 'unknown'}</code>
        <strong>{commit.message || 'unknown commit'}</strong>
      </a>
    </footer>
  );
}
