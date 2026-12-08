import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadPracticeBriefs } from '@/lib/tc-briefs';
import { readSound, soundMatches } from '@/lib/sound';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import BriefGrid from '@/components/BriefGrid';
import { AppHeader, AppPage, btn } from '@/components/ui';
import { IconPlus } from '@/components/shell/icons';

export const metadata: Metadata = {
  title: 'Practice · Sonant',
  description: 'Practice briefs for brands, film, and games. Write to one, or generate your own.',
};

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const admin = createAdminClient();

  const sound = user ? readSound(user.user_metadata) : null;
  // Your own briefs come first and are marked Yours on the card.
  const briefs = (await loadPracticeBriefs(admin, user?.id)).map((b) => ({ ...b, fit: sound ? soundMatches(sound, b) : [] }));

  return (
    <AppPage>
      <AppHeader
        title="Practice"
        description="Write to a brief the way a music supervisor would ask for it. Practice tracks are not reviewed. They are yours to keep, release, or pitch."
        actions={
          <Link href={user ? '/practice/new' : '/signup?redirect=/practice/new'} className={btn('primary', 'md')}>
            <IconPlus size={14} /> Generate your own
          </Link>
        }
      />
      <BriefGrid briefs={briefs} filters browse sound={sound} startForYou={view === 'foryou'} askSound={!isSiteAdmin(user) && !staffHouseFor(user)} emptyText="No practice briefs yet. Generate the first one." />
    </AppPage>
  );
}
