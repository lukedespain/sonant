import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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

function Tile({ genres, moods, seed, size = 72, variant = 'washes' }: { genres: string[]; moods: string[]; seed: string; size?: number; variant?: 'washes' | 'diamond' | 'hybrid' }) {
  return (
    <span className={`relative block ${size > 48 ? 'rounded-xl' : 'rounded-lg'} overflow-hidden border border-[var(--border-card)] shrink-0`} style={{ width: size, height: size }}>
      <TrackArt genres={genres} moods={moods} seed={seed} size={size > 64 ? 'md' : 'sm'} variant={variant} />
    </span>
  );
}

export default async function SoundColorsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/sound-colors');

  const { data: briefRows } = await createAdminClient()
    .from('briefs')
    .select('id, genres, moods, generated_content')
    .eq('brief_type', 'catalog')
    .order('created_at', { ascending: false })
    .limit(8);
  const briefs = ((briefRows ?? []) as { id: string; genres: string[] | null; moods: string[] | null; generated_content: { codename?: string; projectTitle?: string } | null }[]).map((b) => ({
    id: b.id,
    title: b.generated_content?.projectTitle || b.generated_content?.codename || 'Untitled',
    genres: b.genres ?? [],
    moods: b.moods ?? [],
  }));

  const wheel = [...GENRE_OPTIONS].sort((a, b) => (GENRE_HUES[a.toLowerCase()] ?? 0) - (GENRE_HUES[b.toLowerCase()] ?? 0));

  return (
    <AppPage>
      <AppHeader
        eyebrow="Test page"
        title="Sound colors"
        description="Genres set the color, moods wash over it like paint and push it brighter or darker. Same tags, same look, wherever the track shows up."
      />

      <section className="mb-12">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] mb-1">Washes, diamond, or both</h2>
        <p className="text-[13px] text-[var(--text-muted)] mb-4">
          The same tags three ways. 1: mood shapes washed over the genres. 2: genres behind, moods blended inside the diamond. 3: the diamond with the mood shapes painted inside. The small column is the size in a list.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SAMPLES.map((s) => (
            <div key={s.title} className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-3">
              <div className="flex items-end gap-3">
                <Tile genres={s.genres} moods={s.moods} seed={s.title} size={96} />
                <Tile genres={s.genres} moods={s.moods} seed={s.title} size={96} variant="diamond" />
                <Tile genres={s.genres} moods={s.moods} seed={s.title} size={96} variant="hybrid" />
                <span className="flex flex-col gap-1.5 ml-auto">
                  <Tile genres={s.genres} moods={s.moods} seed={s.title} size={40} />
                  <Tile genres={s.genres} moods={s.moods} seed={s.title} size={40} variant="diamond" />
                  <Tile genres={s.genres} moods={s.moods} seed={s.title} size={40} variant="hybrid" />
                </span>
              </div>
              <p className="mt-3 text-[14px] font-medium truncate">{s.title}</p>
              <p className="text-[12px] text-[var(--text-secondary)] truncate">{s.genres.join(', ') || 'No genres'}</p>
              <p className="text-[12px] text-[var(--text-dim)] truncate">{s.moods.join(', ') || 'No moods'}</p>
            </div>
          ))}
        </div>
      </section>

      {briefs.length > 0 && (
        <section className="mb-12">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] mb-1">Library requests, painted from their tags</h2>
          <p className="text-[13px] text-[var(--text-muted)] mb-4">The latest library requests, from the genres and moods they already carry. Washes, diamond, then both.</p>
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-4">
            {briefs.map((b) => (
              <div key={b.id} className="flex flex-col items-center gap-2 min-w-0">
                <Tile genres={b.genres} moods={b.moods} seed={b.title} size={80} />
                <Tile genres={b.genres} moods={b.moods} seed={b.title} size={80} variant="diamond" />
                <Tile genres={b.genres} moods={b.moods} seed={b.title} size={80} variant="hybrid" />
                <span className="text-[12px] text-[var(--text-secondary)] text-center truncate w-full">{b.title}</span>
              </div>
            ))}
          </div>
        </section>
      )}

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
