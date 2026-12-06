'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import FilterMenu from '@/components/FilterMenu';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { IconBriefs, IconSearch } from '@/components/shell/icons';
import { catalogPartnerById } from '@/lib/partners';
import { norm, titleCase } from '@/lib/sound';
import { openTrackPanel, rememberTrack } from '@/lib/track-panel';
import type { ReviewItem } from '@/lib/review-items';

/** What still needs doing on an accepted track, as small lights. */
type Light = 'on' | 'off' | 'na';
const linkLight = (i: ReviewItem): Light => (i.catalogLink ? 'on' : 'off');
const stemsLight = (i: ReviewItem): Light => (i.composerInfo?.stemsUrl ? 'on' : i.composerInfo?.noStems ? 'na' : 'off');
const LINK_LABEL: Record<Light, string> = { on: 'In the catalog', off: 'No catalog link', na: '' };
const STEMS_LABEL: Record<Light, string> = { on: 'Stems linked', off: 'No stems yet', na: 'No stems needed' };

function Dot({ light, label }: { light: Light; label: string }) {
  const color = light === 'on' ? 'var(--positive)' : light === 'off' ? 'var(--warning)' : 'var(--text-dimmer)';
  return (
    <span className="inline-flex w-10 justify-center" title={label} aria-label={label}>
      <span className="w-2 h-2 rounded-full" style={{ background: color }} />
    </span>
  );
}

type Bpm = { mode: 'exact' | 'range'; exact: string; min: string; max: string };
const NO_BPM: Bpm = { mode: 'exact', exact: '', min: '', max: '' };

function bpmActive(b: Bpm) {
  return b.mode === 'exact' ? !!b.exact : !!(b.min || b.max);
}

function bpmMatches(b: Bpm, bpm: number | null | undefined) {
  if (!bpmActive(b)) return true;
  if (!bpm) return false;
  if (b.mode === 'exact') return Math.round(bpm) === Math.round(Number(b.exact));
  return (!b.min || bpm >= Number(b.min)) && (!b.max || bpm <= Number(b.max));
}

/** Tempo, the way sample libraries do it: one exact BPM, or a range between two. */
function BpmMenu({ value, onChange, low, high }: { value: Bpm; onChange: (b: Bpm) => void; low: number; high: number }) {
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = bpmActive(value);
  const label = !active ? 'BPM' : value.mode === 'exact' ? `${value.exact} BPM` : `${value.min || low}–${value.max || high} BPM`;
  const digits = (v: string) => v.replace(/[^\d]/g, '').slice(0, 3);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const field = 'w-full h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-card)] text-[16px] sm:text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)] focus:outline-none focus:border-[var(--signal-line)]';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={(e) => {
          setFlip(e.currentTarget.getBoundingClientRect().left + 264 > window.innerWidth);
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className={`h-10 px-3.5 rounded-full border text-[13px] flex items-center gap-2 whitespace-nowrap transition-colors ${
          active
            ? 'border-[var(--signal-line)] text-[var(--text-primary)] bg-[var(--signal-soft)]'
            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--border-hover)]'
        }`}
      >
        {label}
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className={`absolute ${flip ? 'right-0' : 'left-0'} top-full mt-2 z-30 w-64 p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl animate-rise`}>
          <div className="grid grid-cols-2 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-card)] mb-3">
            {(['exact', 'range'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ ...value, mode: m })}
                aria-pressed={value.mode === m}
                className={`h-7 rounded-full text-[12px] transition-colors ${value.mode === m ? 'bg-[var(--accent)] text-[#0A0A0A] font-medium' : 'text-[var(--text-muted)]'}`}
              >
                {m === 'exact' ? 'Exact' : 'Range'}
              </button>
            ))}
          </div>
          {value.mode === 'exact' ? (
            <input autoFocus inputMode="numeric" value={value.exact} onChange={(e) => onChange({ ...value, exact: digits(e.target.value) })} placeholder={`e.g. ${low}`} aria-label="BPM" className={field} />
          ) : (
            <div className="flex items-center gap-2">
              <input autoFocus inputMode="numeric" value={value.min} onChange={(e) => onChange({ ...value, min: digits(e.target.value) })} placeholder={String(low)} aria-label="Lowest BPM" className={field} />
              <span className="text-[var(--text-dim)]">to</span>
              <input inputMode="numeric" value={value.max} onChange={(e) => onChange({ ...value, max: digits(e.target.value) })} placeholder={String(high)} aria-label="Highest BPM" className={field} />
            </div>
          )}
          <p className="mt-2 text-[12px] text-[var(--text-dim)]">
            Tracks here run {low === high ? `${low}` : `${low} to ${high}`} BPM.
          </p>
          {active && (
            <button type="button" onClick={() => onChange(NO_BPM)} className="mt-2 w-full h-8 rounded-xl text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]">
              Clear BPM
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The house's tags, or the composer's own until the house sets some. */
function tagsOf(i: ReviewItem) {
  return i.savedTags ?? { genres: i.composerInfo?.genres ?? [], moods: i.composerInfo?.moods ?? [] };
}

function tally(items: ReviewItem[], pick: (i: ReviewItem) => string[]) {
  const counts = new Map<string, { label: string; n: number }>();
  for (const i of items)
    for (const v of new Set(pick(i).map(norm))) {
      const label = counts.get(v)?.label ?? titleCase(pick(i).find((x) => norm(x) === v) ?? v);
      counts.set(v, { label, n: (counts.get(v)?.n ?? 0) + 1 });
    }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

export default function CatalogList({ items, showHouse }: { items: ReviewItem[]; showHouse: boolean }) {
  const player = useAudioPlayer();
  const [query, setQuery] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [briefs, setBriefs] = useState<string[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [vocals, setVocals] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [bpm, setBpm] = useState<Bpm>(NO_BPM);

  const genreOptions = useMemo(() => tally(items, (i) => tagsOf(i).genres), [items]);
  const moodOptions = useMemo(() => tally(items, (i) => tagsOf(i).moods), [items]);
  const briefOptions = useMemo(() => tally(items, (i) => [i.projectName]), [items]);
  const stateOptions = useMemo(
    () => tally(items, (i) => [LINK_LABEL[linkLight(i)], STEMS_LABEL[stemsLight(i)]].filter(Boolean)),
    [items],
  );
  const keyOptions = useMemo(() => tally(items, (i) => (i.composerInfo?.key ? [i.composerInfo.key] : [])), [items]);
  const bpms = items.map((i) => i.composerInfo?.bpm).filter((b): b is number => !!b);
  const vocalOptions = useMemo(() => tally(items, (i) => (i.composerInfo?.vocals ? [i.composerInfo.vocals] : [])), [items]);

  const shown = items.filter((i) => {
    const q = query.trim().toLowerCase();
    if (q && !`${i.trackTitle} ${i.composerName} ${i.composerEmail} ${i.projectName}`.toLowerCase().includes(q)) return false;
    const t = tagsOf(i);
    const g = new Set(t.genres.map(norm));
    const m = new Set(t.moods.map(norm));
    if (!genres.every((x) => g.has(norm(x))) || !moods.every((x) => m.has(norm(x)))) return false;
    if (briefs.length && !briefs.some((b) => norm(b) === norm(i.projectName))) return false;
    const lights = [LINK_LABEL[linkLight(i)], STEMS_LABEL[stemsLight(i)]].map(norm);
    if (states.length && !states.every((s) => lights.includes(norm(s)))) return false;
    if (vocals.length && !vocals.some((v) => norm(v) === norm(i.composerInfo?.vocals ?? ''))) return false;
    if (keys.length && !keys.some((k) => norm(k) === norm(i.composerInfo?.key ?? ''))) return false;
    if (!bpmMatches(bpm, i.composerInfo?.bpm)) return false;
    return true;
  });

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-16 text-center">
        <p className="text-[17px] font-semibold tracking-[-0.015em]">Nothing accepted yet</p>
        <p className="mt-2 text-[14px] text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
          Tracks you accept from the review queue collect here, with their stems, sign-on, and catalog link.
        </p>
      </div>
    );
  }

  return (
    <div>
      <label className="flex items-center gap-2.5 h-11 px-4 mb-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] focus-within:border-[var(--signal-line)]">
        <IconSearch size={15} className="text-[var(--text-dim)] shrink-0" />
        <span className="sr-only">Search tracks</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search track, composer, or brief"
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[16px] sm:text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)]"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <FilterMenu label="Genre" options={genreOptions} value={genres} onChange={setGenres} searchable />
        <FilterMenu label="Mood" options={moodOptions} value={moods} onChange={setMoods} searchable />
        {bpms.length > 0 && <BpmMenu value={bpm} onChange={setBpm} low={Math.min(...bpms)} high={Math.max(...bpms)} />}
        <FilterMenu label="Key" options={keyOptions} value={keys} onChange={setKeys} />
        {vocalOptions.length > 1 && <FilterMenu label="Vocals" options={vocalOptions} value={vocals} onChange={setVocals} />}
        <FilterMenu label="Brief" options={briefOptions} value={briefs} onChange={setBriefs} searchable />
        <FilterMenu label="Status" options={stateOptions} value={states} onChange={setStates} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[var(--text-dim)]">
        <span className="tabular-nums text-[13px]">
          {shown.length === items.length ? `${items.length} ${items.length === 1 ? 'track' : 'tracks'}` : `${shown.length} of ${items.length} tracks`}
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[var(--positive)]" /> Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[var(--warning)]" /> To do
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center text-[14px] text-[var(--text-muted)]">Nothing matches that.</p>
      ) : (
        <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
          <li className="flex items-center gap-3 md:gap-4 px-3 md:px-4 h-9 text-[12px] text-[var(--text-dim)]" aria-hidden="true">
            <span className="w-10 shrink-0" />
            <span className="min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-x-4">
              <span>Track</span>
              <span className="hidden md:block">Brief</span>
              <span className="hidden md:block">Sound</span>
              <span className="justify-self-end flex items-center gap-1">
                <span className="w-10 text-center" title="Catalog link">Link</span>
                <span className="w-10 text-center" title="Stems">Stems</span>
              </span>
            </span>
          </li>
          {shown.map((i) => {
            const playing = player.isPlaying && player.track?.submissionId === i.id;
            const t = tagsOf(i);
            const facts = [i.composerInfo?.bpm ? `${i.composerInfo.bpm} BPM` : null, i.composerInfo?.key || null].filter(Boolean).join(' · ');
            return (
              <li key={i.id} className="flex items-center gap-3 md:gap-4 px-3 md:px-4 py-3 row-hover">
                <button
                  type="button"
                  disabled={!i.audioUrl}
                  onClick={() =>
                    playing
                      ? player.pause()
                      : i.audioUrl &&
                        (rememberTrack(i), player.play({ url: i.audioUrl, fileName: i.trackTitle, briefId: i.briefId, briefName: i.projectName, submissionId: i.id }))
                  }
                  aria-label={playing ? 'Pause' : `Play ${i.trackTitle}`}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
                    playing
                      ? 'bg-[var(--signal)] text-[#0A0A0A]'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)]'
                  }`}
                >
                  <PlayPauseIcon playing={playing} size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => openTrackPanel(i.id, i)}
                  className="min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-x-4 items-center text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium truncate">{i.trackTitle}</span>
                    <span className="block text-[12px] text-[var(--text-dim)] truncate">
                      {i.composerName || i.composerEmail}
                      {facts && <span className="md:hidden"> · {facts}</span>}
                    </span>
                  </span>
                  <span className="hidden md:flex items-center gap-1.5 min-w-0 text-[13px] text-[var(--text-secondary)]">
                    <IconBriefs size={13} className="shrink-0 text-[var(--text-dim)]" />
                    <span className="truncate">
                      {i.projectName}
                      {showHouse ? <span className="text-[var(--text-dim)]"> · {catalogPartnerById(i.catalogId)?.name ?? 'Sonant'}</span> : null}
                    </span>
                  </span>
                  <span className="hidden md:block min-w-0">
                    <span className="block text-[13px] text-[var(--text-secondary)] truncate">{[...t.genres, ...t.moods].map(titleCase).join(', ') || 'No tags yet'}</span>
                    {facts && <span className="block text-[12px] text-[var(--text-dim)] truncate tabular-nums">{facts}</span>}
                  </span>
                  <span className="justify-self-end flex items-center gap-1">
                    <Dot light={linkLight(i)} label={LINK_LABEL[linkLight(i)]} />
                    <Dot light={stemsLight(i)} label={STEMS_LABEL[stemsLight(i)]} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
