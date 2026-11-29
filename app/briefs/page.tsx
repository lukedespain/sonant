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

export default async function BriefsPage() {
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

      <BriefGrid briefs={withStatus(houseBriefs)} feature filters admin={isAdmin} sound={sound} />
    </AppPage>
  );
}
