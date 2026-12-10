import { Filter, Search, X } from 'lucide-react';
import type { CircuitFilter, Filters, RankingKind, StageFilter } from '../lib/types';

interface FilterBarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  showSearch?: boolean;
  kind?: RankingKind;
}

const circuits: Array<{ value: CircuitFilter; label: string }> = [
  { value: 'merged', label: 'Merged' },
  { value: 'ONIA', label: 'ONIA' },
  { value: 'ROAI', label: 'ROAI' },
  { value: 'international', label: 'International' },
  { value: 'IOAI', label: 'IOAI' },
  { value: 'IAIO', label: 'IAIO' },
  { value: 'CEOAI', label: 'CEOAI' }
];

const stages: Array<{ value: StageFilter; label: string }> = [
  { value: 'all', label: 'All stages' },
  { value: 'national', label: 'National' },
  { value: 'lot', label: 'Lot' }
];

export function FilterBar({ filters, onChange, showSearch = true, kind = 'people' }: FilterBarProps) {
  return (
    <div className="filter-bar" aria-label="filters">
      {showSearch ? (
        <label className="field field-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">{kind === 'people' ? 'Search names or usernames' : `Search ${kind}`}</span>
          <input
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            placeholder={kind === 'people' ? 'Name or username' : `Search ${kind}`}
            type="search"
          />
        </label>
      ) : null}
      <label className="field">
        <Filter size={16} aria-hidden="true" />
        <span className="sr-only">Competition</span>
        <select
          value={filters.circuit}
          onChange={(event) => onChange({ ...filters, circuit: event.target.value as CircuitFilter })}
        >
          {circuits.map((circuit) => (
            <option key={circuit.value} value={circuit.value}>
              {circuit.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="sr-only">Stage</span>
        <select value={filters.stage} onChange={(event) => onChange({ ...filters, stage: event.target.value as StageFilter })}>
          {stages.map((stage) => (
            <option key={stage.value} value={stage.value}>
              {stage.label}
            </option>
          ))}
        </select>
      </label>
      {filters.query || filters.circuit !== 'merged' || filters.stage !== 'all' ? (
        <button type="button" className="filter-reset" onClick={() => onChange({ circuit: 'merged', stage: 'all', query: '' })}>
          <X size={14} aria-hidden="true" /> Reset filters
        </button>
      ) : null}
    </div>
  );
}
