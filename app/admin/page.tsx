import { redirect } from 'next/navigation';
import { isSiteAdmin } from '@/lib/admin';
import { createClient } from '@/lib/supabase/server';
import { staffHouseFor } from '@/lib/house-staff';
import SubmissionsTab from './SubmissionsTab';
import LibraryBriefsList from './LibraryBriefsList';
import BriefsTab from './BriefsTab';
import PeopleTab from './PeopleTab';
import HouseDigestTab from './HouseDigestTab';
import HouseRequestsPanel from './HouseRequestsPanel';
import ScoutTab from './ScoutTab';
import SignupsTab from './SignupsTab';
import { readPicks } from '@/lib/house-picks';
import { CATALOG_PARTNER_LIST } from '@/lib/partners';
import UsageMeters from './UsageMeters';
import CatalogView from './CatalogView';
import NewBriefChooser from './NewBriefChooser';
import RosterView from './RosterView';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadRoster, type RosterComposer } from '@/lib/roster';
import { AppHeader, AppPage, btn } from '@/components/ui';
import { IconChevronLeft, IconPlus } from '@/components/shell/icons';
import Link from 'next/link';
import { BLURB_MAX, HOUSES, PLANS, type House } from '@/lib/houses';
import { ndaFileUrl, readHouseNda, standardNda } from '@/lib/nda';
import HouseNdaCard from '@/components/houses/HouseNdaCard';
import { readHouseProfile, applyProfile } from '@/lib/house-profile';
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

/** The NDA each house asks composers to sign before its client projects open. */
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
    title: 'Submissions',
    description: 'Tracks composers sent your briefs, from new to decided.',
  },
  roster: {
    title: 'Composer roster',
    description: 'Who to call for what.',
  },
  briefs: {
    title: 'Library briefs',
    description: 'What each house wants more of. Every composer on Sonant sees these.',
  },
  projects: {
    title: 'New client project',
    description: 'A private client brief, sent only to composers you invite.',
  },
  new: { title: 'New brief', description: 'What are you writing?' },
  catalog: {
    title: 'Catalog',
    description: 'Every track in your catalog: accepted by you and signed by the composer. Click one for its DNA, stems, and catalog link.',
  },
  people: { title: 'People', description: 'Everyone with an account, newest first.' },
  signups: { title: 'Sign-ups', description: 'How far new composers get, from making an account to a track accepted.' },
  scout: { title: 'Scout', description: 'Tracks composers asked Sonant to scout. Send one to a house when it fits.' },
  houses: { title: 'Houses', description: 'Houses composers are asking for, and curated notes to send a house.' },
  profile: { title: 'House profile', description: 'What composers see on your house page and card.' },
} as const;

/** House staff see their own words for the same tabs. */
const STAFF_HEADERS: Partial<Record<keyof typeof HEADERS, { title: string; description: string }>> = {
  briefs: { title: 'Library briefs', description: 'What your catalog wants more of. Every composer on Sonant sees these.' },
  roster: { title: 'Composer roster', description: 'Composers whose tracks you accepted.' },
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; queue?: string; kind?: string; new?: string; since?: string; from?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // House staff get their own house's queue, roster, requests, and projects. Nothing Sonant-wide.
  const staffHouse = isSiteAdmin(user) ? null : staffHouseFor(user);
  if (!isSiteAdmin(user) && !staffHouse) redirect('/');
  const partnerId = staffHouse?.partnerId ?? null;

  const { tab, queue, kind, new: isNew, since, from } = await searchParams;
  const allowed: (keyof typeof HEADERS)[] = staffHouse
    ? ['submissions', 'roster', 'briefs', 'projects', 'catalog', 'profile', 'new']
    : ['submissions', 'roster', 'briefs', 'projects', 'catalog', 'people', 'signups', 'houses', 'scout', 'new'];
  const active: keyof typeof HEADERS = allowed.includes(tab as keyof typeof HEADERS) ? (tab as keyof typeof HEADERS) : 'submissions';
  void queue;
  void kind;
  const header = (staffHouse && STAFF_HEADERS[active]) || HEADERS[active];
  // Library briefs opens on the list. The form is one click in, with a way back.
  const writing = active === 'briefs' && isNew === '1';
  const shownHeader = writing ? { title: 'New library brief', description: 'Posts to your house page and to every composer on Sonant.' } : header;

  return (
    <AppPage width={writing || active === 'houses' || active === 'projects' || active === 'profile' ? 'narrow' : 'wide'}>
      {(writing || active === 'projects') && (
        <Link
          href={writing ? '/admin?tab=briefs' : '/projects'}
          className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 mb-4 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
        >
          <IconChevronLeft size={14} /> {writing ? 'All library briefs' : 'All client projects'}
        </Link>
      )}
      <AppHeader
        eyebrow={staffHouse ? staffHouse.name : 'Admin'}
        title={shownHeader.title}
        description={shownHeader.description}
        actions={
          active === 'briefs' && !writing ? (
            <Link href="/admin?tab=briefs&new=1" className={btn('primary', 'md')}>
              <IconPlus size={14} /> New library brief
            </Link>
          ) : undefined
        }
      />

      {active === 'roster' ? (
        <RosterView composers={rosterFor(await loadRoster(createAdminClient()), staffHouse?.name ?? null)} />
      ) : active === 'briefs' ? (
        writing ? <BriefsTab kind="catalog" lockedHouse={partnerId} /> : <LibraryBriefsList houseName={staffHouse?.name ?? null} />
      ) : active === 'new' ? (
        <NewBriefChooser />
      ) : active === 'catalog' ? (
        <CatalogView partnerId={partnerId} />
      ) : active === 'profile' && staffHouse ? (
        <HouseProfileTab house={staffHouse} />
      ) : active === 'projects' ? (
        <>
          <BriefsTab kind="client" lockedHouse={partnerId} />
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
      ) : active === 'signups' ? (
        <SignupsTab since={since} from={from} />
      ) : (
        <SubmissionsTab queue="catalog" partnerId={partnerId} />
      )}

      {!staffHouse && <UsageMeters />}
    </AppPage>
  );
}
