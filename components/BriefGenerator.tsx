'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { saveBrief } from '@/app/briefs/actions';
import { BRAND_CATEGORIES, FILM_CATEGORIES, GAMES_CATEGORIES } from '@/lib/brief-patterns';
import { buildLoadingMessages } from '@/lib/brief-loading';
import BriefDocument, { type Brief } from '@/components/BriefDocument';
import SunoPromptModal from '@/components/SunoPromptModal';
import { AppHeader, btn } from '@/components/ui';
import { IconArrowUpRight, IconCheck, IconSpark } from '@/components/shell/icons';

type Domain = 'brand' | 'film' | 'games';

const GENRES = [
  'Cinematic', 'Electronic', 'Hip-Hop', 'Rock', 'Pop', 'Orchestral',
  'Ambient', 'Folk', 'Indie', 'R&B', 'Alternative',
  'Country', 'Jazz', 'Neo-Classical',
];

// Sync-industry mood words, tailored per brand category.
const CATEGORY_MOODS: Record<string, string[]> = {
  Sports: ['Triumphant', 'Intense', 'Energetic', 'Powerful', 'Driving', 'Gritty', 'Focused', 'Relentless'],
  Automotive: ['Sleek', 'Driving', 'Powerful', 'Sophisticated', 'Dynamic', 'Bold', 'Epic', 'Majestic'],
  Technology: ['Innovative', 'Clean', 'Futuristic', 'Minimal', 'Sophisticated', 'Inspiring', 'Curious', 'Pulsing'],
  Fashion: ['Chic', 'Ethereal', 'Sultry', 'Bold', 'Playful', 'Upbeat', 'Intimate', 'Moody'],
  Lifestyle: ['Chic', 'Ethereal', 'Sultry', 'Bold', 'Playful', 'Upbeat', 'Intimate', 'Moody'],
  Beverage: ['Vibrant', 'Playful', 'Refreshing', 'Upbeat', 'Warm', 'Nostalgic', 'Quirky', 'Crisp'],
  Food: ['Vibrant', 'Playful', 'Refreshing', 'Upbeat', 'Warm', 'Nostalgic', 'Quirky', 'Crisp'],
  Healthcare: ['Empathetic', 'Trustworthy', 'Warm', 'Hopeful', 'Grounded', 'Steady', 'Calming', 'Inspiring'],
  Financial: ['Empathetic', 'Trustworthy', 'Warm', 'Hopeful', 'Grounded', 'Steady', 'Calming', 'Inspiring'],
};
const DEFAULT_MOODS = ['Triumphant', 'Melancholic', 'Tense', 'Playful', 'Epic', 'Intimate', 'Hopeful', 'Mysterious', 'Uplifting', 'Driving', 'Emotional', 'Atmospheric'];
const FILM_MOODS = ['Melancholic', 'Tense', 'Haunting', 'Hopeful', 'Intimate', 'Eerie', 'Bittersweet', 'Suspenseful', 'Epic', 'Dramatic', 'Serene', 'Nostalgic'];
const GAMES_MOODS = ['Intense', 'Atmospheric', 'Mysterious', 'Adventurous', 'Triumphant', 'Ominous', 'Focused', 'Playful', 'Epic', 'Tense', 'Serene', 'Heroic'];

/** One tap fills every step, like the example prompts on a music app's create screen. */
const IDEAS: { label: string; domain: Domain; category: string; moods: string[]; genres: string[]; vocals?: boolean }[] = [
  { label: 'Car launch, sleek and driving', domain: 'brand', category: 'Automotive', moods: ['Sleek', 'Driving'], genres: ['Electronic', 'Cinematic'] },
  { label: 'Horror trailer', domain: 'film', category: 'Horror', moods: ['Haunting', 'Tense'], genres: ['Cinematic', 'Ambient'] },
  { label: 'Boss fight', domain: 'games', category: 'Boss Battle', moods: ['Epic', 'Intense'], genres: ['Orchestral', 'Rock'] },
  { label: 'Feel-good drinks ad', domain: 'brand', category: 'Beverage', moods: ['Playful', 'Upbeat'], genres: ['Pop', 'Indie'], vocals: true },
  { label: 'Indie film heartbreak', domain: 'film', category: 'Romance / Indie', moods: ['Bittersweet', 'Intimate'], genres: ['Folk', 'Indie'] },
  { label: 'Tech keynote opener', domain: 'brand', category: 'Technology', moods: ['Futuristic', 'Inspiring'], genres: ['Electronic', 'Ambient'] },
  { label: 'Thriller chase', domain: 'film', category: 'Thriller / Suspense', moods: ['Suspenseful', 'Tense'], genres: ['Electronic', 'Orchestral'] },
  { label: 'Cozy puzzle game', domain: 'games', category: 'Puzzle / Casual', moods: ['Playful', 'Serene'], genres: ['Ambient', 'Electronic'] },
  { label: 'Sports hype spot', domain: 'brand', category: 'Sports', moods: ['Energetic', 'Gritty'], genres: ['Hip-Hop', 'Rock'], vocals: true },
  { label: 'Open world sunrise', domain: 'games', category: 'Exploration / Open World', moods: ['Adventurous', 'Atmospheric'], genres: ['Orchestral', 'Ambient'] },
];

/** A step in the summary bar: the pick, or a dashed slot that jumps to where you make it. */
function Slot({ value, empty, target }: { value: string | null; empty: string; target: string }) {
  if (value) return <span className="text-[var(--text-primary)]">{value}</span>;
  return (
    <button
      type="button"
      onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
      className="inline-flex items-center h-7 px-2.5 rounded-full border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]"
    >
      {empty}
    </button>
  );
}

const CATEGORY_NAMES: Record<Domain, string[]> = {
  brand: Object.values(BRAND_CATEGORIES).map((c) => c.name),
  film: Object.values(FILM_CATEGORIES).map((c) => c.name),
  games: Object.values(GAMES_CATEGORIES).map((c) => c.name),
};

const DOMAINS: { id: Domain; label: string; body: string }[] = [
  { id: 'brand', label: 'Brand', body: 'Commercials, campaigns, and brand spots.' },
  { id: 'film', label: 'Film & TV', body: 'Scored cues for scenes.' },
  { id: 'games', label: 'Games', body: 'Combat, exploration, cutscenes, title screens.' },
];

function Pick({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 px-3.5 rounded-full text-[13px] border transition-colors ${
        active
          ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium'
          : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  );
}

function Group({ id, label, hint, children }: { id?: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset id={id} className="scroll-mt-24">
      <legend className="text-[14px] font-medium mb-3">
        {label} {hint && <span className="text-[var(--text-dim)] font-normal">· {hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

export default function BriefGenerator({
  signedIn,
  isAdmin = false,
  embedded = false,
}: {
  signedIn: boolean;
  isAdmin?: boolean;
  /** Inside the Practice page, which has its own heading. */
  embedded?: boolean;
}) {
  const [domain, setDomain] = useState<Domain>('brand');
  const [category, setCategory] = useState<string | null>(null);
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [withVocals, setWithVocals] = useState(false);
  const [generated, setGenerated] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [messages, setMessages] = useState<string[]>(['Writing your brief…']);
  const [saved, setSaved] = useState<{ state: 'idle' | 'saving' | 'saved' | 'error'; id?: string }>({ state: 'idle' });
  const briefRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, messages.length - 1)), 6500);
    return () => clearInterval(t);
  }, [loading, messages.length]);

  const moodOptions =
    domain === 'film' ? FILM_MOODS : domain === 'games' ? GAMES_MOODS : category ? CATEGORY_MOODS[category] ?? DEFAULT_MOODS : DEFAULT_MOODS;
  const canGenerate = !!category && genres.length > 0 && moods.length > 0;
  const upTo3 = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : list.length < 3 ? [...list, v] : list);

  function chooseDomain(d: Domain) {
    setDomain(d);
    setCategory(null);
    setMoods([]);
  }

  function chooseCategory(c: string) {
    const allowed = domain === 'brand' ? CATEGORY_MOODS[c] ?? DEFAULT_MOODS : moodOptions;
    setMoods((m) => m.filter((x) => allowed.includes(x)));
    setCategory(c);
  }

  function applyIdea(idea: (typeof IDEAS)[number]) {
    setDomain(idea.domain);
    setCategory(idea.category);
    setMoods(idea.moods);
    setGenres(idea.genres);
    setWithVocals(!!idea.vocals);
  }

  async function generate() {
    if (!canGenerate || !category) return;
    setError(null);
    setMessages(buildLoadingMessages({ mode: domain, category, genres, moods, withVocals }));
    setStep(0);
    setLoading(true);
    setGenerated(null);
    setSaved({ state: 'idle' });
    try {
      const startRes = await fetch('/api/briefs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, genres, moods, mode: domain, withVocals }),
      });
      const start = await startRes.json();
      if (!startRes.ok || !start.jobId) throw new Error(start.error ?? 'Could not start the brief.');

      let brief: Brief | null = null;
      for (let i = 0; i < 150 && !brief; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const job = await (await fetch(`/api/briefs/status?jobId=${start.jobId}`)).json();
        if (job.status === 'done') brief = job.result as Brief;
        if (job.status === 'error') throw new Error(job.error_message ?? 'The brief did not come through.');
      }
      if (!brief) throw new Error('That took too long. Try again.');

      setGenerated(brief);
      setLoading(false);
      setTimeout(() => briefRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);

      setSaved({ state: 'saving' });
      const res = await saveBrief({
        mode: domain,
        target: category,
        genres,
        moods,
        generatedContent: brief as unknown as Record<string, unknown>,
        practice: true,
      });
      setSaved(res.error ? { state: 'error' } : { state: 'saved', id: res.briefId ?? undefined });
    } catch (e) {
      setLoading(false);
      setError(e instanceof Error ? e.message : 'The brief did not come through. Try again.');
    }
  }

  return (
    <div>
      {!embedded && (
        <AppHeader
          eyebrow="Sonant"
          title="Generate a practice brief"
          description="Pick a type, a few moods and genres, and it writes a spec the way a music supervisor would. Write to it for practice. The track is yours."
        />
      )}

      <div className="grid gap-9 max-w-3xl">
        <Group label="Start from an idea" hint="or build your own below">
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((idea) => {
              const on = domain === idea.domain && category === idea.category && idea.moods.every((m) => moods.includes(m)) && idea.genres.every((g) => genres.includes(g));
              return (
                <Pick key={idea.label} active={on} onClick={() => applyIdea(idea)}>
                  {idea.label}
                </Pick>
              );
            })}
          </div>
        </Group>

        <Group label="Type">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {DOMAINS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => chooseDomain(d.id)}
                aria-pressed={domain === d.id}
                className={`text-left rounded-2xl border px-4 py-3.5 transition-colors ${
                  domain === d.id
                    ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-card)] bg-[var(--bg-card)] hover:border-[var(--border-hover)]'
                }`}
              >
                <span className="block text-[15px] font-semibold tracking-[-0.01em]">{d.label}</span>
                <span className="mt-0.5 block text-[12px] text-[var(--text-muted)] leading-snug">{d.body}</span>
              </button>
            ))}
          </div>
        </Group>

        <Group id="gen-category" label={domain === 'film' ? 'Scene' : domain === 'games' ? 'Game moment' : 'Category'}>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_NAMES[domain].map((c) => (
              <Pick key={c} active={category === c} onClick={() => chooseCategory(c)}>
                {c}
              </Pick>
            ))}
          </div>
        </Group>

        <Group id="gen-mood" label="Mood" hint="up to 3">
          <div className="flex flex-wrap gap-2">
            {moodOptions.map((m) => (
              <Pick key={m} active={moods.includes(m)} onClick={() => setMoods((x) => upTo3(x, m))}>
                {m}
              </Pick>
            ))}
          </div>
        </Group>

        <Group id="gen-genre" label="Genre" hint="up to 3">
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <Pick key={g} active={genres.includes(g)} onClick={() => setGenres((x) => upTo3(x, g))}>
                {g}
              </Pick>
            ))}
          </div>
        </Group>

        <Group label="Track">
          <div className="flex flex-wrap gap-2">
            <Pick active={!withVocals} onClick={() => setWithVocals(false)}>
              Instrumental
            </Pick>
            <Pick active={withVocals} onClick={() => setWithVocals(true)}>
              With vocals
            </Pick>
          </div>
        </Group>

        {/* Pinned to the bottom while you pick, so Generate is always in reach. */}
        <div className="sticky z-20 bottom-[calc(var(--tabbar-h,0px)+var(--player-h,0px)+12px)] flex flex-col sm:flex-row sm:items-center gap-3 rounded-[22px] border border-[var(--border-card)] bg-[var(--bg-card)]/90 backdrop-blur-xl p-3 pl-4 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
          <p className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13.5px] text-[var(--text-muted)]">
            <span className="text-[var(--text-primary)]">{DOMAINS.find((d) => d.id === domain)?.label}</span>
            <span aria-hidden="true">·</span>
            <Slot value={category} empty={domain === 'film' ? '+ Scene' : domain === 'games' ? '+ Game moment' : '+ Category'} target="gen-category" />
            <span aria-hidden="true">·</span>
            <Slot value={moods.length ? moods.join(', ') : null} empty="+ Mood" target="gen-mood" />
            <span aria-hidden="true">·</span>
            <Slot value={genres.length ? genres.join(', ') : null} empty="+ Genre" target="gen-genre" />
            <span aria-hidden="true">·</span>
            <span>{withVocals ? 'Vocals' : 'Instrumental'}</span>
          </p>
          {signedIn ? (
            <button type="button" onClick={generate} disabled={!canGenerate || loading} className={`${btn('primary', 'lg')} shrink-0`}>
              <IconSpark size={15} /> {loading ? 'Writing…' : generated ? 'Generate another' : 'Generate brief'}
            </button>
          ) : (
            <Link href="/signup?redirect=/practice/new" className={`${btn('primary', 'lg')} shrink-0`}>
              Sign up to generate
            </Link>
          )}
        </div>
        {error && <p className="text-[14px] text-[var(--signal)]">{error}</p>}
      </div>

      {loading && (
        <section className="mt-14 max-w-2xl" aria-live="polite">
          <p className="text-[13px] text-[var(--signal)] font-medium animate-pulse">Writing your brief · about a minute</p>
          <p key={step} className="mt-3 text-[22px] leading-snug tracking-[-0.02em] animate-rise">
            {messages[step]}
          </p>
          <div className="mt-6 flex gap-1.5">
            {messages.map((_, i) => (
              <span key={i} className={`h-px flex-1 transition-colors duration-300 ${i <= step ? 'bg-[var(--signal)]' : 'bg-[var(--border-card)]'}`} />
            ))}
          </div>
        </section>
      )}

      {generated && !loading && (
        <div ref={briefRef} className="mt-16 scroll-mt-8">
          <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-4">
            <p className="text-[14px] flex items-center gap-2">
              {saved.state === 'saved' ? (
                <>
                  <span className="text-[var(--positive)]">
                    <IconCheck size={14} />
                  </span>
                  Saved to your practice briefs.
                </>
              ) : saved.state === 'error' ? (
                <span className="text-[var(--signal)]">Could not save this one. It is still here to read.</span>
              ) : (
                <span className="text-[var(--text-muted)]">Saving…</span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && <SunoPromptModal brief={generated} />}
              {saved.id && (
                <Link href={`/briefs/${saved.id}`} className={btn('secondary', 'sm')}>
                  Open brief <IconArrowUpRight size={12} />
                </Link>
              )}
            </div>
          </div>
          <BriefDocument brief={generated} artSeed={saved.id ?? generated.briefId ?? generated.codename} />
        </div>
      )}
    </div>
  );
}
