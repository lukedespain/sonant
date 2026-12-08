import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isAdminView } from '@/lib/admin-view';
import { readHandoffs } from '@/lib/handoff';
import { readSound, soundMatches } from '@/lib/sound';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { AppHeader, AppPage, btn } from '@/components/ui';
import BriefGrid, { type BriefCard } from '@/components/BriefGrid';
import { IconClose, IconPlus } from '@/components/shell/icons';
import Segmented from '@/components/Segmented';
import { defaultHouseNames, houseBySlug, readHiddenHouses } from '@/lib/houses';

export default async function BriefsPage({ searchParams }: { searchParams: Promise<{ houses?: string; house?: string }> }) {
  const params = await searchParams;
  const showAll = params.houses === 'all';
  // One house only, from "See all" on a house page.
  const onlyHouse = params.house ? houseBySlug(params.house) : null;
  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isAdmin = await isAdminView(user);

  const [houseBriefs, mine] = await Promise.all([
    loadCatalogueBriefs(admin),
    user
      ? admin
          .from('submissions')
          .select('id, brief_id, status, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  // Latest submission per brief, so each card can say where you stand.
  const handoffs = readHandoffs(user?.app_metadata);
  const byBrief = new Map<string, BriefCard['submission']>();
  for (const row of (mine.data ?? []) as { id: string; brief_id: string; status: string }[]) {
    if (byBrief.has(row.brief_id)) continue;
    byBrief.set(row.brief_id, {
      status: row.status,
      needsSignature: row.status === 'accepted' && !!handoffs[row.id] && !handoffs[row.id].agreedAt,
    });
  }
  const sound = user ? readSound(user.user_metadata) : null;
  const withStatus = (list: BriefCard[]) =>
    list.map((b) => ({ ...b, submission: byBrief.get(b.id) ?? null, fit: sound ? soundMatches(sound, b) : [] }));

  // Your houses by default: the ones you added, minus any you hid.
  const yours = user ? new Set(defaultHouseNames(user.app_metadata)) : null;
  const scoped = onlyHouse
    ? houseBriefs.filter((b) => b.house === onlyHouse.name)
    : yours && !showAll
      ? houseBriefs.filter((b) => b.house && yours.has(b.house))
      : houseBriefs;
  const hiddenCount = user ? readHiddenHouses(user.app_metadata).length : 0;

  return (
    <AppPage>
      <AppHeader
        title="Library requests"
        description="What the houses on Sonant want more of. No deadline. The best tracks join their catalogs."
        actions={
          isAdmin ? (
            <Link href="/admin?tab=briefs&new=1" className={btn('secondary', 'md')}>
              <IconPlus size={14} /> New library request
            </Link>
          ) : !user ? (
            <Link href="/signup" className={btn('primary', 'md')}>
              Create an account
            </Link>
          ) : (
            <Link href="/practice" className={btn('secondary', 'md')}>
              Practice first
            </Link>
          )
        }
      />

      {onlyHouse ? (
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className="inline-flex items-center gap-2 h-9 pl-3.5 pr-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] text-[14px]">
            From {onlyHouse.name}
            <Link
              href="/briefs"
              aria-label="Show every house"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
            >
              <IconClose size={12} />
            </Link>
          </span>
          <Link href={`/${onlyHouse.slug}`} className="text-[13px] text-[var(--text-dim)] hover:text-[var(--text-primary)]">
            {onlyHouse.name} house page
          </Link>
        </div>
      ) : yours && (
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <Segmented
            className=""
            items={[
              { href: '/briefs', label: 'Your houses', active: !showAll },
              { href: '/briefs?houses=all', label: 'All houses', active: showAll },
            ]}
          />
          {hiddenCount > 0 && !showAll && (
            <Link href="/houses" className="text-[13px] text-[var(--text-dim)] hover:text-[var(--text-primary)]">
              {hiddenCount} hidden {hiddenCount === 1 ? 'house' : 'houses'}
            </Link>
          )}
        </div>
      )}

      <BriefGrid
        briefs={withStatus(scoped)}
        feature
        filters
        admin={isAdmin}
        sound={sound}
        askSound={!isSiteAdmin(user) && !staffHouseFor(user)}
        emptyText={onlyHouse ? `No open requests from ${onlyHouse.name} right now.` : showAll ? undefined : 'No open requests from your houses. Try All houses, or add more on Find houses.'}
      />
    </AppPage>
  );
}
