import type { Stats } from '../lib/types';
import { compactNumber } from '../lib/format';

interface StatGridProps {
  stats: Stats;
  variant?: 'entity' | 'national' | 'lot' | 'international';
  extras?: Array<{ label: string; value: string | number }>;
}

interface StatItem {
  label: string;
  value: string | number;
  medal?: 'gold' | 'silver' | 'bronze';
}

export function StatGrid({ stats, variant = 'entity', extras = [] }: StatGridProps) {
  const items = statItems(stats, variant, extras);

  return (
    <dl className="stat-grid">
      {items.map((item) => (
        <div className="stat-card" data-medal={item.medal} key={item.label}>
          <dt>{item.label}</dt>
          <dd>{typeof item.value === 'number' ? compactNumber(item.value) : item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function statItems(stats: Stats, variant: NonNullable<StatGridProps['variant']>, extras: Array<{ label: string; value: string | number }>): StatItem[] {
  const medals: StatItem[] = [
    { label: 'Aur', value: stats.gold, medal: 'gold' },
    { label: 'Argint', value: stats.silver, medal: 'silver' },
    { label: 'Bronz', value: stats.bronze, medal: 'bronze' }
  ];
  const participations = { label: 'Participări', value: stats.participations };
  if (variant === 'international') {
    return [
      ...medals,
      participations,
      ...(stats.bestPlace ? [{ label: 'Best international', value: `#${stats.bestPlace}` }] : []),
      ...extras
    ];
  }
  if (variant === 'national') {
    return [...medals, participations, ...extras];
  }
  if (variant === 'lot') {
    return [
      participations,
      ...(stats.selections ? [{ label: 'Selecții', value: stats.selections }] : []),
      ...(stats.ioaiSelections ? [{ label: 'IOAI', value: stats.ioaiSelections }] : []),
      ...(stats.iaioSelections ? [{ label: 'IAIO', value: stats.iaioSelections }] : []),
      ...(stats.ceoaiSelections ? [{ label: 'CEOAI', value: stats.ceoaiSelections }] : []),
      ...extras
    ];
  }
  return [
    ...medals,
    participations,
    ...(stats.selections ? [{ label: 'Selecții', value: stats.selections }] : []),
    ...(stats.bestPlace ? [{ label: 'Best national', value: `#${stats.bestPlace}` }] : []),
    ...extras
  ];
}
