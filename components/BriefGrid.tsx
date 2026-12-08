'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { StatusPill } from '@/components/ui';
import HomeStarButton from '@/components/HomeStarButton';
import FilterMenu from '@/components/FilterMenu';
import BriefArt from '@/components/BriefArt';
import TrackArt from '@/components/TrackArt';
import { composerStatus } from '@/lib/submission-status';
import { canonTags, norm, soundMatches, titleCase } from '@/lib/sound';
import { IconArrowUpRight, IconClose, IconSearch } from '@/components/shell/icons';

export type BriefCard = {
  id: string;
  title: string;
  logline: string;
  imageUrl: string | null;
  /** Genre and mood words that colour the generated artwork. */
  artText?: string;
  mode: string;
  genres: string[];
  moods?: string[];
  createdAt: string;
  closed?: boolean;
  featured?: boolean;
  /** The one brief a house chose to lead its page with. */
  houseFeatured?: boolean;
  vocals?: 'Instrumental' | 'Vocals' | 'Either' | null;
  /** The brief's tempo as written, like "120-160 BPM". */
  tempo?: string | null;
  /** Reference tracks ("Artist, Title"), for search. */
  references?: string[];
  /** Tags that match the viewer's sound. */
  fit?: string[];
  /** The house the brief belongs to, shown on the card. */
  house?: string;
  /** A practice brief the viewer generated. */
  mine?: boolean;
  /** The signed-in composer's submission to this brief, if any. */
  submission?: { status: string; needsSignature?: boolean } | null;
};

const MODE_LABELS: Record<string, string> = { brand: 'Brand', film: 'Film & TV', games: 'Games' };

function postedLabel(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 7) return 'New';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/* ---------------- Cards ---------------- */

/** Only your own status earns a pill. Matching tags already stand out in white. */
function CardPill({ brief }: { brief: BriefCard }) {
  if (brief.submission) {
    const s = composerStatus(brief.submission);
    return (
      <StatusPill tone={s.tone} pulse={s.pulse}>
        {s.label === 'In review' ? 'Submitted' : s.label}
      </StatusPill>
    );
  }
  if (brief.closed) return <StatusPill tone="muted">Closed</StatusPill>;
  return null;
}

function Cover({ brief, className = '', admin = false }: { brief: BriefCard; className?: string; admin?: boolean }) {
  return (
    <div className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}>
      {admin && (
        <div className="absolute top-3 right-3 z-10">
          <HomeStarButton briefId={brief.id} featured={!!brief.featured} />
        </div>
      )}
      <BriefArt
        seed={brief.id}
        text={brief.artText}
        genres={brief.genres}
        moods={brief.moods}
        closed={brief.closed}
        variant={isPractice(brief) ? 'washes' : 'diamond'}
        className="transition-transform duration-700 ease-out group-hover:scale-[1.06]"
      />
    </div>
  );
}

/** Up to three tags, the ones that fit you first. */
function cardTags(brief: BriefCard) {
  const fit = new Set((brief.fit ?? []).map(norm));
  const seen = new Set<string>();
  const unique = [...brief.genres, ...(brief.moods ?? [])]
    .map(titleCase)
    .filter((t) => (seen.has(norm(t)) ? false : (seen.add(norm(t)), true)));
  return [...unique.filter((t) => fit.has(norm(t))), ...unique.filter((t) => !fit.has(norm(t)))].slice(0, 3);
}

function Tags({ brief }: { brief: BriefCard }) {
  const fit = new Set((brief.fit ?? []).map(norm));
  const tags = cardTags(brief);
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className={`inline-flex items-center h-6 px-2.5 rounded-full text-[12px] ${
            fit.has(norm(tag)) ? 'bg-[var(--signal-soft)] text-[var(--signal)]' : 'bg-[var(--accent-soft)] text-[var(--text-secondary)]'
          }`}
        >
          {tag}
        </span>
      ))}
    </div>
  );
}

export function FeatureCard({ brief, admin = false, label = 'Featured' }: { brief: BriefCard; admin?: boolean; label?: string }) {
  return (
    <Link
      href={`/briefs/${brief.id}`}
      className="group grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] rounded-3xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden transition-colors hover:border-[var(--border-hover)]"
    >
      <Cover brief={brief} admin={admin} className="aspect-[16/10] md:aspect-auto md:min-h-[320px]" />
      <div className="p-6 md:p-8 flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-[var(--signal)] font-medium">{label}</span>
          <CardPill brief={brief} />
        </div>
        <h3 className="mt-4 text-[26px] md:text-[32px] font-semibold tracking-[-0.03em] leading-[1.08] text-balance">{brief.title}</h3>
        {brief.logline && <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed line-clamp-3">{brief.logline}</p>}
        <div className="mt-auto pt-8 flex items-end justify-between gap-4">
          <Tags brief={brief} />
          <span className="shrink-0 w-10 h-10 rounded-full bg-[var(--accent)] text-[#0A0A0A] flex items-center justify-center transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
            <IconArrowUpRight size={16} />
          </span>
        </div>
      </div>
    </Link>
  );
}

/** House briefs show the house and date. Practice briefs show the type instead. */
/** Practice briefs belong to Sonant, or to the composer who generated them. */
function isPractice(brief: BriefCard) {
  return !!brief.mine || brief.house === 'Sonant' || !brief.house;
}

function cardMeta(brief: BriefCard) {
  const practice = isPractice(brief);
  const parts = practice ? [brief.mine ? 'Yours' : null, MODE_LABELS[brief.mode]] : [brief.house];
  return [...parts, postedLabel(brief.createdAt)].filter(Boolean).join(' · ');
}

export function Card({ brief, admin = false }: { brief: BriefCard; admin?: boolean }) {
  return (
    <Link
      href={`/briefs/${brief.id}`}
      className="group flex flex-col h-full rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden transition-colors hover:border-[var(--border-hover)]"
    >
      <Cover brief={brief} admin={admin} className="aspect-[16/10]" />
      <div className="p-4 flex flex-col gap-2.5 flex-1">
        <div className="flex items-center justify-between gap-3 text-[12px] text-[var(--text-dim)] min-h-6">
          <span className="truncate">{cardMeta(brief)}</span>
          <CardPill brief={brief} />
        </div>
        <h3 className="text-[16px] font-semibold tracking-[-0.02em] leading-snug">{brief.title}</h3>
        <div className="mt-auto pt-1">
          <Tags brief={brief} />
        </div>
      </div>
    </Link>
  );
}

function Row({ brief }: { brief: BriefCard }) {
  return (
    <Link
      href={`/briefs/${brief.id}`}
      className="row-hover grid grid-cols-[56px_minmax(0,1fr)_auto] md:grid-cols-[56px_minmax(0,1fr)_minmax(0,260px)_110px] gap-4 items-center px-4 py-3"
    >
      <span className="relative block w-14 h-10 rounded-lg overflow-hidden bg-[var(--bg-elevated)]">
        <BriefArt seed={brief.id} text={brief.artText} genres={brief.genres} moods={brief.moods} size="sm" closed={brief.closed} variant={isPractice(brief) ? 'washes' : 'diamond'} />
      </span>
      <span className="text-[14px] font-medium truncate">{brief.title}</span>
      <span className="hidden md:block">
        <Tags brief={brief} />
      </span>
      <span className="text-[12px] text-[var(--text-dim)] text-right">
        {cardMeta(brief)}
      </span>
    </Link>
  );
}

/* ---------------- Filters ---------------- */

function tally(values: string[][]) {
  const counts = new Map<string, { label: string; n: number }>();
  for (const list of values) {
    const seen = new Set<string>();
    for (const raw of list) {
      const k = norm(raw);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const cur = counts.get(k);
      counts.set(k, { label: cur?.label ?? titleCase(raw), n: (cur?.n ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

/* ---------------- Grid ---------------- */

export default function BriefGrid({
  briefs: given,
  feature = false,
  filters = false,
  admin = false,
  sound = null,
  startForYou = false,
  askSound = true,
  browse = false,
  emptyText = 'No open requests right now. New ones land here first.',
}: {
  briefs: BriefCard[];
  /** False for the homepage's plain row of cards. */
  showTabs?: boolean;
  /** Give a starred brief the wide treatment in the All view. */
  feature?: boolean;
  /** The search and filter bar. */
  filters?: boolean;
  /** Show the feature star on every card. */
  admin?: boolean;
  /** The viewer's sound, when signed in. Null hides For you. */
  sound?: { genres: string[]; moods: string[] } | null;
  /** Open on For you, with your sound picked, as after the welcome step. */
  startForYou?: boolean;
  /** Show the "Tell us what you write" card to a composer with no sound. Off for admins and house staff. */
  askSound?: boolean;
  /** Show the Browse by genre tiles above the list (Practice only, so the pages read differently). */
  browse?: boolean;
  emptyText?: string;
}) {
  // Every tag in the shared words, so what a card shows is what the menus offer.
  const briefs = useMemo(
    () => given.map((b) => ({ ...b, genres: canonTags(b.genres), moods: canonTags(b.moods) })),
    [given]
  );
  const hasSound = !!sound && sound.genres.length + sound.moods.length > 0;
  const opensForYou = startForYou && hasSound;
  const [view, setView] = useState<'foryou' | 'all'>(opensForYou ? 'foryou' : 'all');
  const [query, setQuery] = useState('');
  const [genres, setGenres] = useState<string[]>(opensForYou && sound ? [...sound.genres] : []);
  const [moods, setMoods] = useState<string[]>(opensForYou && sound ? [...sound.moods] : []);
  const [media, setMedia] = useState<string[]>([]);
  const [vocals, setVocals] = useState<string[]>([]);
  const [allChips, setAllChips] = useState(false);

  /** Counts from the briefs, plus anything picked that no brief uses yet, so every pick shows in its menu. */
  const withPicked = (options: { label: string; n: number }[], picked: string[]) => {
    const have = new Set(options.map((o) => norm(o.label)));
    return [...options, ...picked.filter((p) => !have.has(norm(p))).map((label) => ({ label, n: 0 }))];
  };
  const genreOptions = withPicked(useMemo(() => tally(briefs.map((b) => b.genres)), [briefs]), genres);
  const moodOptions = withPicked(useMemo(() => tally(briefs.map((b) => b.moods ?? [])), [briefs]), moods);
  const mediaOptions = useMemo(() => tally(briefs.map((b) => (MODE_LABELS[b.mode] ? [MODE_LABELS[b.mode]] : []))), [briefs]);
  const vocalOptions = useMemo(() => tally(briefs.map((b) => (b.vocals ? [b.vocals] : []))), [briefs]);

  const words = norm(query).split(/\s+/).filter(Boolean);
  const has = (list: string[] | undefined, tag: string) => (list ?? []).some((t) => norm(t) === norm(tag));
  const filtering = words.length > 0 || genres.length + moods.length + media.length + vocals.length > 0;

  // Search, medium and vocals first. Genre and mood then match any one picked in each.
  const base = briefs.filter((b) => {
    if (words.length) {
      const hay = norm([b.title, b.logline, ...b.genres, ...(b.moods ?? []), ...(b.references ?? [])].join(' '));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    if (media.length && !media.some((m) => MODE_LABELS[b.mode] === m)) return false;
    if (vocals.length && !(b.vocals && (vocals.includes(b.vocals) || b.vocals === 'Either'))) return false;
    return true;
  });
  const fitsTags = (b: BriefCard) =>
    (genres.length === 0 || genres.some((g) => has(b.genres, g))) && (moods.length === 0 || moods.some((m) => has(b.moods, m)));
  const matches = base.filter(fitsTags);

  const forYou = view === 'foryou' && genres.length + moods.length > 0;
  const picked = { genres, moods };
  const scored = genres.length + moods.length > 0 ? matches.map((b) => ({ ...b, fit: soundMatches(picked, b) })) : matches;
  const ordered = forYou
    ? [...scored].sort((a, b) => (b.fit?.length ?? 0) - (a.fit?.length ?? 0) || b.createdAt.localeCompare(a.createdAt))
    : scored;
  const fits = ordered;
  const others = forYou ? base.filter((b) => !fitsTags(b)) : [];
  const [lead, ...rest] = fits;
  const showFeature = feature && !forYou && !filtering && lead?.featured;
  const grid = showFeature ? rest : fits;

  /** For you picks your sound in the Genre and Mood menus. All clears them. */
  function pick(id: 'foryou' | 'all') {
    setView(id);
    setAllChips(false);
    setGenres(id === 'foryou' && sound ? [...sound.genres] : []);
    setMoods(id === 'foryou' && sound ? [...sound.moods] : []);
  }
  /** Emptying both menus while on For you drops back to All. */
  function setTags(kind: 'genres' | 'moods', next: string[]) {
    (kind === 'genres' ? setGenres : setMoods)(next);
    const other = kind === 'genres' ? moods : genres;
    if (view === 'foryou' && next.length + other.length === 0) setView('all');
  }

  const chips = [
    ...genres.map((v) => ({ v, k: 'g', clear: () => setTags('genres', genres.filter((x) => x !== v)) })),
    ...moods.map((v) => ({ v, k: 'm', clear: () => setTags('moods', moods.filter((x) => x !== v)) })),
    ...media.map((v) => ({ v, k: 'd', clear: () => setMedia(media.filter((x) => x !== v)) })),
    ...vocals.map((v) => ({ v, k: 'v', clear: () => setVocals(vocals.filter((x) => x !== v)) })),
  ];
  const CHIPS_SHOWN = 5;
  const hiddenChips = allChips ? 0 : Math.max(0, chips.length - CHIPS_SHOWN);
  function clearAll() {
    setQuery('');
    setMedia([]);
    setVocals([]);
    pick('all');
  }

  return (
    <div>
      {filters && askSound && sound && !hasSound && (
        <Link
          href={`/welcome?next=${encodeURIComponent('/practice?view=foryou')}`}
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-4 hover:border-[var(--border-hover)] transition-colors"
        >
          <span>
            <span className="block text-[14px] font-medium">Tell us what you write</span>
            <span className="block text-[13px] text-[var(--text-muted)]">Pick a few genres and moods, and briefs that fit you come first.</span>
          </span>
          <span className="shrink-0 text-[13px] text-[var(--text-primary)]">Pick your sound →</span>
        </Link>
      )}
      {filters && (
        <div className="mb-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {sound && (
              <div className="inline-flex p-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)]" role="tablist">
                {(
                  [
                    ['foryou', 'For you'],
                    ['all', `All ${briefs.length}`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={view === id}
                    onClick={() => pick(id)}
                    className={`h-8 px-3.5 rounded-full text-[13px] transition-colors ${
                      view === id ? 'bg-[var(--accent)] text-[#0A0A0A] font-medium' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <label className="basis-full sm:basis-auto flex-1 min-w-[220px] flex items-center gap-2.5 h-10 px-3.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] focus-within:border-[var(--signal-line)] focus-within:ring-4 focus-within:ring-[var(--signal-soft)] transition-colors">
              <IconSearch size={15} className="text-[var(--text-dim)] shrink-0" />
              <span className="sr-only">Search briefs</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles, genres, moods, or reference artists"
                className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[16px] sm:text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)]"
              />
            </label>
            {/* On a phone the search gets its own line and the filters share the next one evenly. */}
            <div className="w-full flex gap-2 sm:contents">
              <FilterMenu label="Genre" options={genreOptions} value={genres} onChange={(v) => setTags('genres', v)} searchable stretch />
              <FilterMenu label="Mood" options={moodOptions} value={moods} onChange={(v) => setTags('moods', v)} searchable stretch />
              {mediaOptions.length > 1 && <FilterMenu label="Medium" options={mediaOptions} value={media} onChange={setMedia} stretch alignEnd />}
              {vocalOptions.length > 1 && <FilterMenu label="Vocals" options={vocalOptions} value={vocals} onChange={setVocals} stretch alignEnd />}
            </div>
          </div>

          {(view === 'foryou' || chips.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-muted)] min-h-7">
              {view === 'foryou' && !hasSound && (
                <span className="mr-auto">
                  <Link href="/dashboard?tab=profile#sound" className="text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--signal)]">
                    Pick your sound
                  </Link>{' '}
                  to see the best fits first.
                </span>
              )}
              {chips.slice(0, chips.length - hiddenChips).map((c) => (
                <button
                  key={`${c.k}-${c.v}`}
                  type="button"
                  onClick={c.clear}
                  className="inline-flex items-center gap-1.5 h-7 pl-3 pr-2 rounded-full bg-[var(--bg-elevated)] text-[12px] text-[var(--text-primary)] hover:bg-[#1F1F1F]"
                  aria-label={`Remove ${c.v}`}
                >
                  {c.v} <IconClose size={10} />
                </button>
              ))}
              {hiddenChips > 0 && (
                <button
                  type="button"
                  onClick={() => setAllChips(true)}
                  className="h-7 px-3 rounded-full border border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  +{hiddenChips} more
                </button>
              )}
              {chips.length > 0 && (
                <button type="button" onClick={clearAll} className="h-7 px-2 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  Clear
                </button>
              )}
              {forYou && (
                <Link
                  href="/dashboard?tab=profile#sound"
                  className="ml-auto h-7 inline-flex items-center px-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4"
                >
                  Edit your sound
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {matches.length + others.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center text-[14px] text-[var(--text-muted)]">
          {filtering ? (
            <>
              Nothing matches that.{' '}
              <button type="button" onClick={clearAll} className="text-[var(--text-primary)] underline underline-offset-4">
                Clear filters
              </button>
            </>
          ) : (
            emptyText
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {forYou && fits.length > 0 && (
            <p className="text-[13px] text-[var(--text-muted)]">
              {fits.length} {fits.length === 1 ? 'brief fits' : 'briefs fit'} your sound
            </p>
          )}
          {browse && filters && !filtering && view === 'all' && genreOptions.length > 3 && (
            <section aria-label="Browse by genre" className="mb-4">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-3">Browse by genre</h2>
              {/* Big type over the genre's own colours. Tapping one filters to it. */}
              <ul className="-mx-5 px-5 scroll-px-5 md:mx-0 md:px-0 md:scroll-px-0 flex gap-3 overflow-x-auto snap-x snap-mandatory app-scroll pb-1">
                {genreOptions
                  .filter((o) => o.n > 0)
                  .slice(0, 10)
                  .map((o) => (
                    <li key={o.label} className="snap-start shrink-0">
                      <button
                        type="button"
                        onClick={() => setTags('genres', [o.label])}
                        className="group relative block w-[140px] sm:w-[168px] aspect-square rounded-2xl overflow-hidden border border-[var(--border-card)] text-left"
                      >
                        <span className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.06]">
                          <TrackArt genres={[o.label]} seed={o.label} size="md" variant="washes" />
                        </span>
                        <span className="absolute inset-x-0 top-0 p-3.5 text-[20px] sm:text-[22px] font-semibold leading-[1.05] tracking-[-0.02em] text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.35)]">
                          {o.label}
                        </span>
                        <span className="absolute bottom-3 left-3.5 text-[12px] text-white/80">
                          {o.n} {o.n === 1 ? 'brief' : 'briefs'}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          )}
          {showFeature && <FeatureCard brief={lead} admin={admin} />}
          {grid.length > 0 && (
            <ul className={`grid gap-3 sm:grid-cols-2 ${filters ? 'lg:grid-cols-3 2xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
              {grid.map((brief) => (
                <li key={brief.id}>
                  <Card brief={brief} admin={admin} />
                </li>
              ))}
            </ul>
          )}
          {forYou && fits.length === 0 && (
            <p className="text-[14px] text-[var(--text-muted)]">Nothing open fits your sound right now. Here is everything else.</p>
          )}
          {others.length > 0 && (
            <section className="mt-6">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] mb-3">Outside your usual</h2>
              <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
                {others.map((b) => (
                  <Row key={b.id} brief={b} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
