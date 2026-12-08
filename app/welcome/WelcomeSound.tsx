'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SoundPicker from '@/components/SoundPicker';
import type { Sound } from '@/lib/sound';

export default function WelcomeSound({
  initial,
  genreOptions,
  moodOptions,
  next,
}: {
  initial: Sound;
  genreOptions: string[];
  moodOptions: string[];
  next: string;
}) {
  const router = useRouter();
  return (
    <SoundPicker
      initial={initial}
      genreOptions={genreOptions}
      moodOptions={moodOptions}
      saveLabel="Continue"
      onSaved={() => router.push(next)}
      extra={
        <Link href={next} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          Skip for now
        </Link>
      }
    />
  );
}
