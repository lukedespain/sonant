'use client';

import { PLANS, POSTING_HOUSES } from '@/lib/houses';

/** Which house a new request or paid brief is for, with the plan it is on. */
export default function HousePicker({
  value,
  onChange,
  kind,
  className,
}: {
  value: string;
  onChange: (catalogId: string) => void;
  kind: 'catalog' | 'client';
  className: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label="House">
      {POSTING_HOUSES.map((h) => {
        const plan = PLANS[h.plan];
        const blocked = kind === 'client' && !plan.paidBriefs;
        return (
          <option key={h.slug} value={h.partnerId!} disabled={blocked}>
            {h.name} · {plan.label}
            {blocked ? ' (no client projects)' : plan.maxRequests ? ` (up to ${plan.maxRequests} requests)` : ''}
          </option>
        );
      })}
    </select>
  );
}
