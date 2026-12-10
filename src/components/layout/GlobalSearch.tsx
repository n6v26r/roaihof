import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SearchResults } from '../SearchResults';

export function GlobalSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]') || dialog.current?.open) return;
      if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
        event.preventDefault();
        dialog.current?.showModal();
        input.current?.focus();
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <>
      <button className="global-search-toggle" type="button" onClick={() => { dialog.current?.showModal(); input.current?.focus(); }} aria-label="Search site" title="Search site (/)"><Search size={18} aria-hidden="true" /><span>Search</span><kbd>/</kbd></button>
      <dialog className="search-dialog" ref={dialog} aria-label="Search the archive" onClose={() => setQuery('')} onKeyDownCapture={(event) => {
        // Search inputs otherwise consume the first Escape to clear their value.
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          dialog.current?.close();
        }
      }} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="search-dialog-body">
          <div className="search-dialog-field"><Search size={20} aria-hidden="true" /><input ref={input} type="search" aria-label="Search people, schools and counties" placeholder="Search archive" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="button" aria-label="Close search" onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button></div>
          {query.trim() ? <SearchResults query={query} onNavigate={() => dialog.current?.close()} /> : <p className="search-help">Find a person, school or county.</p>}
        </div>
      </dialog>
    </>
  );
}
