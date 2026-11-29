import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { loadPracticeBriefs } from '@/lib/tc-briefs';
import { readSound, soundMatches } from '@/lib/sound';
import BriefGenerator from '@/components/BriefGenerator';
import BriefGrid from '@/components/BriefGrid';
import { AppHeader, AppPage } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Practice · Sonant',
  description: 'Generate a practice brief for any brand, film, or game scene, and write to it.',
};

export default async function PracticePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const admin = createAdminClient();

  const sound = user ? readSound(user.user_metadata) : null;
  const briefs = (await loadPracticeBriefs(admin, user?.id)).map((b) => ({ ...b, fit: sound ? soundMatches(sound, b) : [] }));
  const mine = briefs.filter((b) => b.mine);
  const others = briefs.filter((b) => !b.mine);

  return (
    <AppPage>
      <AppHeader
        title="Practice"
        description="Generate a brief for any brand, film, or game scene and write to it, the way a music supervisor would ask. Practice tracks are not reviewed. They are yours to keep, release, or pitch."
      />

      <BriefGenerator signedIn={!!user} isAdmin={isSiteAdmin(user)} embedded />

      {mine.length > 0 && (
        <section className="mt-16">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] mb-5">Your practice briefs</h2>
          <BriefGrid briefs={mine} filters={mine.length > 6} sound={sound} />
        </section>
      )}

      <section className="mt-16">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] mb-1.5">From other composers</h2>
        <p className="text-[14px] text-[var(--text-muted)] mb-5">Briefs other people generated. Write to any of them.</p>
        <BriefGrid briefs={others} filters={others.length > 6} sound={sound} emptyText="No practice briefs yet. Generate the first one." />
      </section>
    </AppPage>
  );
}
