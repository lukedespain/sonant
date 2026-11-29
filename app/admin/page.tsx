import { requireSiteAdmin } from '@/lib/admin';
import SubmissionsTab from './SubmissionsTab';
import BriefsTab from './BriefsTab';
import PeopleTab from './PeopleTab';
import HouseDigestTab from './HouseDigestTab';
import HouseRequestsPanel from './HouseRequestsPanel';
import ScoutTab from './ScoutTab';
import { readPicks } from '@/lib/house-picks';
import { CATALOG_PARTNER_LIST } from '@/lib/partners';
import UsageMeters from './UsageMeters';
import RosterView from './RosterView';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadRoster } from '@/lib/roster';
import { AppHeader, AppPage, SectionHeader, StatusPill } from '@/components/ui';
import Link from 'next/link';
import { loadProjects } from '@/lib/projects';

async function RecentProjects() {
  const projects = (await loadProjects(createAdminClient())).slice(0, 8);
  if (projects.length === 0) return null;
  return (
    <section className="mt-14">
      <SectionHeader
        title="Projects"
        count={projects.length}
        actions={
          <Link href="/projects" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            All projects →
          </Link>
        }
      />
      <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
        {projects.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="row-hover flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[14px] font-medium truncate">{p.title}</span>
                <span className="block text-[12px] text-[var(--text-dim)] truncate">
                  {[p.client, `${p.invites.length} invited`, p.deadline ? `Due ${p.deadline}` : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              {p.closed ? <StatusPill tone="muted">Closed</StatusPill> : p.invites.length === 0 ? <StatusPill tone="warning">Invite composers</StatusPill> : <StatusPill tone="signal">Open</StatusPill>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const HEADERS = {
  submissions: {
    title: 'Review queue',
    description: 'House submissions waiting on a decision.',
  },
  roster: {
    title: 'Composer roster',
    description: 'Who to call for what.',
  },
  briefs: {
    title: 'New catalog request',
    description: 'Posts to the Briefs page for every composer.',
  },
  projects: {
    title: 'New paid brief',
    description: 'A private client brief, sent only to composers you invite.',
  },
  people: { title: 'People', description: 'Everyone with an account, newest first.' },
  scout: { title: 'Scout', description: 'Tracks composers said we can pitch. Send one to a house when it fits.' },
  houses: { title: 'Houses', description: 'Houses composers are asking for, and curated notes to send a house.' },
} as const;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; queue?: string; kind?: string }>;
}) {
  await requireSiteAdmin();
  const { tab, queue, kind } = await searchParams;
  const active: keyof typeof HEADERS =
    tab === 'briefs' || tab === 'projects' || tab === 'people' || tab === 'houses' || tab === 'roster' || tab === 'scout' ? tab : 'submissions';
  void queue;
  void kind;
  const header = HEADERS[active];

  return (
    <AppPage width={active === 'briefs' || active === 'houses' || active === 'projects' ? 'narrow' : 'wide'}>
      <AppHeader eyebrow="Admin" title={header.title} description={header.description} />

      {active === 'roster' ? (
        <RosterView composers={await loadRoster(createAdminClient())} />
      ) : active === 'briefs' ? (
        <BriefsTab kind="catalog" />
      ) : active === 'projects' ? (
        <>
          <BriefsTab kind="client" />
          <RecentProjects />
        </>
      ) : active === 'houses' ? (
        <>
          <HouseRequestsPanel />
          <HouseDigestTab
            picks={Object.fromEntries(
              await Promise.all(
                CATALOG_PARTNER_LIST.map(async (p) => [p.id, (await readPicks(createAdminClient(), p.id)).map((x) => x.line)] as const),
              ),
            )}
          />
        </>
      ) : active === 'scout' ? (
        <ScoutTab />
      ) : active === 'people' ? (
        <PeopleTab />
      ) : (
        <SubmissionsTab queue="catalog" />
      )}

      <UsageMeters />
    </AppPage>
  );
}
