import type { Metadata } from 'next';
import { createAdminClient } from '@/lib/supabase/admin';
import { readSplits, STATUS_LABEL, formatIsrc } from '@/lib/splits';
import { AppPage, StatusPill, card } from '@/components/ui';
import SplitAnswer from './SplitAnswer';

export const metadata: Metadata = { title: 'Confirm your split', robots: { index: false, follow: false } };

/** Where a co-writer lands from the email: the whole split, their row, and confirm or flag. */
export default async function SplitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const splits = t ? await readSplits(createAdminClient(), id) : null;
  const me = splits?.writers.find((w) => !w.you && w.token === t);

  if (!splits || !me) {
    return (
      <AppPage width="narrow">
        <div className={`${card} mt-10 px-6 py-14 text-center`}>
          <h1 className="text-[24px] font-semibold tracking-[-0.03em]">This link is not valid any more</h1>
          <p className="mt-3 text-[15px] text-[var(--text-muted)]">Ask the composer who listed you to check the email address, or write to luke@sonant.ac.</p>
        </div>
      </AppPage>
    );
  }

  const composer = splits.writers.find((w) => w.you);
  return (
    <AppPage width="narrow">
      <div className="max-w-[620px] mx-auto">
        <p className="text-[13px] text-[var(--text-muted)]">Writer split · {splits.houseName}</p>
        <h1 className="mt-1 text-[28px] md:text-[34px] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">{splits.trackTitle}</h1>
        <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed">
          {composer?.name ?? 'A composer'} signed this track to {splits.houseName} and listed you as a co-writer. Check the split below.
        </p>

        <div className={`${card} mt-8 overflow-hidden`}>
          <ul className="divide-y divide-[var(--border-base)]">
            {splits.writers.map((w) => (
              <li key={w.id} className={`flex items-center justify-between gap-4 px-5 py-3.5 ${w.id === me.id ? 'bg-[var(--signal-soft)]' : ''}`}>
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium truncate">
                    {w.name}
                    {w.id === me.id ? ' (you)' : ''}
                  </span>
                  <span className="block text-[12px] text-[var(--text-dim)]">
                    {[w.pro, w.ipi ? `IPI ${w.ipi}` : null].filter(Boolean).join(' · ') || 'No PRO listed'}
                  </span>
                </span>
                <span className="flex items-center gap-3 shrink-0">
                  {!w.you && w.id !== me.id && <StatusPill tone={w.status === 'confirmed' ? 'positive' : w.status === 'disputed' ? 'warning' : 'muted'}>{STATUS_LABEL[w.status]}</StatusPill>}
                  <span className="text-[16px] font-semibold tabular-nums">{w.share}%</span>
                </span>
              </li>
            ))}
          </ul>
          {(splits.isrc || splits.iswc) && (
            <p className="px-5 py-3 border-t border-[var(--border-base)] text-[12px] text-[var(--text-dim)]">
              {[splits.isrc ? `ISRC ${formatIsrc(splits.isrc)}` : null, splits.iswc ? `ISWC ${splits.iswc}` : null].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <p className="mt-3 text-[12px] text-[var(--text-dim)]">Shares are of the writer share for this composition.</p>

        <div className="mt-8">
          <SplitAnswer submissionId={id} token={t!} status={me.status} share={me.share} pro={me.pro} ipi={me.ipi} />
        </div>
      </div>
    </AppPage>
  );
}
