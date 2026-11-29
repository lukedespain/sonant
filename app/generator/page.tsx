import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { isSiteAdmin } from '@/lib/admin';
import BriefGenerator from '@/components/BriefGenerator';
import { AppPage } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Generator · Sonant',
  description: 'Generate a practice brief for any brand, film, or game scene.',
};

export default async function GeneratorPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <AppPage>
      <BriefGenerator signedIn={!!user} isAdmin={isSiteAdmin(user)} />
    </AppPage>
  );
}
