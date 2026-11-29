import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { isSiteAdmin } from '@/lib/admin';
import BriefGenerator from '@/components/BriefGenerator';
import { AppPage } from '@/components/ui';
import { IconChevronLeft } from '@/components/shell/icons';
import { NavSection } from '@/components/shell/nav-section';

export const metadata: Metadata = {
  title: 'Generate a practice brief · Sonant',
  description: 'Generate a practice brief for any brand, film, or game scene.',
};

export default async function NewPracticeBriefPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <AppPage>
      <NavSection value="practice" />
      <Link
        href="/practice"
        className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 mb-6 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
      >
        <IconChevronLeft size={14} /> Practice
      </Link>
      <BriefGenerator signedIn={!!user} isAdmin={isSiteAdmin(user)} />
    </AppPage>
  );
}
