import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeInternalPath } from '@/lib/referrals';
import { GENRE_OPTIONS, MOOD_OPTIONS, mergeOptions, readSound } from '@/lib/sound';
import { AppPage } from '@/components/ui';
import WelcomeSound from './WelcomeSound';

export const metadata: Metadata = { title: 'Welcome · Sonant' };

/** The first stop after confirming your email: tell us what you write, then see briefs that fit. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const dest = safeInternalPath(next) ?? '/practice?view=foryou';
  if (!user) redirect(`/login?redirect=${encodeURIComponent('/welcome')}`);

  const sound = readSound(user.user_metadata);
  const fullName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
  const first = fullName.split(/\s+/)[0];

  return (
    <AppPage width="narrow">
      <p className="text-[13px] text-[var(--text-muted)] mb-2">{first ? `Welcome, ${first}` : 'Welcome to Sonant'}</p>
      <h1 className="text-[28px] md:text-[34px] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">What do you write?</h1>
      <p className="mt-2.5 mb-8 text-[15px] text-[var(--text-muted)] leading-relaxed max-w-xl">
        Pick a few genres and moods. Practice and library requests show the best fits first. You can change it any time in your profile.
      </p>
      <WelcomeSound
        initial={sound}
        genreOptions={mergeOptions(GENRE_OPTIONS, sound.genres)}
        moodOptions={mergeOptions(MOOD_OPTIONS, sound.moods)}
        next={dest}
      />
    </AppPage>
  );
}
