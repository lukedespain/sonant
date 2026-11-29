import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isAdminView } from '@/lib/admin-view';
import { readHandoffs } from '@/lib/handoff';
import { readSound, soundMatches } from '@/lib/sound';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { AppHeader, AppPage, btn } from '@/components/ui';
import BriefGrid, { type BriefCard } from '@/components/BriefGrid';
import { IconPlus } from '@/components/shell/icons';
import Segmented from '@/components/Segmented';
import { defaultHouseNames, readHiddenHouses } from '@/lib/houses';

export default async function BriefsPage({ searchParams }: { searchParams: Promise<{ houses?: string }> }) {
  const showAll = (await searchParams).houses === 'all';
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
  const scoped = yours && !showAll ? houseBriefs.filter((b) => b.house && yours.has(b.house)) : houseBriefs;
  const hiddenCount = user ? readHiddenHouses(user.app_metadata).length : 0;

  return (
    <AppPage>
      <AppHeader
        title="Catalog requests"
        description="What the houses on Sonant want more of. No deadline. The best tracks join their catalogs."
        actions={
          isAdmin ? (
            <Link href="/admin?tab=briefs" className={btn('secondary', 'md')}>
              <IconPlus size={14} /> New request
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

      {yours && (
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
        emptyText={showAll ? undefined : 'No open requests from your houses. Try All houses, or add more on Find houses.'}
      />
    </AppPage>
  );
}
