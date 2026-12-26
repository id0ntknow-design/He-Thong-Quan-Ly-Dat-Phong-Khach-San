import type { ReactNode } from 'react';

export interface KpiItem {
  label: string;
  value: ReactNode;
  subtext?: string;
}

/** Flat, hairline-divided KPI strip for Partner operational dashboards. */
export function KpiStrip({ items }: { items: KpiItem[] }) {
  return (
    <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
          <p className="mt-1 text-xl font-bold text-ink tabular-nums">{item.value}</p>
          {item.subtext && (
            <p className="mt-0.5 text-xs text-muted-foreground">{item.subtext}</p>
          )}
        </div>
      ))}
    </div>
  );
}
