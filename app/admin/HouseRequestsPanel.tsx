import { createAdminClient } from '@/lib/supabase/admin';
import { loadRequestTally } from '@/lib/house-requests';
import { SectionHeader } from '@/components/ui';

/** Which houses composers asked for, most wanted first. The pitch list. */
export default async function HouseRequestsPanel() {
  const tally = await loadRequestTally(createAdminClient());
  const total = tally.reduce((n, t) => n + t.count, 0);

  return (
    <section className="mb-14">
      <SectionHeader title="Houses composers want" count={tally.length} />
      {tally.length === 0 ? (
        <p className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-6 text-[14px] text-[var(--text-muted)]">
          No requests yet. Composers add them on Find houses.
        </p>
      ) : (
        <>
          <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
            {tally.map((t) => (
              <li key={t.name} className="px-4 py-3">
                <details className="group">
                  <summary className="flex items-center justify-between gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <span className="text-[14px] font-medium truncate">{t.name}</span>
                    <span className="shrink-0 text-[13px] text-[var(--text-muted)] tabular-nums">
                      {t.count} {t.count === 1 ? 'composer' : 'composers'}
                    </span>
                  </summary>
                  <p className="mt-2 text-[12px] text-[var(--text-dim)] break-words">{t.people.map((p) => p.email).join(', ')}</p>
                </details>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-[var(--text-dim)] tabular-nums">{total} requests in all. Click a house to see who asked.</p>
        </>
      )}
    </section>
  );
}
