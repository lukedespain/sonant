import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { HOUSES, readHiddenHouses, readMemberships } from '@/lib/houses';
import { loadCatalogueBriefs, loadPracticeBriefs } from '@/lib/tc-briefs';
import { withProfiles } from '@/lib/house-profile';
import { loadRequestSuggestions, readHouseRequests } from '@/lib/house-requests';
import HouseCard from '@/components/houses/HouseCard';
import HouseRequestBox from '@/components/houses/HouseRequestBox';
import { AppHeader, AppPage } from '@/components/ui';
import { IconArrowUpRight } from '@/components/shell/icons';

export const metadata: Metadata = { title: 'Find houses · Sonant' };

export default async function HousesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const admin = createAdminClient();

  const [houses, catalog, practice, suggestions] = await Promise.all([
    withProfiles(admin, HOUSES),
    loadCatalogueBriefs(admin),
    loadPracticeBriefs(admin, user?.id),
    user ? loadRequestSuggestions(admin) : Promise.resolve([]),
  ]);
  const counts: Record<string, number> = { sonant: practice.length };
  for (const b of catalog) {
    const slug = HOUSES.find((h) => h.name === b.house)?.slug;
    if (slug) counts[slug] = (counts[slug] ?? 0) + 1;
  }
  const memberships = readMemberships(user?.app_metadata);
  const hidden = new Set(readHiddenHouses(user?.app_metadata));

  return (
    <AppPage>
      <AppHeader
        title="Find houses"
        description="Music houses and libraries on Sonant. Add the ones you write for. Hide one to take it out of your requests and alerts."
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {houses.map((house) => (
          <HouseCard
            key={house.slug}
            house={house}
            briefCount={counts[house.slug] ?? 0}
            status={memberships[house.slug]?.status ?? null}
            signedIn={!!user}
            hidden={hidden.has(house.slug)}
          />
        ))}
      </div>

      <p className="mt-6 text-[14px] text-[var(--text-muted)]">More houses are on the way. Tell us who you want.</p>

      <div className="mt-6">
        <HouseRequestBox
          signedIn={!!user}
          suggestions={suggestions}
          requested={readHouseRequests(user?.app_metadata).map((r) => r.name)}
        />
      </div>

      <Link
        href="/for-houses"
        className="mt-4 group flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-card)] px-5 py-4 transition-colors hover:border-[var(--border-hover)]"
      >
        <span>
          <span className="block text-[15px] font-medium">Run a music house or library?</span>
          <span className="block text-[13px] text-[var(--text-muted)]">Post briefs and hear from composers who write to them.</span>
        </span>
        <span className="text-[var(--text-dim)] group-hover:text-[var(--text-primary)] transition-colors">
          <IconArrowUpRight size={16} />
        </span>
      </Link>
    </AppPage>
  );
}
