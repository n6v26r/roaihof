import { ArrowUpRight } from 'lucide-react';
import { dataset } from '../app/data';
import { routeFor } from '../lib/format';
import { AppLink } from '../lib/router';
import { searchItems } from '../lib/stats';

export function SearchResults({ query, onNavigate }: { query: string; onNavigate?: () => void }) {
  const matches = searchItems(dataset, query);
  return (
    <div className="universal-results">
      <p className="search-feedback" role="status">{matches.length ? `${matches.length} matches` : 'No matches. Try another name or username.'}</p>
      {matches.slice(0, 30).map((item) => (
        <AppLink href={routeFor(item.kind, item.id)} className="universal-result" key={`${item.kind}-${item.id}`} onClick={onNavigate}>
          <span><strong>{item.title}</strong><small>{item.kind}{item.matchedUsername ? ` · @${item.matchedUsername.username}` : ''}{item.subtitle ? ` · ${item.subtitle}` : ''}</small></span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </AppLink>
      ))}
      {matches.length > 30 ? <p className="search-feedback">Showing the first 30. Refine your search to see more specific matches.</p> : null}
    </div>
  );
}
