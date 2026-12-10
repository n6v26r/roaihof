import type { LucideIcon } from 'lucide-react';
import { compactNumber } from '../lib/format';
import { AppLink } from '../lib/router';

export function SummaryCard({ label, value, icon: Icon, href }: { label: string; value: number; icon: LucideIcon; href: string }) {
  return (
    <AppLink href={href} className="summary-card">
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
      <strong>{compactNumber(value)}</strong>
    </AppLink>
  );
}
