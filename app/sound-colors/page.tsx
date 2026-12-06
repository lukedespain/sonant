import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { AppHeader, AppPage } from '@/components/ui';
import TrackArt from '@/components/TrackArt';
import { GENRE_HUES, moodTone } from '@/lib/track-art';
import { GENRE_OPTIONS, MOOD_OPTIONS } from '@/lib/sound';

export const metadata: Metadata = { title: 'Sound colors', robots: { index: false } };

// Real tag sets, to see how mixes feel next to each other.
const SAMPLES: { title: string; genres: string[]; moods: string[] }[] = [
  { title: 'OXYGEN', genres: ['Electronic', 'Dance'], moods: ['Confident', 'Cool', 'Party'] },
  { title: 'Tempered Steel', genres: ['Electronic', 'Pop', 'Orchestral'], moods: ['Raw', 'Aggressive', 'Cool'] },
  { title: 'Rising Light', genres: [], moods: [] },
  { title: 'Kindred', genres: ['Folk', 'Indie'], moods: ['Hopeful', 'Nostalgic'] },
  { title: 'Coastline', genres: ['Ambient', 'Cinematic'], moods: ['Calm', 'Dreamy'] },
  { title: 'Night Shift', genres: ['Hip-Hop', 'Trap'], moods: ['Dark', 'Confident'] },
  { title: 'Golden Hour', genres: ['Soul', 'Funk'], moods: ['Uplifting', 'Playful'] },
  { title: 'Last Stand', genres: ['Orchestral', 'Cinematic'], moods: ['Epic', 'Tense'] },
  { title: 'Paper Hearts', genres: ['Pop', 'Synth Pop'], moods: ['Romantic', 'Dreamy'] },
  { title: 'Rust', genres: ['Rock'], moods: ['Aggressive', 'Energetic'] },
  { title: 'Blue Room', genres: ['Jazz', 'Lo-Fi'], moods: ['Melancholic', 'Calm'] },
  { title: 'Carnival', genres: ['Latin', 'Afrobeat', 'Percussion'], moods: ['Energetic', 'Playful', 'Uplifting'] },
];

function Tile({ genres, moods, seed, size = 72 }: { genres: string[]; moods: string[]; seed: string; size?: number }) {
  return (
    <span className="relative block rounded-xl overflow-hidden border border-[var(--border-card)] shrink-0" style={{ width: size, height: size }}>
      <TrackArt genres={genres} moods={moods} seed={seed} size={size > 64 ? 'md' : 'sm'} />
    </span>
  );
}

export default async function SoundColorsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/sound-colors');

  const wheel = [...GENRE_OPTIONS].sort((a, b) => (GENRE_HUES[a.toLowerCase()] ?? 0) - (GENRE_HUES[b.toLowerCase()] ?? 0));

  return (
    <AppPage>
      <AppHeader
        eyebrow="Test page"
        title="Sound colors"
        description="Genres set the color, moods wash over it like paint and push it brighter or darker. Same tags, same look, wherever the track shows up."
      />

      <section className="mb-12">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] mb-4">Real mixes</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {SAMPLES.map((s) => (
            <div key={s.title} className="flex items-center gap-3 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-3">
              <Tile genres={s.genres} moods={s.moods} seed={s.title} size={64} />
              <span className="min-w-0">
                <span className="block text-[14px] font-medium truncate">{s.title}</span>
                <span className="block text-[12px] text-[var(--text-secondary)] truncate">{s.genres.join(', ') || 'No genres'}</span>
                <span className="block text-[12px] text-[var(--text-dim)] truncate">{s.moods.join(', ') || 'No moods'}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] mb-1">The genre wheel</h2>
        <p className="text-[13px] text-[var(--text-muted)] mb-4">Each genre alone, in order around the wheel.</p>
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-4">
          {wheel.map((g) => (
            <div key={g} className="flex flex-col items-center gap-2">
              <Tile genres={[g]} moods={[]} seed={g} />
              <span className="text-[12px] text-[var(--text-secondary)] text-center">{g}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] mb-1">Moods</h2>
        <p className="text-[13px] text-[var(--text-muted)] mb-4">Each mood washed over Electronic, so you can see how it shifts the tile.</p>
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-9 gap-4">
          {MOOD_OPTIONS.map((m) => {
            const t = moodTone(m);
            return (
              <div key={m} className="flex flex-col items-center gap-2">
                <Tile genres={['Electronic']} moods={[m]} seed={m} />
                <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
                  <span className="w-2 h-2 rounded-full" style={{ background: `hsl(${t.hue}, ${t.sat}%, ${t.light}%)` }} />
                  {m}
                </span>
                <span className="text-[11px] text-[var(--text-dim)] -mt-1.5">{t.shape}</span>
              </div>
            );
          })}
        </div>
      </section>
    </AppPage>
  );
}
