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
import BriefGrid from '@/components/BriefGrid';
import { AppPage, btn } from '@/components/ui';
import { IconArrowUpRight, IconPen, IconPlus } from '@/components/shell/icons';

type Props = { params: Promise<{ house: string }> };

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

  const briefs = (await loadCatalogueBriefs(admin)).filter((b) => b.house === house.name);
  const sound = user ? readSound(user.user_metadata) : null;
  const withFit = briefs.map((b) => ({ ...b, fit: sound ? soundMatches(sound, b) : [] }));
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

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Catalog requests</h2>
          {(isAdmin || ownTeam) && (
            <Link href="/admin?tab=briefs" className={btn('secondary', 'sm')}>
              <IconPlus size={13} /> New request
            </Link>
          )}
        </div>
        <BriefGrid
          briefs={withFit}
          feature
          filters={withFit.length > 6}
          admin={isAdmin}
          sound={sound}
          emptyText={`No open requests from ${house.name} right now.`}
        />
      </section>
    </AppPage>
  );
}
