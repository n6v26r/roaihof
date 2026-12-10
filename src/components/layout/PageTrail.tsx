import { ArrowLeft } from 'lucide-react';
import type { Route } from '../../app/routes';
import type { Indexes } from '../../app/indexes';
import { AppLink } from '../../lib/router';

export function PageTrail({ route, indexes }: { route: Route; indexes: Indexes }) {
  let parent: { href: string; label: string } | undefined;
  if (route.name === 'person') parent = { href: '/rankings/people', label: 'People' };
  if (route.name === 'school') parent = { href: '/rankings/schools', label: 'Schools' };
  if (route.name === 'county') parent = { href: '/rankings/counties', label: 'Counties' };
  if (route.name === 'contest-family') parent = { href: '/', label: 'Contests' };
  if (route.name === 'scoreboard') {
    const family = indexes.scoreboards.get(route.id)?.family;
    if (family) parent = { href: `/contests/${family.toLowerCase()}`, label: family };
  }
  if (!parent) return null;
  return (
    <nav className="page-trail" aria-label="Parent page">
      <AppLink href={parent.href}><ArrowLeft size={14} aria-hidden="true" /><span>{parent.label}</span></AppLink>
    </nav>
  );
}
