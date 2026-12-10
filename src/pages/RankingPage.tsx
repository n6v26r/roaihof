import { useMemo, useState } from 'react';
import { dataset } from '../app/data';
import { FilterBar } from '../components/FilterBar';
import { RankingTable } from '../components/RankingTable';
import {
  aggregateRanking,
  defaultFilters
} from '../lib/stats';
import type { Filters, RankingKind } from '../lib/types';

export function RankingPage({ kind }: { kind: RankingKind }) {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const rows = useMemo(() => aggregateRanking(kind, dataset, filters), [kind, filters]);
  const title = kind === 'people' ? 'People ranking' : kind === 'schools' ? 'Schools ranking' : 'County ranking';

  return (
    <div className="page-stack ranking-page">
      <section className="terminal-panel route-heading ranking-heading">
        <div>
          <p className="eyebrow">Rankings</p>
          <h1>{title}</h1>
          <p className="muted-line">Medals, prizes, selections and results.</p>
        </div>
        <FilterBar filters={filters} onChange={setFilters} kind={kind} />
      </section>
      <section className="terminal-panel ranking-content">
        <p className="sr-only" role="status">{rows.length} matching {kind}.</p>
        <RankingTable rows={rows} kind={kind} />
      </section>
    </div>
  );
}
