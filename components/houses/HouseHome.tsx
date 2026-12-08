import Link from 'next/link';
import type { House } from '@/lib/houses';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadHouseProgress } from '@/lib/house-progress';
import BriefGrid from '@/components/BriefGrid';
import FlowSteps from '@/components/FlowSteps';
import { AppPage, StatusPill, btn } from '@/components/ui';
import { IconArrowUpRight, IconInbox, IconPen } from '@/components/shell/icons';

/** The homepage for a house's own team: what to set up, and what is waiting on them. */
export default async function HouseHome({ house }: { house: House }) {
  const progress = await loadHouseProgress(createAdminClient(), house);
  const steps = [
    {
      title: 'Set up your house profile',
      body: 'A short line, a few sentences about you, and your website. This is what composers see.',
      flow: 'house',
      href: '/admin?tab=profile',
      done: progress.profileDone,
    },
    {
      title: 'Post your first library request',
      body: 'Tell composers what your catalog wants more of. Every composer on Sonant can answer it.',
      flow: 'requests',
      href: '/admin?tab=briefs&new=1',
      done: progress.requests.length > 0,
    },
    {
      title: 'Start your first client project',
      body: 'A private brief for a real client, sent only to the composers you invite.',
      flow: 'projects',
      href: '/admin?tab=projects',
      done: progress.projects.length > 0,
    },
    {
      title: 'Review your first submission',
      body: 'Accept it or pass. Either way, the composer hears back.',
      flow: 'queue',
      href: '/admin',
      done: progress.reviewed > 0,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const openRequests = progress.requests.filter((b) => !b.closed);
  const openProjects = progress.projects.filter((p) => !p.closed);

  return (
    <AppPage>
      <section className="max-w-3xl pt-2 md:pt-6">
        <p className="text-[13px] font-medium text-[var(--signal)]">{house.name}</p>
        <h1 className="mt-4 text-[36px] md:text-[52px] font-semibold tracking-[-0.04em] leading-[1.04] text-balance">
          {progress.waiting > 0
            ? `${progress.waiting} ${progress.waiting === 1 ? 'track is' : 'tracks are'} waiting for you.`
            : 'Get music written to your briefs.'}
        </h1>
        <p className="mt-5 text-[17px] text-[var(--text-muted)] leading-relaxed">
          Post what your catalog needs, hear from composers who practice writing to spec, and keep the tracks you want.
        </p>
        <div className="mt-8 flex flex-wrap gap-2">
          {progress.waiting > 0 ? (
            <Link href="/admin" className={btn('primary', 'lg')}>
              <IconInbox size={15} /> Open submissions
            </Link>
          ) : (
            <Link href="/admin?tab=briefs&new=1" className={btn('primary', 'lg')}>
              <IconPen size={15} /> New library request
            </Link>
          )}
          <Link href={`/${house.slug}`} className={btn('secondary', 'lg')}>
            See your house page <IconArrowUpRight size={14} />
          </Link>
        </div>
      </section>

      {progress.needsLink > 0 && (
        <Link
          href="/admin"
          className="mt-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-5 py-4 hover:border-[var(--signal)] transition-colors"
        >
          <span>
            <span className="block text-[15px] font-medium">
              {progress.needsLink} accepted {progress.needsLink === 1 ? 'track needs' : 'tracks need'} a catalog link
            </span>
            <span className="block mt-0.5 text-[13px] text-[var(--text-muted)]">
              Paste the link once each one is up in your catalog. The composer gets to hear it there.
            </span>
          </span>
          <span className="text-[14px] text-[var(--signal)] shrink-0">Add links →</span>
        </Link>
      )}

      <section className="mt-14">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Getting started</h2>
          <span className="text-[13px] text-[var(--text-muted)] tabular-nums">
            {doneCount === steps.length ? 'All done' : `${doneCount} of ${steps.length} done`}
          </span>
        </div>
        <FlowSteps steps={steps} checklist />
      </section>

      <section className="mt-14">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Open library requests</h2>
          <Link href="/admin?tab=briefs" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
            All library requests →
          </Link>
        </div>
        {openRequests.length > 0 ? (
          <BriefGrid briefs={openRequests.slice(0, 3)} showTabs={false} />
        ) : (
          <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-5 py-6 text-[14px] text-[var(--text-muted)]">
            No open requests. Post one and composers start writing to it the same day.
          </p>
        )}
      </section>

      {openProjects.length > 0 && (
        <section className="mt-14">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Client projects</h2>
            <Link href="/projects" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              All client projects →
            </Link>
          </div>
          <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
            {openProjects.slice(0, 5).map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="row-hover flex items-center justify-between gap-4 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium truncate">{p.title}</span>
                    <span className="block text-[12px] text-[var(--text-dim)] truncate">
                      {[p.client, `${p.invites.length} invited`, p.deadline ? `Due ${p.deadline}` : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {p.invites.length === 0 ? <StatusPill tone="warning">Invite composers</StatusPill> : <StatusPill tone="live">Open</StatusPill>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-14 pt-6 border-t border-[var(--border-base)] text-[13px] text-[var(--text-muted)]">
        Questions? Write to{' '}
        <a href="mailto:hello@sonant.ac" className="text-[var(--text-primary)] hover:text-[var(--signal)]">
          hello@sonant.ac
        </a>
        .
      </footer>
    </AppPage>
  );
}
