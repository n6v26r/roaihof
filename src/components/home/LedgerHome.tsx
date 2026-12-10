import { ArrowRight, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { dataset } from '../../app/data';
import type { Indexes } from '../../app/indexes';
import { familyCards } from '../../features/scoreboards/scoreboards';
import { AppLink } from '../../lib/router';
import { aggregateRanking, defaultFilters } from '../../lib/stats';
import { SearchResults } from '../SearchResults';

export function LedgerHome({ indexes }: { indexes: Indexes }) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const families = useMemo(() => familyCards(indexes.scoreboards), [indexes.scoreboards]);
  const counts = useMemo(() => ({
    people: aggregateRanking('people', dataset, defaultFilters).length,
    schools: aggregateRanking('schools', dataset, defaultFilters).length,
    counties: aggregateRanking('counties', dataset, defaultFilters).length
  }), []);
  return (
    <div className="ledger-home">
      <div className="directory-search"><Search size={22} aria-hidden="true" /><input ref={search} type="search" aria-label="Search people, schools and counties" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find people or places" />{query ? <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); search.current?.focus(); }}><X size={18} aria-hidden="true" /></button> : <kbd>/</kbd>}</div>
      {query.trim() ? <SearchResults query={query} /> : (
        <div className="directory-layout">
          <section className="directory-entities" aria-labelledby="directory-title"><h2 id="directory-title">Browse the rankings</h2>
            {(['people', 'schools', 'counties'] as const).map(kind => <AppLink href={`/rankings/${kind}`} className="directory-entry" key={kind}><strong>{kind[0].toUpperCase() + kind.slice(1)}</strong><span className="directory-count">{counts[kind]}</span><ArrowRight size={20} aria-hidden="true" /></AppLink>)}
          </section>
          <section className="directory-competitions" aria-labelledby="competition-title"><h2 id="competition-title">Competitions</h2>{families.map(family => <AppLink href={`/contests/${family.slug}`} className="directory-competition" key={family.slug}><strong>{family.name}</strong><span>{family.yearLabel}</span><ArrowRight size={16} aria-hidden="true" /></AppLink>)}</section>
        </div>
      )}
    </div>
  );
}
