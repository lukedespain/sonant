import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminView } from '@/lib/admin-view';
import { houseBySlug, readMemberships, replyText } from '@/lib/houses';
import { withProfile } from '@/lib/house-profile';
import { staffHouseFor } from '@/lib/house-staff';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { readSound, soundMatches } from '@/lib/sound';
import HouseMark from '@/components/HouseMark';
import HouseJoinButton from '@/components/houses/HouseJoinButton';
import { Card, FeatureCard, type BriefCard } from '@/components/BriefGrid';
import LockedCustomBriefs from '@/components/houses/LockedCustomBriefs';
import { loadProjects } from '@/lib/projects';
import { hideUnsignedClients } from '@/lib/nda';
import { readHandoffs } from '@/lib/handoff';
import { composerStatus } from '@/lib/submission-status';
import { AppPage, StatusPill, btn } from '@/components/ui';
import { IconArrowUpRight, IconPen, IconPlus } from '@/components/shell/icons';

type Props = { params: Promise<{ house: string }> };

/** The lead brief and two more. The rest are a click away. */
const SHOW = 3;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const base = houseBySlug((await params).house);
  if (!base) return {};
  const house = await withProfile(createAdminClient(), base);
  return { title: `${house.name} · Sonant`, description: house.blurb };
}

export default async function HousePage({ params }: Props) {
  const base = houseBySlug((await params).house);
  if (!base) notFound();
  if (base.join === 'everyone') redirect('/practice');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const house = await withProfile(admin, base);
  // This house's own team sees the page composers see, with a way to change it.
  const ownTeam = staffHouseFor(user)?.slug === house.slug;
  const isAdmin = await isAdminView(user);

  const all = (await loadCatalogueBriefs(admin)).filter((b) => b.house === house.name);
  // The starred brief leads, then the newest open ones. Closed ones only count toward "View all".
  const open = all.filter((b) => !b.closed).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const starred = open.find((b) => b.houseFeatured) ?? null;
  const briefs = starred ? [starred, ...open.filter((b) => b.id !== starred.id)] : open;
  const shown = briefs.slice(0, SHOW);
  // Open client projects, counted only. Their details stay private to invited composers.
  const openCustom = (await loadProjects(admin)).filter((p) => p.houseSlug === house.slug && !p.closed).length;

  // A composer's own history with this house: what they sent, and projects they are invited to.
  const asComposer = !!user && !ownTeam && !isAdmin;
  const [mineRes, projects] = asComposer
    ? await Promise.all([
        all.length
          ? admin
              .from('submissions')
              .select('id, brief_id, status, created_at')
              .eq('user_id', user.id)
              .in('brief_id', all.map((b) => b.id))
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        loadProjects(admin, user.id).then(async (list) => {
          const mine = list.filter((p) => p.houseSlug === house.slug);
          await hideUnsignedClients(admin, user.id, mine);
          return mine;
        }),
      ])
    : [{ data: [] }, []];
  const sent = (mineRes.data ?? []) as { id: string; brief_id: string; status: string; created_at: string }[];
  const handoffs = readHandoffs(user?.app_metadata);
  const latest = new Map<string, BriefCard['submission']>();
  for (const row of sent) {
    if (!latest.has(row.brief_id)) {
      latest.set(row.brief_id, { status: row.status, needsSignature: row.status === 'accepted' && !!handoffs[row.id] && !handoffs[row.id].agreedAt });
    }
  }
  const titles = new Map(all.map((b) => [b.id, b.title]));

  const sound = user ? readSound(user.user_metadata) : null;
  const withFit = shown.map((b) => ({ ...b, submission: latest.get(b.id) ?? null, fit: sound ? soundMatches(sound, b) : [] }));
  const [lead, ...more] = withFit;
  // On this house's roster: one of their tracks was accepted here.
  const onRoster = sent.some((row) => row.status === 'accepted');
  const status = readMemberships(user?.app_metadata)[house.slug]?.status ?? null;
  const reply = replyText(house.replyDays);

  return (
    <AppPage>
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div className="min-w-0 max-w-2xl">
          <HouseMark house={house} size={56} />
          <h1 className="mt-5 text-[34px] md:text-[44px] font-semibold tracking-[-0.035em] leading-[1.05]">{house.name}</h1>
          <p className="mt-1.5 text-[14px] text-[var(--text-dim)]">
            {[house.where, house.focus, reply].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-4 text-[16px] text-[var(--text-muted)] leading-relaxed">{house.about}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {ownTeam ? (
            <Link href="/admin?tab=profile" className={btn('secondary', 'md')}>
              <IconPen size={13} /> Edit profile
            </Link>
          ) : (
            <HouseJoinButton slug={house.slug} join={house.join} status={status} signedIn={!!user} size="md" />
          )}
          {house.site && (
            <a href={house.site} target="_blank" rel="noopener noreferrer" className={btn('ghost', 'md')}>
              Website <IconArrowUpRight size={13} />
            </a>
          )}
        </div>
      </section>

      <section className="mt-10 grid sm:grid-cols-3 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-base)]">
        {house.deal.map((d) => (
          <div key={d.label} className="px-5 md:px-6 py-4">
            <p className="text-[13px] text-[var(--text-dim)]">{d.label}</p>
            <p className="mt-1 text-[16px] font-semibold tracking-[-0.01em]">{d.value}</p>
          </div>
        ))}
      </section>

      {sent.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-[20px] font-semibold tracking-[-0.02em]">Your work with {house.name}</h2>
          <div className="max-w-2xl">
            {sent.length > 0 && (
              <div>
                <p className="mb-2 text-[13px] text-[var(--text-dim)]">Tracks you sent</p>
                <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
                  {sent.slice(0, 6).map((row) => {
                    const st = composerStatus({ status: row.status, briefType: 'catalog', needsSignature: latest.get(row.brief_id)?.needsSignature });
                    return (
                      <li key={row.id}>
                        <Link href={`/briefs/${row.brief_id}`} className="row-hover flex items-center justify-between gap-4 px-4 py-3">
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium truncate">{titles.get(row.brief_id) ?? 'Library request'}</span>
                            <span className="block text-[12px] text-[var(--text-dim)]">
                              Sent {new Date(row.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                            </span>
                          </span>
                          <StatusPill tone={st.tone}>{st.label}</StatusPill>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {sent.length > 6 && (
                  <Link href="/dashboard" className="mt-2 inline-block text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                    All {sent.length} in My music →
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Library requests</h2>
          {(isAdmin || ownTeam) && (
            <Link href="/admin?tab=briefs&new=1" className={btn('secondary', 'sm')}>
              <IconPlus size={13} /> New library request
            </Link>
          )}
        </div>
        {lead ? (
          <div className="flex flex-col gap-4">
            <FeatureCard brief={lead} label={lead.houseFeatured ? 'Featured' : 'Newest'} />
            {more.length > 0 && (
              // A row you can swipe on a phone, two side by side on a wider screen.
              <ul className="flex sm:grid sm:grid-cols-2 gap-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory -mx-5 px-5 sm:mx-0 sm:px-0 pb-1 app-scroll">
                {more.map((b) => (
                  <li key={b.id} className="w-[82%] shrink-0 snap-start sm:w-auto">
                    <Card brief={b} />
                  </li>
                ))}
              </ul>
            )}
            {all.length > shown.length && (
              <Link
                href={isAdmin || ownTeam ? '/admin?tab=briefs' : `/briefs?house=${house.slug}`}
                className="self-start inline-flex items-center gap-1.5 text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                View all {all.length} library requests →
              </Link>
            )}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-10 text-center text-[14px] text-[var(--text-muted)]">
            No open library requests from {house.name} right now.
          </p>
        )}
      </section>

      <section className="mt-14">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Client projects</h2>
          {(isAdmin || ownTeam) && (
            <Link href="/projects" className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              Manage client projects →
            </Link>
          )}
        </div>
        {projects.length > 0 ? (
          <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="row-hover flex items-center justify-between gap-4 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium truncate">{p.title}</span>
                    <span className="block text-[12px] text-[var(--text-dim)] truncate">
                      {[p.client, p.demoFee ? `Demo fee ${p.demoFee}` : null, p.deadline ? `Due ${p.deadline}` : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {p.closed ? <StatusPill tone="muted">Closed</StatusPill> : <StatusPill tone="live">Open</StatusPill>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <LockedCustomBriefs
            houseName={house.name}
            openCount={openCustom}
            state={!user ? 'guest' : onRoster ? 'roster' : 'composer'}
            signupHref={`/signup?redirect=/${house.slug}`}
          />
        )}
      </section>
    </AppPage>
  );
}
