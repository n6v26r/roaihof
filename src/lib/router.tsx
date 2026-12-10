import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent, type PropsWithChildren } from 'react';

export function usePathname(initialPath = '/'): string {
  const [path, setPath] = useState(() => browserPathname() ?? initialPath);

  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return path;
}

export function navigateTo(href: string) {
  if (typeof window === 'undefined') return;
  if (href === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
  window.history.pushState({}, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

export function AppLink({
  href,
  children,
  className,
  onClick: suppliedOnClick,
  ...props
}: PropsWithChildren<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    suppliedOnClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (props.download !== undefined || (props.target && props.target !== '_self') || href.startsWith('#')) return;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !['http:', 'https:'].includes(url.protocol)) return;
    if (url.hash && url.pathname === window.location.pathname) return;
    event.preventDefault();
    navigateTo(`${url.pathname}${url.search}${url.hash}`);
  }

  return (
    <a href={href} className={className} onClick={onClick} {...props}>
      {children}
    </a>
  );
}

function browserPathname(): string | undefined {
  return typeof window === 'undefined' ? undefined : window.location.pathname;
}
