import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { FUNNEL_STEPS, loadFunnel, type StepKey } from '@/lib/signup-funnel';
import { StatusPill, type Tone } from '@/components/ui';

const PERIODS = [
  { id: '30', label: 'Last 30 days', days: 30 },
  { id: '90', label: 'Last 90 days', days: 90 },
  { id: 'all', label: 'All time', days: null },
] as const;

const STEP_LABEL = Object.fromEntries(FUNNEL_STEPS.map((s) => [s.key, s.label])) as Record<StepKey, string>;
const STEP_TONE: Partial<Record<StepKey, Tone>> = { accepted: 'positive', submitted: 'info', signedUp: 'muted' };

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Never';

/** Where new composers get to, and where they stop. Admin only. */
export default async function SignupsTab({ since, from }: { since?: string; from?: string }) {
  const period = PERIODS.find((p) => p.id === since) ?? PERIODS[2];
  const source = from && /^[a-z0-9-]{2,24}$/.test(from) ? from : null;
  const { people, counts, cameBack, sources } = await loadFunnel(createAdminClient(), period.days, source);
  const href = (s: string | null, f: string | null) => `/admin?tab=signups&since=${s}${f ? `&from=${f}` : ''}`;
  const total = counts.signedUp;

  return (
    <div className="flex flex-col gap-10">
      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Link
            key={p.id}
            href={href(p.id, source)}
            aria-current={p.id === period.id ? 'page' : undefined}
            className={`h-9 px-4 inline-flex items-center rounded-full text-[13px] border transition-colors ${
              p.id === period.id
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium'
                : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
            }`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {sources.some((s) => s.id !== 'none') && (
        <nav aria-label="Where they came from" className="-mt-6 flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-[var(--text-dim)] mr-1">From</span>
          {[{ id: null as string | null, label: 'Everywhere', count: sources.reduce((n, s) => n + s.count, 0) }, ...sources.map((s) => ({ id: s.id as string | null, label: s.id === 'none' ? 'No link' : `?from=${s.id}`, count: s.count }))].map((s) => (
            <Link
              key={s.id ?? 'all'}
              href={href(period.id, s.id)}
              aria-current={s.id === source ? 'page' : undefined}
              className={`h-9 px-4 inline-flex items-center rounded-full text-[13px] border transition-colors ${
              s.id === source
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium'
                : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
            }`}
            >
              {s.label} <span className="ml-1.5 tabular-nums opacity-60">{s.count}</span>
            </Link>
          ))}
        </nav>
      )}

      {total === 0 ? (
        <p className="text-[14px] text-[var(--text-muted)]">Nobody signed up in this period.</p>
      ) : (
        <>
          <section aria-label="Steps">
            <ol className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
              {FUNNEL_STEPS.map((s, i) => {
                const n = counts[s.key];
                const prev = i > 0 ? counts[FUNNEL_STEPS[i - 1].key] : null;
                const lost = prev !== null ? Math.max(0, prev - n) : 0;
                return (
                  <li key={s.key} className="px-5 py-4 md:px-6 grid gap-2 md:grid-cols-[220px_1fr_120px] md:items-center md:gap-6">
                    <div>
                      <p className="text-[14px] font-medium">{s.label}</p>
                      <p className="text-[12px] text-[var(--text-dim)]">{s.hint}</p>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--accent-soft)] overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.max(pct(n, total), n > 0 ? 1.5 : 0)}%` }} />
                    </div>
                    <div className="flex items-baseline gap-3 md:justify-end tabular-nums">
                      <span className="text-[18px] font-semibold">{n}</span>
                      <span className="text-[13px] text-[var(--text-muted)]">{pct(n, total)}%</span>
                      {lost > 0 && <span className="text-[12px] text-[var(--text-dim)]">−{lost}</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-[13px] text-[var(--text-muted)]">
              Percentages are of everyone who signed up. −N is how many fewer reached a step than the one before; people can skip steps, so read it as a rough guide.{' '}
              <span className="text-[var(--text-primary)]">
                {cameBack} of {total}
              </span>{' '}
              came back on a later day. Sonant admins and house staff are left out.
            </p>
          </section>

          <section aria-label="People">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-3">
              Newest first <span className="text-[var(--text-dim)] font-normal">· {people.length}</span>
            </h2>
            <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
              {people.slice(0, 100).map((p) => (
                <li key={p.id} className="px-5 py-3.5 md:px-6 grid gap-1.5 md:grid-cols-[1fr_150px_190px_130px] md:items-center md:gap-6">
                  <div className="min-w-0">
                    <p className="text-[14px] truncate">{p.name || p.email}</p>
                    {p.name && <p className="text-[12px] text-[var(--text-dim)] truncate">{p.email}</p>}
                  </div>
                  <p className="text-[13px] text-[var(--text-muted)] tabular-nums">
                    Joined {day(p.joinedAt)}
                    {p.source && <span className="block text-[12px] text-[var(--text-dim)]">from {p.source}</span>}
                  </p>
                  <div>
                    <StatusPill tone={STEP_TONE[p.furthest] ?? 'neutral'}>{STEP_LABEL[p.furthest]}</StatusPill>
                  </div>
                  <p className="text-[13px] text-[var(--text-dim)] tabular-nums">Seen {day(p.lastSeenAt)}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
