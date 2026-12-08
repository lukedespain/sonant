import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import BriefArt from '@/components/BriefArt';
import HouseStarButton from '@/components/HouseStarButton';
import { StatusPill } from '@/components/ui';
import { IconWaveform } from '@/components/shell/icons';
import type { BriefCard } from '@/components/BriefGrid';

type Counts = { total: number; toReview: number };

function day(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function Row({ brief, counts, showHouse }: { brief: BriefCard; counts: Counts; showHouse: boolean }) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)_auto] md:grid-cols-[96px_minmax(0,1fr)_auto_auto] gap-4 md:gap-6 items-center rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-3 md:p-4 transition-colors hover:border-[var(--border-hover)]">
      <Link href={`/briefs/${brief.id}`} className="relative block aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)]" tabIndex={-1} aria-hidden="true">
        <BriefArt seed={brief.id} text={brief.artText} genres={brief.genres} moods={brief.moods} closed={brief.closed} />
      </Link>
      <Link href={`/briefs/${brief.id}`} className="min-w-0 group">
        <span className="flex items-center gap-2 flex-wrap">
          <span className="text-[17px] font-semibold tracking-[-0.02em] truncate group-hover:underline underline-offset-4">{brief.title}</span>
          {brief.houseFeatured && <span className="text-[12px] text-[var(--signal)] font-medium">Featured</span>}
        </span>
        <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] truncate">
          {[showHouse ? brief.house : null, `Posted ${day(brief.createdAt)}`].filter(Boolean).join(' · ')}
        </span>
        <span className="mt-2 flex md:hidden items-center gap-2 flex-wrap">
          <State brief={brief} counts={counts} />
        </span>
      </Link>
      <span className="hidden md:flex items-center gap-3 shrink-0">
        <State brief={brief} counts={counts} />
      </span>
      <HouseStarButton briefId={brief.id} featured={!!brief.houseFeatured} />
    </div>
  );
}

function State({ brief, counts }: { brief: BriefCard; counts: Counts }) {
  return (
    <>
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-dim)] tabular-nums">
        <IconWaveform size={12} />
        {counts.total} {counts.total === 1 ? 'track' : 'tracks'}
        {counts.toReview > 0 && <span className="text-[var(--signal)]"> · {counts.toReview} to review</span>}
      </span>
      {brief.closed ? <StatusPill tone="muted">Closed</StatusPill> : <StatusPill tone="live">Open</StatusPill>}
    </>
  );
}

/**
 * Every library request a house has posted, newest first, with how many tracks
 * came in. The star picks the one that leads the house's page.
 */
export default async function LibraryBriefsList({ houseName = null }: { houseName?: string | null }) {
  const admin = createAdminClient();
  const all = (await loadCatalogueBriefs(admin)).filter((b) => !houseName || b.house === houseName);
  const briefs = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ids = briefs.map((b) => b.id);
  const { data } = ids.length ? await admin.from('submissions').select('brief_id, status').in('brief_id', ids) : { data: [] };
  const counts = new Map<string, Counts>();
  for (const row of (data ?? []) as { brief_id: string; status: string }[]) {
    const c = counts.get(row.brief_id) ?? { total: 0, toReview: 0 };
    c.total += 1;
    if (row.status === 'received') c.toReview += 1;
    counts.set(row.brief_id, c);
  }

  if (briefs.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-16 text-center">
        <p className="text-[17px] font-semibold tracking-[-0.015em]">No library requests yet</p>
        <p className="mt-2 text-[14px] text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
          Post what your catalog wants more of. It shows on your house page and to every composer on Sonant.
        </p>
      </div>
    );
  }

  const open = briefs.filter((b) => !b.closed);
  const closed = briefs.filter((b) => b.closed);
  const none = { total: 0, toReview: 0 };
  return (
    <div className="flex flex-col gap-10">
      {open.length > 0 && (
        <section className="flex flex-col gap-2.5">
          {open.map((b) => (
            <Row key={b.id} brief={b} counts={counts.get(b.id) ?? none} showHouse={!houseName} />
          ))}
        </section>
      )}
      {closed.length > 0 && (
        <section>
          <h2 className="text-[14px] text-[var(--text-muted)] mb-3">Closed</h2>
          <div className="flex flex-col gap-2.5 opacity-80">
            {closed.map((b) => (
              <Row key={b.id} brief={b} counts={counts.get(b.id) ?? none} showHouse={!houseName} />
            ))}
          </div>
        </section>
      )}
      <p className="text-[13px] text-[var(--text-dim)]">The starred brief leads the house page. One per house.</p>
    </div>
  );
}
