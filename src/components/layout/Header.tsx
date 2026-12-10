import {
  Database,
  Home,
  MapPinned,
  Moon,
  School2,
  Sun,
  Users
} from 'lucide-react';
import { AppLink } from '../../lib/router';
import { GlobalSearch } from './GlobalSearch';
import { ThemeMenu } from './ThemeMenu';
import type { Design } from '../../lib/design';

export function Header({ pathname, onToggleTheme, design = 'new' }: { pathname: string; onToggleTheme: () => void; design?: Design }) {
  const links = [
    { href: '/', label: design === 'classic' ? 'Dashboard' : 'Home', icon: Home },
    { href: '/rankings/people', label: 'People', icon: Users },
    { href: '/rankings/schools', label: 'Schools', icon: School2 },
    { href: '/rankings/counties', label: 'Counties', icon: MapPinned },
    { href: '/sources', label: 'Sources', icon: Database }
  ];

  return (
    <header className="site-header">
      <div className="brand-row">
        <AppLink href="/" className="brand-mark" aria-label="ROAIHOF dashboard">
          <span className="brand-wordmark">roaihof<span className="brand-period">.</span></span>
          <span className="classic-brand" aria-hidden="true"><span className="brand-glyph">AI</span><span className="classic-brand-copy"><strong>ROAIHOF</strong><small>Romanian AI Hall Of Fame</small></span></span>
        </AppLink>
        <div className="header-actions">
          {design === 'new' ? <GlobalSearch /> : null}
          <ThemeMenu />
          <button type="button" className="theme-toggle" onClick={onToggleTheme} title={design === 'classic' ? 'Switch light / dark' : 'Switch Mocha / Latte'} aria-label={design === 'classic' ? 'Switch light / dark' : 'Switch Mocha / Latte'}>
            <Sun size={16} className="theme-toggle-sun" aria-hidden="true" />
            <Moon size={16} className="theme-toggle-moon" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav className="site-nav" aria-label="primary">
        {links.map((link) => {
          const Icon = link.icon;
          const entityPath = link.href.replace('/rankings/', '/');
          const active = link.href === '/'
            ? pathname === '/'
            : pathname.startsWith(link.href) || (design === 'new' && link.href.startsWith('/rankings/') && pathname.startsWith(`${entityPath}/`));
          return (
            <AppLink
              href={link.href}
              className={active ? 'nav-link active' : 'nav-link'}
              key={link.href}
              title={link.label}
              aria-label={link.label}
              aria-current={active ? (pathname === link.href ? 'page' : 'location') : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              <span className="nav-label">{link.label}</span>
            </AppLink>
          );
        })}
      </nav>
    </header>
  );
}
