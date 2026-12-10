import { LayoutDashboard, List, Palette, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getDesign, getServerDesign, setDesign, subscribeDesign } from '../../lib/design';

type Vote = 'up' | 'down';
type VoteResult = { available: true; vote: Vote | null; counts: { up: number; down: number } };

function validResult(value: unknown): value is VoteResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<VoteResult>;
  return result.available === true && (result.vote === null || result.vote === 'up' || result.vote === 'down')
    && !!result.counts && Number.isSafeInteger(result.counts.up) && result.counts.up >= 0
    && Number.isSafeInteger(result.counts.down) && result.counts.down >= 0;
}

export function ThemeMenu() {
  const design = useSyncExternalStore(subscribeDesign, getDesign, getServerDesign);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<VoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  async function loadVotes() {
    if (busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    setLoading(true);
    setFailed(false);
    setMessage('');
    try {
      const response = await fetch('/api/theme-vote', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      const data: unknown = await response.json();
      if (!response.ok || !validResult(data)) throw new Error('unavailable');
      setResult(data);
    } catch {
      setResult(null);
      setFailed(true);
      setMessage('Voting is temporarily unavailable.');
    } finally {
      window.clearTimeout(timeout);
      busy.current = false;
      setLoading(false);
    }
  }

  async function vote(value: Vote) {
    if (busy.current || !result || result.vote === value) return;
    busy.current = true;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    setSaving(true);
    setFailed(false);
    setMessage('Saving your vote…');
    try {
      const response = await fetch('/api/theme-vote', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vote: value })
      });
      const data: unknown = await response.json();
      if (!response.ok || !validResult(data) || data.vote !== value) throw new Error('unavailable');
      setResult(data);
      setMessage('Thanks — your vote was saved.');
    } catch {
      setFailed(true);
      setMessage('Your vote could not be saved. Please try again.');
    } finally {
      window.clearTimeout(timeout);
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="theme-menu" ref={wrapper} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
    }}>
      <button ref={trigger} className="design-toggle" type="button" aria-label="Change theme" title="Change theme"
        aria-expanded={open} aria-controls="theme-menu-panel" onClick={() => {
          setOpen(!open);
          if (!open) void loadVotes();
        }}><Palette size={18} aria-hidden="true" /></button>
      {open ? <div id="theme-menu-panel" className="theme-menu-panel">
        <fieldset className="design-options">
          <legend>Website theme</legend>
          <div className="design-options-row">
            {(['new', 'classic'] as const).map(value => (
              <label className="design-option" key={value}>
                <input type="radio" name="website-theme" value={value} checked={design === value} onChange={() => setDesign(value)} />
                {value === 'new' ? <List size={18} aria-hidden="true" /> : <LayoutDashboard size={18} aria-hidden="true" />}
                <span>{value === 'new' ? 'New' : 'Classic'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="theme-vote" role="group" aria-labelledby="theme-vote-question" aria-busy={loading || saving}>
          <p id="theme-vote-question">Do you like the new theme more?</p>
          <div className="theme-vote-actions">
            <button type="button" aria-label="Yes, I prefer New" aria-pressed={result?.vote === 'up'} disabled={loading || saving || !result} onClick={() => void vote('up')}><ThumbsUp size={18} aria-hidden="true" /><span>Yes</span></button>
            <button type="button" aria-label="No, I prefer Classic" aria-pressed={result?.vote === 'down'} disabled={loading || saving || !result} onClick={() => void vote('down')}><ThumbsDown size={18} aria-hidden="true" /><span>No</span></button>
          </div>
          <p className="theme-vote-status" role="status">{loading ? 'Loading votes…' : message || (result?.vote ? 'Your vote is saved. You can change it.' : 'One vote per browser. You can change it.')}</p>
          {failed ? <button className="theme-vote-retry" type="button" disabled={loading || saving} onClick={() => void loadVotes()}>Try again</button> : null}
        </div>
      </div> : null}
    </div>
  );
}
