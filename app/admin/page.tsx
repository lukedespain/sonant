import { redirect } from 'next/navigation';
import { isSiteAdmin } from '@/lib/admin';
import { createClient } from '@/lib/supabase/server';
import { staffHouseFor } from '@/lib/house-staff';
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
import { loadRoster, type RosterComposer } from '@/lib/roster';
import { AppHeader, AppPage, SectionHeader, StatusPill } from '@/components/ui';
import Link from 'next/link';
import { loadProjects } from '@/lib/projects';
import { BLURB_MAX, HOUSES, PLANS, type House } from '@/lib/houses';
import { ndaFileUrl, readHouseNda, standardNda } from '@/lib/nda';
import HouseNdaCard from '@/components/houses/HouseNdaCard';
import { readHouseProfile, applyProfile } from '@/lib/house-profile';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import HouseProfileForm from './HouseProfileForm';

/** House staff see only composers their own catalog accepted. */
function rosterFor(composers: RosterComposer[], houseName: string | null) {
  if (!houseName) return composers;
  return composers
    .map((c) => {
      const tracks = c.tracks.filter((t) => t.catalogName === houseName);
      // Roster notes are the Sonant team's own, so they stay out of a house's view.
      return { ...c, tracks, note: '', outsidePlacements: 0, placed: tracks.length > 0 };
    })
    .filter((c) => c.tracks.length > 0);
}

async function RecentProjects({ houseSlug = null }: { houseSlug?: string | null }) {
  const projects = (await loadProjects(createAdminClient())).filter((p) => !houseSlug || p.houseSlug === houseSlug).slice(0, 8);
  if (projects.length === 0) return null;
  return (
    <section className="mt-14">
      <SectionHeader
        title="Custom briefs"
        count={projects.length}
        actions={
          <Link href="/projects" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            All custom briefs →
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

/** A house's own library briefs, under the form for a new one. */
async function HouseRequests({ house }: { house: House }) {
  const requests = (await loadCatalogueBriefs(createAdminClient())).filter((b) => b.house === house.name);
  return (
    <section className="mt-14">
      <SectionHeader title="Your requests" count={requests.length} />
      {requests.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-[14px] text-[var(--text-muted)]">
          Nothing posted yet. Your first request shows on your house page and on the Briefs page for every composer.
        </p>
      ) : (
        <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
          {requests.map((b) => (
            <li key={b.id}>
              <Link href={`/briefs/${b.id}`} className="row-hover flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0 text-[14px] font-medium truncate">{b.title}</span>
                {b.closed ? <StatusPill tone="muted">Closed</StatusPill> : <StatusPill tone="signal">Open</StatusPill>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The NDA each house asks composers to sign before its custom briefs open. */
async function HouseNdaSection({ houses }: { houses: House[] }) {
  const admin = createAdminClient();
  const cards = await Promise.all(
    houses.map(async (house) => {
      const setting = await readHouseNda(admin, house.slug);
      const file = setting.mode === 'custom' && setting.path ? { fileName: setting.fileName ?? 'NDA.pdf', url: await ndaFileUrl(admin, setting.path) } : null;
      return (
        <HouseNdaCard
          key={house.slug}
          slug={house.slug}
          houseName={house.name}
          mode={setting.mode}
          file={file}
          standard={{ kind: 'standard', ...standardNda(house.name) }}
        />
      );
    }),
  );
  return <>{cards}</>;
}

async function HouseProfileTab({ house }: { house: House }) {
  const shown = applyProfile(house, await readHouseProfile(createAdminClient(), house.slug));
  return (
    <HouseProfileForm
      slug={house.slug}
      name={house.name}
      blurbMax={BLURB_MAX}
      initial={{
        blurb: shown.blurb,
        about: shown.about,
        site: shown.site ?? '',
        where: shown.where,
        focus: shown.focus,
        replyDays: shown.replyDays ? String(shown.replyDays) : '',
      }}
    />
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
    title: 'New library brief',
    description: 'Posts to the Briefs page for every composer.',
  },
  projects: {
    title: 'New custom brief',
    description: 'A private client brief, sent only to composers you invite.',
  },
  people: { title: 'People', description: 'Everyone with an account, newest first.' },
  scout: { title: 'Scout', description: 'Tracks composers asked Sonant to scout. Send one to a house when it fits.' },
  houses: { title: 'Houses', description: 'Houses composers are asking for, and curated notes to send a house.' },
  profile: { title: 'House profile', description: 'What composers see on your house page and card.' },
} as const;

/** House staff see their own words for the same tabs. */
const STAFF_HEADERS: Partial<Record<keyof typeof HEADERS, { title: string; description: string }>> = {
  briefs: { title: 'Library briefs', description: 'Post what your catalog wants more of. Every composer on Sonant sees it.' },
  roster: { title: 'Composer roster', description: 'Composers whose tracks you accepted.' },
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; queue?: string; kind?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // House staff get their own house's queue, roster, requests, and projects. Nothing Sonant-wide.
  const staffHouse = isSiteAdmin(user) ? null : staffHouseFor(user);
  if (!isSiteAdmin(user) && !staffHouse) redirect('/');
  const partnerId = staffHouse?.partnerId ?? null;

  const { tab, queue, kind } = await searchParams;
  const allowed: (keyof typeof HEADERS)[] = staffHouse
    ? ['submissions', 'roster', 'briefs', 'projects', 'profile']
    : ['submissions', 'roster', 'briefs', 'projects', 'people', 'houses', 'scout'];
  const active: keyof typeof HEADERS = allowed.includes(tab as keyof typeof HEADERS) ? (tab as keyof typeof HEADERS) : 'submissions';
  void queue;
  void kind;
  const header = (staffHouse && STAFF_HEADERS[active]) || HEADERS[active];

  return (
    <AppPage width={active === 'briefs' || active === 'houses' || active === 'projects' || active === 'profile' ? 'narrow' : 'wide'}>
      <AppHeader eyebrow={staffHouse ? staffHouse.name : 'Admin'} title={header.title} description={header.description} />

      {active === 'roster' ? (
        <RosterView composers={rosterFor(await loadRoster(createAdminClient()), staffHouse?.name ?? null)} />
      ) : active === 'briefs' ? (
        <>
          <BriefsTab kind="catalog" lockedHouse={partnerId} />
          {staffHouse && <HouseRequests house={staffHouse} />}
        </>
      ) : active === 'profile' && staffHouse ? (
        <HouseProfileTab house={staffHouse} />
      ) : active === 'projects' ? (
        <>
          <BriefsTab kind="client" lockedHouse={partnerId} />
          <RecentProjects houseSlug={staffHouse?.slug ?? null} />
          <HouseNdaSection houses={staffHouse ? [staffHouse] : HOUSES.filter((h) => h.join !== 'everyone' && PLANS[h.plan].paidBriefs)} />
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
        <SubmissionsTab queue="catalog" partnerId={partnerId} />
      )}

      {!staffHouse && <UsageMeters />}
    </AppPage>
  );
}
