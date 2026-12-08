import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadCatalogueBriefs, loadPracticeBriefs } from '@/lib/tc-briefs';
import { HOUSES, JOINABLE_HOUSES, defaultHouseNames, joinedHouses, readMemberships } from '@/lib/houses';
import { readRights, validateRights } from '@/lib/handoff';
import { readSound, soundMatches } from '@/lib/sound';
import { countAcceptedCatalogSubmissions, isVerifiedComposer, readVerifiedOverride } from '@/lib/verification';
import BriefGrid from '@/components/BriefGrid';
import AboutQuestions from '@/components/AboutQuestions';
import FlowSteps from '@/components/FlowSteps';
import HouseCard from '@/components/houses/HouseCard';
import { AppPage, btn, card } from '@/components/ui';
import HouseHome from '@/components/houses/HouseHome';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { withProfiles } from '@/lib/house-profile';
import { IconBriefcase, IconBriefs, IconSearch } from '@/components/shell/icons';

const STEPS = [
  { title: 'Set up your profile', body: 'Your PRO and IPI, so a house can register and pay you.', flow: 'profile', href: '/dashboard?tab=profile#rights' },
  { title: 'Practice on a brief', body: 'Generate one for any brand, film, or game scene and write to it.', flow: 'practice', href: '/practice' },
  { title: 'Answer a library request', body: 'Pick what a house wants more of, write to it, and send your track.', flow: 'briefs', href: '/briefs' },
  { title: 'Get accepted', body: 'Follow it in My music. Accepted tracks put you on the house roster for client projects.', flow: 'music', href: '/dashboard' },
];

// The two kinds of sync work Sonant opens up for composers.
const LANES = [
  {
    icon: IconBriefs,
    from: 'From music libraries',
    title: 'Library requests',
    body: 'A library posts what its catalog needs more of. Write to it and send your track. Accepted tracks go into the catalog and get pitched to brands, film, and TV.',
    href: '/briefs',
    cta: 'See open requests',
  },
  {
    icon: IconBriefcase,
    from: 'From music supervisors',
    title: 'Client projects',
    body: 'Custom songs and compositions for a real client: an ad, film, or show. Invited composers write to picture, get notes, and the strongest demo goes to the client. Each brief shows its demo fee and what a win pays.',
    href: '/#faq',
    cta: 'How invites work',
  },
];

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // A house's own team gets a home built around their house, not the composer one.
  const staffHouse = isSiteAdmin(user) ? null : staffHouseFor(user);
  if (staffHouse) return <HouseHome house={staffHouse} />;
  const sound = user ? readSound(user.user_metadata) : null;
  const profileReady = user ? validateRights(readRights(user.user_metadata)) === null : true;

  const admin = createAdminClient();
  const [catalog, practice] = await Promise.all([loadCatalogueBriefs(admin), loadPracticeBriefs(admin, user?.id)]);

  // The getting-started checklist: one check per step the composer has done.
  let progress: boolean[] | null = null;
  if (user) {
    const [{ count: submitted }, accepted, override] = await Promise.all([
      admin.from('submissions').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      countAcceptedCatalogSubmissions(admin, user.id),
      readVerifiedOverride(admin, user.id),
    ]);
    const practiced = practice.some((b) => b.mine);
    progress = [profileReady, practiced, (submitted ?? 0) > 0, isVerifiedComposer(accepted, override)];
  }
  const steps = STEPS.map((step, i) => ({ ...step, done: progress?.[i] ?? false }));
  const doneCount = progress?.filter(Boolean).length ?? 0;

  // Briefs from the houses you added, or every house when you have none yet.
  const memberships = readMemberships(user?.app_metadata);
  const mine = joinedHouses(user?.app_metadata).filter((h) => h.join !== 'everyone');
  const shown = new Set(defaultHouseNames(user?.app_metadata));
  const fromHouses = catalog.filter((b) => b.house && shown.has(b.house));
  const scored = fromHouses.map((b) => ({ ...b, fit: sound ? soundMatches(sound, b) : [] }));
  const hasSound = !!sound && sound.genres.length + sound.moods.length > 0;
  const picks = (hasSound ? [...scored].sort((a, b) => b.fit.length - a.fit.length) : scored).slice(0, 3);

  const counts: Record<string, number> = { sonant: practice.length };
  for (const b of catalog) {
    const slug = HOUSES.find((h) => h.name === b.house)?.slug;
    if (slug) counts[slug] = (counts[slug] ?? 0) + 1;
  }
  const shownHouses = await withProfiles(
    admin,
    user && mine.length ? HOUSES.filter((h) => h.join === 'everyone' || memberships[h.slug]) : HOUSES,
  );

  return (
    <AppPage>
      <section className="max-w-3xl pt-2 md:pt-6">
        <p className="text-[13px] font-medium text-[var(--signal)]">Sonant</p>
        <h1 className="mt-4 text-[40px] md:text-[60px] font-semibold tracking-[-0.04em] leading-[1.02] text-balance">
          A direct line to real sync work.
        </h1>
        <p className="mt-5 text-[17px] md:text-[18px] text-[var(--text-muted)] leading-relaxed">
          Practice writing to spec, then answer library requests from music libraries and client projects from music supervisors for ads,
          film, and TV.
        </p>
        <div className="mt-8 flex flex-wrap gap-2">
          {user ? (
            <Link href="/briefs" className={btn('primary', 'lg')}>
              <IconBriefs size={15} /> Find a request
            </Link>
          ) : (
            <Link href="/signup" className={btn('primary', 'lg')}>
              Create a free account
            </Link>
          )}
          <Link href="/houses" className={btn('secondary', 'lg')}>
            <IconSearch size={15} /> Find houses
          </Link>
        </div>
      </section>


      {user && !profileReady && (
        <section className="mt-10 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-5 py-4">
          <p className="flex-1 text-[15px]">Finish your profile before your first submission. It takes two minutes.</p>
          <Link href="/dashboard?tab=profile#rights" className={btn('accent', 'md', 'shrink-0')}>
            Finish profile
          </Link>
        </section>
      )}

      <section className="mt-14">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] mb-5">Two ways in</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {LANES.map((lane) => (
            <Link key={lane.title} href={lane.href} className={`${card} group p-5 md:p-6 flex flex-col hover:border-[var(--border-hover)] transition-colors`}>
              <span className="w-9 h-9 rounded-xl bg-[var(--signal-soft)] text-[var(--signal)] flex items-center justify-center">
                <lane.icon size={17} />
              </span>
              <span className="mt-4 text-[13px] text-[var(--text-dim)]">{lane.from}</span>
              <span className="mt-1 text-[18px] font-semibold tracking-[-0.02em]">{lane.title}</span>
              <span className="mt-2 text-[14px] text-[var(--text-muted)] leading-relaxed flex-1">{lane.body}</span>
              <span className="mt-4 text-[13px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">{lane.cta} →</span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-[14px] text-[var(--text-muted)] leading-relaxed">
          New to writing to spec?{' '}
          <Link href="/practice" className="text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--signal)]">
            Practice
          </Link>{' '}
          gets you ready first. It is free, and the tracks stay yours.
        </p>
      </section>

      {!user && (
        <section className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-4">
          <div className="flex-1">
            <p className="text-[15px] font-medium">Run a music house or library?</p>
            <p className="mt-0.5 text-[14px] text-[var(--text-muted)]">Post your briefs and hear from composers who already write to spec.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link href="/login?as=house" prefetch={false} className={btn('secondary', 'md')}>
              House sign in
            </Link>
            <Link href="/for-houses" className={btn('ghost', 'md')}>
              For music houses
            </Link>
          </div>
        </section>
      )}

      <section id="how" className="mt-14 scroll-mt-20">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{progress ? 'Getting started' : 'How it works'}</h2>
          {progress && (
            <span className="text-[13px] text-[var(--text-muted)] tabular-nums">
              {doneCount === STEPS.length ? 'All done' : `${doneCount} of ${STEPS.length} done`}
            </span>
          )}
        </div>
        <FlowSteps steps={steps} checklist={!!progress} />
      </section>

      <section className="mt-14">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{user && mine.length ? 'Your houses' : 'Houses on Sonant'}</h2>
          <Link href="/houses" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
            Find houses →
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shownHouses.map((house) => (
            <HouseCard
              key={house.slug}
              house={house}
              briefCount={counts[house.slug] ?? 0}
              status={memberships[house.slug]?.status ?? null}
              signedIn={!!user}
            />
          ))}
          {user && mine.length === JOINABLE_HOUSES.length && (
            <Link
              href="/houses"
              className="flex flex-col justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors"
            >
              <span className="font-medium text-[var(--text-primary)]">Want another house here?</span>
              <span className="mt-1">Tell us which one. We count every request.</span>
            </Link>
          )}
        </div>
      </section>

      {picks.length > 0 && (
        <section className="mt-14">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{hasSound ? 'Requests for your sound' : 'Open library requests'}</h2>
            <Link href="/briefs" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              All requests →
            </Link>
          </div>
          <BriefGrid briefs={picks} showTabs={false} />
        </section>
      )}

      <section id="faq" className="mt-14 scroll-mt-20">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] mb-5">Frequently asked questions</h2>
        <AboutQuestions />
      </section>

      <footer className="mt-14 pt-6 border-t border-[var(--border-base)] flex flex-wrap items-center justify-between gap-4 text-[13px] text-[var(--text-muted)]">
        <a href="mailto:hello@sonant.ac" className="hover:text-[var(--text-primary)]">
          hello@sonant.ac
        </a>
        <span className="flex flex-wrap gap-4">
          <Link href="/for-houses" className="hover:text-[var(--text-primary)]">
            For music houses
          </Link>
          <Link href="/login?as=house" prefetch={false} className="hover:text-[var(--text-primary)]">
            House sign in
          </Link>
        </span>
      </footer>
    </AppPage>
  );
}
