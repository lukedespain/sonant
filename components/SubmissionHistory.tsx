'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmptyState, SectionHeader, StatusPill, btn, inputClass, textareaClass } from '@/components/ui';
import FilterMenu from '@/components/FilterMenu';
import QueueKeys from '@/components/QueueKeys';
import { BpmMenu, Dot, NO_BPM, bpmMatches, type Bpm, type Light } from '@/components/TrackFilters';
import TagPicker from '@/components/TagPicker';
import { GENRE_OPTIONS, MOOD_OPTIONS, norm, titleCase } from '@/lib/sound';
import type { TrackInfo } from '@/lib/track-info';
import { hostOf, type RecordEntry } from '@/lib/track-record';
import TrackArt from '@/components/TrackArt';
import type { SplitsSummary } from '@/lib/splits';
import SplitsTable, { codesLine, splitsState, writerNames } from '@/components/SplitsTable';
import {
  IconBriefs,
  IconCheck,
  IconChevronLeft,
  IconClose,
  IconArrowUpRight,
  IconDownload,
  IconMessage,
  IconSearch,
  IconWaveform,
} from '@/components/shell/icons';

export type SubmissionItem = {
  id: string;
  briefId: string;
  briefCodename: string;
  briefImage?: string | null;
  briefArtText?: string;
  trackName?: string | null;
  briefType?: string;
  /** The house it went to. */
  houseName?: string;
  delivery?: 'upload' | 'disco';
  status: string;
  feedback: string | null;
  createdAt: string;
  /** Accepted, but the composer still has to sign on. */
  needsSignature?: boolean;
  /** Signed to this house on exclusive terms. */
  lockedTo?: string | null;
  /** Where the house put it in their catalog, once they share the link. */
  catalogLink?: string | null;
  /** The track's own record, for a track sent straight to a request. */
  info?: TrackInfo;
  /** Who wrote it and whether co-writers confirmed, once signed on. */
  splits?: SplitsSummary | null;
  /** New files sent after signing on, oldest first. */
  fileChanges?: RecordEntry[];
  /** Which version of the track this was, once there is more than one. */
  version?: number;
  /** Passed on, and a later version went to the same brief since. */
  superseded?: boolean;
  /** Passed on, and a new version can go back to the brief. */
  canRework?: boolean;
};

type Filter = 'all' | 'unsent' | 'review' | 'accepted' | 'closed';

import { composerStatus, isProject } from '@/lib/submission-status';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon, { REVEAL } from '@/components/PlayPauseIcon';
import type { LibraryRow } from '@/app/dashboard/DashboardView';
import { temporaryLinkProblem } from '@/lib/files-link';
import AddStemsDialog from '@/components/tracks/AddStemsDialog';
import DeleteTrackButton from '@/components/tracks/DeleteTrackButton';
import { ComposerVersions, NewVersionButton } from '@/components/tracks/TrackVersions';

export { composerStatus, isProject };

/** Stems only matter on catalog tracks still in play, uploaded to Sonant. */
function wantsStems(sub: SubmissionItem) {
  return sub.delivery !== 'disco' && !isProject(sub) && sub.briefType !== 'community' && sub.status !== 'not_accepted';
}

function trackTitle(sub: SubmissionItem) {
  if (sub.trackName) return sub.trackName.replace(/\.[^/.]+$/, '');
  if (sub.delivery === 'disco') return 'Delivered via DISCO';
  return 'Untitled track';
}

// UTC, so the server and the browser print the same date.
function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** A track's tile, painted from its genres and moods. */
function Artwork({ dna, seed, size = 40 }: { dna: { genres: string[]; moods: string[] } | null | undefined; seed: string; size?: number }) {
  return (
    <span
      className="relative shrink-0 rounded-lg overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-card)] flex items-center justify-center text-[var(--text-dim)]"
      style={{ width: size, height: size }}
    >
      <TrackArt genres={dna?.genres} moods={dna?.moods} seed={seed} size={size > 48 ? 'md' : 'sm'} />
    </span>
  );
}

/** Where a version went, in words: the house and what kind of brief. */
function kindLabel(sub: { briefType?: string; houseName?: string }) {
  if (isProject(sub)) return sub.houseName && sub.houseName !== 'Sonant' ? `${sub.houseName} · Client project` : 'Client project';
  if (sub.briefType === 'community') return 'Practice brief';
  return sub.houseName ? `${sub.houseName} · Library brief` : 'Library brief';
}

type Status = { label: string; tone: React.ComponentProps<typeof StatusPill>['tone']; pulse?: boolean };

type Row = {
  key: string;
  title: string;
  artSeed: string;
  artText?: string;
  /** The house it went to, or null if it has not gone anywhere. */
  house: string | null;
  /** The brief it went to, and how many others. */
  brief: { title: string; more: number } | null;
  date: string;
  status: Status;
  bucket: Exclude<Filter, 'all'>;
  /** Open requests a track that has not gone anywhere would suit. */
  fits: number;
  play: { query: string; name: string; briefId: string; briefName: string } | null;
  open: OpenTarget;
  /** A track with no stems yet: where to save them. */
  needsStems: { endpoint: string } | null;
  /** The track's DNA, for the sound column and filters. */
  info: TrackInfo | null;
  /** Writer splits, from whichever send was signed. */
  splits: SplitsSummary | null;
  /** Where it lives: houses that hold it, every house it went to, and how many briefs of each kind. */
  lives: Lives;
};

type Lives = { houses: string[]; sentTo: string[]; library: number; custom: number; practice: number };

function livesOf(sends: SubmissionItem[], lockedTo?: string | null): Lives {
  const uniq = (xs: string[]) => [...new Set(xs)];
  const briefs = (pick: (s: SubmissionItem) => boolean) => new Set(sends.filter(pick).map((s) => s.briefId)).size;
  const houseOf = (s: SubmissionItem) => (s.houseName && s.houseName !== 'Sonant' ? s.houseName : 'Sonant');
  const held = sends.filter((s) => s.status === 'accepted' && !isProject(s) && s.briefType !== 'community' && !s.needsSignature).map(houseOf);
  return {
    houses: lockedTo ? [lockedTo] : uniq(held),
    sentTo: uniq(sends.filter((s) => s.briefType !== 'community').map(houseOf)),
    library: briefs((s) => !isProject(s) && s.briefType !== 'community'),
    custom: briefs(isProject),
    practice: briefs((s) => s.briefType === 'community'),
  };
}

function briefCount(l: Lives) {
  const n = (count: number, word: string) => (count ? `${count} ${word}${count === 1 ? '' : 's'}` : null);
  return [n(l.library, 'library brief'), n(l.custom, 'client project'), n(l.practice, 'practice brief')].filter(Boolean).join(' · ');
}

/** What the side panel shows: a track in My music, one of its sends, or a track sent straight to a request. */
type OpenTarget = { track: string | null; sub: string | null };

function bucketFor(status: string): Row['bucket'] {
  if (status === 'accepted') return 'accepted';
  if (status === 'not_accepted' || status === 'withdrawn') return 'closed';
  return 'review';
}

/** A track's play button. Fetches a fresh link, then plays in the player bar. */
function PlayButton({
  play,
  size = 40,
  anchor,
  action,
  art,
  reveal,
}: {
  play: NonNullable<Row['play']>;
  size?: number;
  anchor?: string;
  action?: string;
  art?: { genres?: string[]; moods?: string[]; seed: string };
  /** In lists: hidden until the row is hovered, so the artwork shows clean. Stays up while it plays. */
  reveal?: boolean;
}) {
  const { track, isPlaying, play: start, pause } = useAudioPlayer();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = !!url && track?.url === url && isPlaying;

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (on) return pause();
    let next = url;
    if (!next) {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/tracks/play?${play.query}`);
        const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !json.url) throw new Error(json.error ?? 'Could not load the track.');
        next = json.url;
        setUrl(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the track.');
        return;
      } finally {
        setLoading(false);
      }
    }
    start({
      url: next,
      fileName: play.name,
      briefId: play.briefId,
      briefName: play.briefName,
      dnaAnchor: anchor,
      art: art ? { genres: art.genres ?? [], moods: art.moods ?? [], seed: art.seed } : undefined,
    });
  }

  return (
    <button
      type="button"
      data-action={action}
      onClick={(e) => void toggle(e)}
      aria-label={on ? `Pause ${play.name}` : `Play ${play.name}`}
      title={error ?? undefined}
      className={`group/play absolute inset-0 flex items-center justify-center ${size > 48 ? 'rounded-xl' : 'rounded-lg'} ${reveal && !on && !loading ? REVEAL : 'bg-black/15'} hover:bg-black/30! transition-[opacity,background-color] duration-200 ${error ? 'text-white/50' : 'text-white'}`}
      style={{ width: size, height: size }}
    >
      {/* Just the icon over the art, so the artwork stays in view, playing or not. */}
      <span className="flex items-center justify-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform group-hover/play:scale-110">
        {loading ? (
          <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
        ) : (
          <PlayPauseIcon playing={on} size={size > 48 ? 14 : 11} />
        )}
      </span>
    </button>
  );
}

/** Saves the track's file. Fetches a fresh download link first. */
function DownloadButton({ query, name, variant = 'icon' }: { query: string; name: string; variant?: 'icon' | 'button' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tracks/play?${query}&download=1`);
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error ?? 'Could not download the track.');
      const a = document.createElement('a');
      a.href = json.url;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download the track.');
    } finally {
      setBusy(false);
    }
  }

  if (variant === 'button') {
    return (
      <button type="button" onClick={(e) => void save(e)} disabled={busy} title={error ?? undefined} className={btn('secondary', 'md')}>
        <IconDownload size={14} /> {busy ? 'Preparing…' : error ? 'Try again' : 'Download'}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => void save(e)}
      disabled={busy}
      aria-label={`Download ${name}`}
      title={error ?? 'Download'}
      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--accent-soft)] disabled:opacity-50 ${
        error ? 'text-[var(--danger)]' : 'text-[var(--text-dim)] hover:text-[var(--text-primary)]'
      }`}
    >
      {busy ? <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <IconDownload size={15} />}
    </button>
  );
}

/** A co-writer said the split is wrong: the composer has to sort it out. */
const SPLIT_FLAGGED: Status = { label: 'Split flagged', tone: 'warning' };

function libraryStatus(t: LibraryRow): Status {
  if (t.lockedTo) return { label: 'Exclusive', tone: 'positive' };
  if (t.latest?.project) {
    // Being worked on for a client: say so until the client decides.
    const s = composerStatus({ status: t.latest.status, briefType: 'client' });
    return t.latest.status === 'accepted' || t.latest.status === 'not_accepted' ? s : { label: 'In a client project', tone: 'info' };
  }
  if (t.latest) return composerStatus({ status: t.latest.status, briefType: 'catalog' });
  if (t.fits > 0) return { label: `Fits ${t.fits} ${t.fits === 1 ? 'brief' : 'briefs'}`, tone: 'live' };
  return { label: 'Not sent yet', tone: 'muted' };
}

export default function SubmissionHistory({
  items,
  tracks = [],
  view = 'music',
  composerName = '',
}: {
  items: SubmissionItem[];
  tracks?: LibraryRow[];
  view?: 'music' | 'submissions';
  /** The composer's own name, shown under each track with any co-writers. */
  composerName?: string;
}) {
  const [openTarget, setOpenTarget] = useState<OpenTarget | null>(null);
  const [stemsFor, setStemsFor] = useState<{ endpoint: string; title: string } | null>(null);

  // One row per track: tracks in My music carry the versions they were sent as.
  const rows = useMemo<Row[]>(() => {
    const underTrack = new Set(tracks.flatMap((t) => t.submissionIds));
    const flagged = new Set(items.filter((s) => splitsState(s.splits) === 'flagged').map((s) => s.id));
    const library: Row[] = tracks.map((t) => {
      const latest = t.latest;
      return {
        key: `t-${t.id}`,
        title: t.title,
        artSeed: latest?.briefId ?? t.id,
        house: latest?.house ?? null,
        brief: latest ? { title: latest.briefTitle, more: Math.max(0, t.sentCount - 1) } : null,
        date: latest?.at ?? t.createdAt,
        status: t.submissionIds.some((id) => flagged.has(id)) ? SPLIT_FLAGGED : libraryStatus(t),
        // Accepted into a catalog stays Accepted, even while a later project demo is out with a client.
        bucket: t.inCatalog ? 'accepted' : latest ? bucketFor(latest.status) : 'unsent',
        fits: t.fits,
        play: { query: `track=${encodeURIComponent(t.id)}`, name: t.title, briefId: latest?.briefId ?? '', briefName: latest?.briefTitle ?? 'My music' },
        open: { track: t.id, sub: t.submissionIds.length === 1 ? t.submissionIds[0] : null },
        needsStems: t.info.stems === 'missing' ? { endpoint: t.info.endpoint } : null,
        info: t.info,
        lives: livesOf(items.filter((s) => t.submissionIds.includes(s.id)), t.lockedTo),
        splits: items.find((s) => t.submissionIds.includes(s.id) && s.splits)?.splits ?? null,
      };
    });
    const sent: Row[] = items
      .filter((sub) => !underTrack.has(sub.id))
      .map((sub) => ({
        key: `s-${sub.id}`,
        title: trackTitle(sub),
        artSeed: sub.briefId,
        artText: sub.briefArtText,
        house: isProject(sub) ? `${sub.houseName && sub.houseName !== 'Sonant' ? sub.houseName : 'Sonant'}` : sub.briefType === 'community' ? 'Practice' : sub.houseName ?? null,
        brief: { title: sub.briefCodename, more: 0 },
        date: sub.createdAt,
        status: flagged.has(sub.id) ? SPLIT_FLAGGED : composerStatus(sub),
        bucket: bucketFor(sub.status),
        fits: 0,
        play: sub.delivery === 'disco' ? null : { query: `submission=${encodeURIComponent(sub.id)}`, name: trackTitle(sub), briefId: sub.briefId, briefName: sub.briefCodename },
        open: { track: null, sub: sub.id },
        needsStems: wantsStems(sub) && sub.info?.stems === 'missing' ? { endpoint: sub.info.endpoint } : null,
        info: sub.info ?? null,
        lives: livesOf([sub], sub.lockedTo),
        splits: sub.splits ?? null,
      }));
    return [...library, ...sent].sort((a, b) => b.date.localeCompare(a.date));
  }, [items, tracks]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, unsent: 0, review: 0, accepted: 0, closed: 0 };
    for (const r of rows) c[r.bucket] += 1;
    return c;
  }, [rows]);

  const openTrack = openTarget?.track ? tracks.find((t) => t.id === openTarget.track) ?? null : null;
  const openSub = openTarget?.sub ? items.find((s) => s.id === openTarget.sub) ?? null : null;

  // Alerts and emails link to /dashboard#submission-<id>: open that track.
  useEffect(() => {
    const openFromHash = () => {
      const trackId = window.location.hash.match(/^#track-(.+)$/)?.[1];
      if (trackId && tracks.some((t) => t.id === trackId)) {
        const t = tracks.find((x) => x.id === trackId)!;
        setOpenTarget({ track: trackId, sub: t.submissionIds.length === 1 ? t.submissionIds[0] : null });
        return;
      }
      const id = window.location.hash.match(/^#submission-(.+)$/)?.[1];
      if (!id || !items.some((s) => s.id === id)) return;
      const parent = tracks.find((t) => t.submissionIds.includes(id));
      setOpenTarget({ track: parent?.id ?? null, sub: id });
    };
    const timer = window.setTimeout(openFromHash, 0);
    window.addEventListener('hashchange', openFromHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', openFromHash);
    };
  }, [items, tracks]);

  const sheet = (
    <>
      {openTarget && (openTrack || openSub) && (
        <TrackSheet
          key={`${openTarget.track ?? ''}-${openTarget.sub ?? ''}`}
          track={openTrack}
          sub={openSub}
          sends={openTrack ? items.filter((s) => openTrack.submissionIds.includes(s.id)) : []}
          onPick={(sub) => setOpenTarget({ track: openTarget.track, sub })}
          onClose={() => setOpenTarget(null)}
        />
      )}
      {stemsFor && <AddStemsDialog endpoint={stemsFor.endpoint} trackTitle={stemsFor.title} onClose={() => setStemsFor(null)} />}
    </>
  );

  if (view === 'submissions') {
    return (
      <>
        <SubmissionQueue items={items} tracks={tracks} onOpen={setOpenTarget} />
        {sheet}
      </>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<IconWaveform size={18} />}
        title="No music here yet"
        body="Upload a finished track to see which requests it fits, or find a library brief and write to it. Every track shows up here with where it went and how it is doing."
        action={
          <Link href="/briefs" className={btn('primary', 'md')}>
            See library briefs
          </Link>
        }
      />
    );
  }

  return (
    <>
      <MusicList rows={rows} counts={counts} onOpen={setOpenTarget} composerName={composerName} />
      {sheet}
    </>
  );
}

const BUCKET_LABEL: Record<Exclude<Filter, 'all'>, string> = {
  unsent: 'Not sent',
  review: 'In review',
  accepted: 'Accepted',
  closed: 'Not selected',
};

/** Every track, the way a house sees its catalog: sound, where it went, and stems. */
function MusicList({ rows, counts, onOpen, composerName }: { rows: Row[]; counts: Record<Filter, number>; onOpen: (t: OpenTarget) => void; composerName: string }) {
  const [query, setQuery] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [houses, setHouses] = useState<string[]>([]);
  const [bpm, setBpm] = useState<Bpm>(NO_BPM);

  const options = useMemo(() => {
    const count = (pick: (r: Row) => string[]) => {
      const m = new Map<string, { label: string; n: number }>();
      for (const r of rows)
        for (const v of new Set(pick(r).filter(Boolean).map(norm))) {
          const label = m.get(v)?.label ?? titleCase(pick(r).find((x) => norm(x) === v) ?? v);
          m.set(v, { label, n: (m.get(v)?.n ?? 0) + 1 });
        }
      return [...m.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    };
    return {
      genres: count((r) => r.info?.genres ?? []),
      moods: count((r) => r.info?.moods ?? []),
      keys: count((r) => (r.info?.key ? [r.info.key] : [])),
      houses: count((r) => r.lives.sentTo),
      statuses: (Object.keys(BUCKET_LABEL) as Exclude<Filter, 'all'>[])
        .filter((b) => counts[b] > 0)
        .map((b) => ({ label: BUCKET_LABEL[b], n: counts[b] })),
    };
  }, [rows, counts]);
  const bpms = rows.map((r) => r.info?.bpm).filter((b): b is number => !!b);

  const shown = rows.filter((r) => {
    const q = query.trim().toLowerCase();
    if (q && !`${r.title} ${r.lives.sentTo.join(' ')} ${r.brief?.title ?? ''}`.toLowerCase().includes(q)) return false;
    const g = new Set((r.info?.genres ?? []).map(norm));
    const m = new Set((r.info?.moods ?? []).map(norm));
    if (!genres.every((x) => g.has(norm(x))) || !moods.every((x) => m.has(norm(x)))) return false;
    if (keys.length && !keys.some((k) => norm(k) === norm(r.info?.key ?? ''))) return false;
    if (houses.length && !houses.some((h) => r.lives.sentTo.some((x) => norm(x) === norm(h)))) return false;
    if (statuses.length && !statuses.some((x) => norm(x) === norm(BUCKET_LABEL[r.bucket]))) return false;
    return bpmMatches(bpm, r.info?.bpm);
  });

  const cols = 'md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_88px_150px_40px]';
  return (
    <div>
      <label className="flex items-center gap-2.5 h-11 px-4 mb-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] focus-within:border-[var(--signal-line)]">
        <IconSearch size={15} className="text-[var(--text-dim)] shrink-0" />
        <span className="sr-only">Search your music</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search track, house, or brief"
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[16px] sm:text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)]"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <FilterMenu label="Status" options={options.statuses} value={statuses} onChange={setStatuses} />
        <FilterMenu label="Genre" options={options.genres} value={genres} onChange={setGenres} searchable />
        <FilterMenu label="Mood" options={options.moods} value={moods} onChange={setMoods} searchable />
        {bpms.length > 0 && <BpmMenu value={bpm} onChange={setBpm} low={Math.min(...bpms)} high={Math.max(...bpms)} />}
        <FilterMenu label="Key" options={options.keys} value={keys} onChange={setKeys} />
        <FilterMenu label="House" options={options.houses} value={houses} onChange={setHouses} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[var(--text-dim)]">
        <span className="tabular-nums text-[13px]">
          {shown.length === rows.length ? `${rows.length} ${rows.length === 1 ? 'track' : 'tracks'}` : `${shown.length} of ${rows.length} tracks`}
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[var(--positive)]" /> Stems added
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[var(--warning)]" /> Stems missing
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center text-[14px] text-[var(--text-muted)]">Nothing matches that.</p>
      ) : (
        <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
          <li className="hidden md:flex items-center gap-4 px-4 h-9 text-[12px] text-[var(--text-dim)]" aria-hidden="true">
            <span className="w-10 shrink-0" />
            <span className={`min-w-0 flex-1 grid ${cols} gap-x-4`}>
              <span>Track</span>
              <span>Genre · Mood</span>
              <span>BPM · Key</span>
              <span>Status</span>
              <span className="text-center">Stems</span>
            </span>
          </li>
          {shown.map((row) => {
            const sent = briefCount(row.lives);
            const stems: Light | null = !row.info ? null : row.info.stems === 'link' ? 'on' : row.info.stems === 'none' ? 'na' : 'off';
            return (
              <li key={row.key} id={row.open.sub && !row.open.track ? `submission-${row.open.sub}` : undefined} className="scroll-mt-28">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(row.open)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen(row.open)}
                  className="group/row row-hover w-full text-left px-3 md:px-4 py-3 flex items-center gap-3 md:gap-4 cursor-pointer"
                >
                  <span className="relative shrink-0">
                    <Artwork dna={row.info} seed={row.title} />
                    {row.play && <PlayButton reveal play={row.play} anchor={anchorFor(row.open)} art={{ genres: row.info?.genres, moods: row.info?.moods, seed: row.title }} />}
                  </span>
                  <span className={`min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] ${cols} gap-x-4 items-center`}>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium truncate">{row.title}</span>
                      <span className="block text-[12px] text-[var(--text-dim)] truncate">{writerNames(row.splits, composerName) || ' '}</span>
                    </span>
                    <span className="hidden md:block min-w-0">
                      <span className="block text-[13px] text-[var(--text-secondary)] truncate">{(row.info?.genres ?? []).map(titleCase).join(', ') || <span className="text-[var(--text-dimmer)]">No genres yet</span>}</span>
                      <span className="block text-[12px] text-[var(--text-dim)] truncate">{(row.info?.moods ?? []).map(titleCase).join(', ') || <span className="text-[var(--text-dimmer)]">No moods yet</span>}</span>
                    </span>
                    <span className="hidden md:block min-w-0 tabular-nums">
                      <span className="block text-[13px] text-[var(--text-secondary)] truncate">{row.info?.bpm ? `${row.info.bpm} BPM` : <span className="text-[var(--text-dimmer)]">No BPM</span>}</span>
                      <span className="block text-[12px] text-[var(--text-dim)] truncate">{row.info?.key || <span className="text-[var(--text-dimmer)]">No key</span>}</span>
                    </span>
                    <span className="justify-self-end md:justify-self-start min-w-0">
                      {sent ? (
                        <StatusPill tone={row.status.tone} pulse={row.status.pulse}>
                          {row.status.label}
                        </StatusPill>
                      ) : (
                        <span className="text-[12px] text-[var(--text-dim)]">Not sent</span>
                      )}
                    </span>
                    <span className="hidden md:flex justify-center">{stems ? <Dot light={stems} label={stems === 'on' ? 'Stems added' : stems === 'na' ? 'No stems needed' : 'Stems missing'} /> : null}</span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function anchorFor(open: OpenTarget) {
  return open.track ? `track-${open.track}` : open.sub ? `submission-${open.sub}` : undefined;
}

/**
 * Everything a composer sent, one row per send, grouped the way a house
 * sees its own queue: what needs them, what is with a house, and what was decided.
 */
function SubmissionQueue({ items: all, tracks, onOpen }: { items: SubmissionItem[]; tracks: LibraryRow[]; onOpen: (t: OpenTarget) => void }) {
  // A rework shows once, as its latest version.
  const items = all.filter((s) => !s.superseded);
  const parentOf = (id: string) => tracks.find((t) => t.submissionIds.includes(id))?.id ?? null;
  const group = (sub: SubmissionItem) => {
    if (sub.needsSignature || splitsState(sub.splits) === 'flagged') return 'you';
    if (sub.status === 'accepted') return wantsStems(sub) && sub.info?.stems === 'missing' ? 'you' : 'accepted';
    if (sub.status === 'not_accepted' || sub.status === 'withdrawn') return 'closed';
    return 'review';
  };
  const groups = [
    { id: 'you', title: 'Needs you', description: 'Sign on, add stems, or sort out a split so the house can use the track.' },
    { id: 'review', title: 'With the house', description: 'Waiting on a decision, or out with a client.' },
    { id: 'accepted', title: 'Accepted', description: undefined },
    { id: 'closed', title: 'Not selected', description: 'Still yours. Send them somewhere else from My music.' },
  ];

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<IconWaveform size={18} />}
        title="Nothing sent yet"
        body="When you send a track to a brief, it shows up here with where it stands."
        action={
          <Link href="/briefs" className={btn('primary', 'md')}>
            See library briefs
          </Link>
        }
      />
    );
  }

  return (
    <QueueKeys actions={false}>
      <div className="flex flex-col gap-10">
        {groups.map((g) => {
          const list = items.filter((s) => group(s) === g.id);
          if (!list.length) return null;
          return (
            <section key={g.id}>
              <SectionHeader title={g.title} count={list.length} description={g.description} />
              <div className="flex flex-col gap-2">
                {list.map((sub) => {
                  const st = splitsState(sub.splits) === 'flagged' ? SPLIT_FLAGGED : composerStatus(sub);
                  const open = { track: parentOf(sub.id), sub: sub.id };
                  const parent = tracks.find((t) => t.submissionIds.includes(sub.id));
                  const dna = parent?.info ?? sub.info;
                  const artSeed = parent?.title ?? trackTitle(sub);
                  const play =
                    sub.delivery === 'disco'
                      ? null
                      : { query: `submission=${encodeURIComponent(sub.id)}`, name: artSeed, briefId: sub.briefId, briefName: sub.briefCodename };
                  return (
                    <div
                      key={sub.id}
                      data-queue-row
                      className="group/row rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] transition-colors hover:border-[var(--border-hover)] data-[active=true]:border-[var(--signal-line)] data-[active=true]:shadow-[0_0_0_3px_var(--signal-soft)]"
                    >
                      <div className="flex items-center gap-3 md:gap-4 px-3 md:px-4 py-3">
                        <span className="relative shrink-0">
                          <Artwork dna={dna} seed={artSeed} />
                          {play && <PlayButton reveal play={play} anchor={anchorFor(open)} action="play" art={{ genres: dna?.genres, moods: dna?.moods, seed: artSeed }} />}
                        </span>
                        <button
                          type="button"
                          data-action="toggle"
                          onClick={() => onOpen(open)}
                          className="min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_110px_auto] gap-x-4 items-center text-left"
                        >
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium truncate">{artSeed}</span>
                            <span className="block text-[12px] text-[var(--text-dim)] truncate">{[sub.version ? `Version ${sub.version}` : null, kindLabel(sub)].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className="hidden md:block min-w-0 text-[14px] text-[var(--text-secondary)] truncate">{sub.briefCodename}</span>
                          <span className="hidden md:block text-[13px] text-[var(--text-muted)] tabular-nums">{shortDate(sub.createdAt)}</span>
                          <span className="justify-self-end">
                            <StatusPill tone={st.tone} pulse={st.pulse}>
                              {st.label}
                            </StatusPill>
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </QueueKeys>
  );

}

export type Step = { label: string; detail?: string; state: 'done' | 'current' | 'upcoming' | 'stopped'; href?: string; hrefLabel?: string };

export function stepsFor(sub: SubmissionItem): Step[] {
  if (isProject(sub)) {
    const sent = sub.status === 'sent_to_catalog' || sub.status === 'accepted' || sub.status === 'not_accepted';
    return [
      { label: 'Uploaded', detail: shortDate(sub.createdAt), state: 'done' },
      {
        label: 'Our team listens',
        detail: sent ? 'Done' : 'Notes come back in the project thread.',
        state: sent ? 'done' : 'current',
      },
      {
        label: 'Sent to the client',
        state: sent ? (sub.status === 'sent_to_catalog' ? 'current' : 'done') : 'upcoming',
        detail: sub.status === 'sent_to_catalog' ? 'Waiting on their call.' : undefined,
      },
      sub.status === 'accepted'
        ? { label: 'Picked by the client', state: 'done' }
        : sub.status === 'not_accepted'
          ? { label: 'Not picked this time', state: 'stopped' }
          : { label: 'Client decision', state: 'upcoming' },
    ];
  }
  const decided = sub.status === 'accepted' || sub.status === 'not_accepted';
  const steps: Step[] = [
    { label: 'Submitted', detail: shortDate(sub.createdAt), state: 'done' },
    {
      label: 'With our team',
      detail: decided || sub.status === 'sent_to_catalog' ? 'Done' : 'With our team. We email you if it is picked.',
      state: decided || sub.status === 'sent_to_catalog' ? 'done' : 'current',
    },
  ];
  if (sub.status === 'sent_to_catalog') {
    steps.push({ label: 'Shortlisted for the catalog', detail: 'Waiting on the final call.', state: 'current' });
  }
  steps.push(
    sub.status === 'accepted'
      ? { label: 'Accepted into the catalog', state: 'done' }
      : sub.status === 'not_accepted'
        ? { label: 'Not selected this time', detail: sub.canRework ? 'Read the notes, then send a new version or try another brief.' : 'Read the notes, then try another brief.', state: 'stopped' }
        : { label: 'Decision', state: 'upcoming' },
  );
  if (sub.status === 'accepted') {
    steps.push(
      sub.needsSignature
        ? { label: 'Sign on', detail: 'Confirm your details and send stems to finish.', state: 'current' }
        : { label: 'Signed on', detail: 'You are on the roster.', state: 'done' },
    );
    if (!sub.needsSignature) {
      steps.push(...recordSteps(sub.fileChanges ?? []));
      const house = sub.houseName || 'the house';
      steps.push(
        sub.catalogLink
          ? { label: `In the ${house} catalog`, detail: 'Live and ready to be pitched.', state: 'done', href: sub.catalogLink }
          : { label: `In the ${house} catalog`, detail: `${house} adds the link once it is up. We email you.`, state: 'current' },
      );
    }
  }
  return steps;
}

/** A track's record as timeline steps: the date first, then what was said about it. */
export function recordSteps(record: RecordEntry[]): Step[] {
  return record.map((r) => ({
    label: r.label,
    detail: [r.at ? shortDate(r.at) : '', r.detail ?? ''].filter(Boolean).join(' · ') || undefined,
    state: r.state,
    href: r.link?.href,
    hrefLabel: r.link?.label,
  }));
}

const LINK = /^https?:\/\/\S+$/;

async function saveTrack(endpoint: string, body: Record<string, unknown>) {
  const res = await fetch(endpoint, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Could not save that.');
}

/** Whether the stems are in, not needed, or missing, and a quick way to fix it. */
export function StemsStrip({ info, onSaved }: { info: TrackInfo; onSaved?: () => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  // A signed track keeps its old link on record, so changing it starts from an empty box.
  const replacing = !!info.signed && info.stems === 'link';
  const [url, setUrl] = useState(replacing ? '' : (info.stemsUrl ?? ''));
  const linkProblem = temporaryLinkProblem(url);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await saveTrack(info.endpoint, body);
      setEditing(false);
      router.refresh();
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  const missing = info.stems === 'missing';
  return (
    <div
      className={`mt-6 rounded-2xl border px-4 py-3.5 ${
        missing && !editing ? 'border-[var(--signal-line)] bg-[var(--signal-soft)]' : 'border-[var(--border-card)] bg-[var(--bg-card)]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <span
            className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${
              missing ? 'border border-[var(--signal-line)] text-[var(--signal)]' : 'bg-[var(--positive)] text-[#0A0A0A]'
            }`}
            aria-hidden="true"
          >
            {missing ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" /> : <IconCheck size={11} strokeWidth={2.4} />}
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-medium">
              {info.stems === 'link' ? (info.signed ? 'Files sent' : 'Stems added') : info.stems === 'none' ? 'No stems needed' : 'Stems missing'}
            </span>
            <span className="block text-[12px] text-[var(--text-muted)] truncate">
              {info.stems === 'link' && info.stemsUrl ? (
                <a href={info.stemsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-primary)] hover:underline underline-offset-2">
                  On {hostOf(info.stemsUrl)} ↗
                </a>
              ) : info.stems === 'none' ? (
                'The full mix is all there is.'
              ) : (
                'Houses need them to use the track.'
              )}
            </span>
          </span>
        </div>
        {!editing && (!info.lockedNote || missing || info.signed) && (
          <button type="button" onClick={() => setEditing(true)} className={btn(missing ? 'primary' : 'ghost', 'sm', 'shrink-0')}>
            {missing ? 'Add stems' : 'Change'}
          </button>
        )}
      </div>
      {editing && (
        <div className="mt-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value.slice(0, 500))}
            placeholder={replacing ? 'https:// Google Drive, Dropbox, DISCO, or Box' : 'https:// DISCO, Google Drive, or Dropbox'}
            autoFocus
            className={`${inputClass} w-full`}
          />
          {linkProblem && <span role="alert" className="block mt-1.5 text-[12px] text-[var(--signal)]">{linkProblem}</span>}
          <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">
            {replacing
              ? 'One link to every file, not only the new ones: final mix, cutdowns, and stems. Make sure anyone with it can open it.'
              : 'A link to the WAV stems. Make sure anyone with the link can open it.'}
          </p>
          {replacing && (
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder="What changed? Optional"
              aria-label="What changed"
              className={`${inputClass} w-full mt-3`}
            />
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !LINK.test(url.trim()) || !!linkProblem} onClick={() => void save({ stemsUrl: url.trim(), noStems: false, ...(note.trim() ? { filesNote: note.trim() } : {}) })} className={btn('primary', 'sm')}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={btn('ghost', 'sm')}>
              Cancel
            </button>
            {info.stems !== 'none' && !replacing && (
              <button type="button" disabled={busy} onClick={() => void save({ noStems: true })} className="ml-auto text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                It has no stems
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-[13px] text-[var(--danger)]">{error}</p>}
    </div>
  );
}

export function Chips({ items }: { items: string[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span key={t} className="inline-flex items-center h-6 px-2.5 rounded-full text-[12px] bg-[var(--accent-soft)] text-[var(--text-secondary)]">
          {t}
        </span>
      ))}
    </span>
  );
}

/** The track as one record: its sound and the facts a house asks for, editable in one go. */
export function AboutTrack({ info, onSaved }: { info: TrackInfo; onSaved?: () => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(info.title);
  const [tags, setTags] = useState({ genres: info.genres, moods: info.moods });
  const [vocals, setVocals] = useState<'Instrumental' | 'Vocals' | null>(info.vocals);
  const [bpm, setBpm] = useState(info.bpm ? String(info.bpm) : '');
  const [musicKey, setMusicKey] = useState(info.key);
  const [notes, setNotes] = useState(info.notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { genres: tags.genres, moods: tags.moods, bpm, key: musicKey, notes };
      if (vocals) body.vocals = vocals;
      if (title.trim() !== info.title) body.title = title;
      await saveTrack(info.endpoint, body);
      setEditing(false);
      router.refresh();
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  const unset = <span className="text-[var(--text-dimmer)]">Not set</span>;
  const facts: { label: string; value: React.ReactNode }[] = [
    { label: 'Genres', value: info.genres.length ? <Chips items={info.genres} /> : unset },
    { label: 'Moods', value: info.moods.length ? <Chips items={info.moods} /> : unset },
    { label: 'Vocals', value: info.vocals === 'Vocals' ? 'With vocals' : info.vocals === 'Instrumental' ? 'Instrumental' : unset },
    { label: 'BPM', value: info.bpm ?? unset },
    { label: 'Key', value: info.key || unset },
    ...(info.notes ? [{ label: 'Notes', value: <span className="whitespace-pre-wrap">{info.notes}</span> }] : []),
    ...(info.rights.length ? [{ label: 'Confirmed', value: info.rights.join(' · ') }] : []),
    ...(info.fileName ? [{ label: 'File', value: <span className="break-all">{info.fileName}</span> }] : []),
    { label: 'Added', value: shortDate(info.addedAt) },
  ];
  const missingCount = [info.genres.length + info.moods.length > 0, !!info.vocals, !!info.bpm, !!info.key].filter((x) => !x).length;

  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em]">
          Track DNA
          {!editing && !info.lockedNote && missingCount > 0 && <span className="ml-2 text-[12px] font-normal text-[var(--text-dim)]">{missingCount} to fill in</span>}
        </h3>
        {!editing && !info.lockedNote && (
          <button type="button" onClick={() => setEditing(true)} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-4 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4">
          <label className="block">
            <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} className={`${inputClass} w-full`} />
            {!info.pageHref && <span className="block mt-1 text-[12px] text-[var(--text-dim)]">The file name the house sees and downloads.</span>}
          </label>
          <div>
            <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">Genres and moods</span>
            <TagPicker genreOptions={GENRE_OPTIONS} moodOptions={MOOD_OPTIONS} value={tags} onChange={setTags} strike={false} />
          </div>
          <div>
            <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">Vocals</span>
            <div className="flex gap-2">
              {(['Instrumental', 'Vocals'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={vocals === v}
                  onClick={() => setVocals(v)}
                  className={`h-8 px-3 rounded-full text-[13px] border transition-colors ${
                    vocals === v ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium' : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                  }`}
                >
                  {v === 'Vocals' ? 'With vocals' : 'Instrumental'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">BPM</span>
              <input value={bpm} onChange={(e) => setBpm(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} inputMode="decimal" placeholder="92" className={`${inputClass} w-full`} />
            </label>
            <label className="block">
              <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">Key</span>
              <input value={musicKey} onChange={(e) => setMusicKey(e.target.value.slice(0, 24))} placeholder="A minor" className={`${inputClass} w-full`} />
            </label>
          </div>
          <label className="block">
            <span className="block text-[12px] text-[var(--text-dim)] mb-1.5">Notes</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 600))} rows={3} placeholder="What it would suit, anything a house should know." className={textareaClass} />
          </label>
          {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy || !title.trim()} onClick={() => void save()} className={btn('primary', 'sm')}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={btn('ghost', 'sm')}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <dl className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
          {facts.map((f) => (
            <div key={f.label} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 px-4 py-2.5 text-[14px]">
              <dt className="text-[13px] text-[var(--text-dim)] pt-0.5">{f.label}</dt>
              <dd className="min-w-0 text-[var(--text-secondary)]">{f.value}</dd>
            </div>
          ))}
          {info.lockedNote && <p className="px-4 py-2.5 text-[12px] text-[var(--text-dim)]">{info.lockedNote}</p>}
          {info.taggedBy && !info.lockedNote && (
            <p className="px-4 py-2.5 text-[12px] text-[var(--text-dim)]">Genres and moods were tagged by {info.taggedBy}. Edit them to make them yours.</p>
          )}
        </dl>
      )}
    </section>
  );
}

export function Timeline({ steps }: { steps: Step[] }) {
  return (
    <ol className="relative">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={step.label} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && (
              <span
                className={`absolute left-[11px] top-6 bottom-0 w-px ${step.state === 'done' ? 'bg-[var(--border-hover)]' : 'bg-[var(--border-card)]'}`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative z-10 w-[23px] h-[23px] rounded-full flex items-center justify-center shrink-0 ${
                step.state === 'done'
                  ? 'bg-[var(--accent)] text-[#0A0A0A]'
                  : step.state === 'current'
                    ? 'bg-[var(--signal-soft)] border border-[var(--signal-line)]'
                    : step.state === 'stopped'
                      ? 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
                      : 'bg-[var(--bg-base)] border border-[var(--border-card)]'
              }`}
            >
              {step.state === 'done' && <IconCheck size={12} strokeWidth={2} />}
              {step.state === 'current' && <span className="w-2 h-2 rounded-full bg-[var(--signal)]" />}
              {step.state === 'stopped' && <IconClose size={10} strokeWidth={2} />}
            </span>
            <div className="pt-0.5 min-w-0">
              <p className={`text-[14px] font-medium ${step.state === 'upcoming' ? 'text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}`}>{step.label}</p>
              {step.detail && <p className="mt-0.5 text-[13px] text-[var(--text-muted)] leading-relaxed">{step.detail}</p>}
              {step.href && (
                <a href={step.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-[var(--signal)] hover:underline">
                  {step.hrefLabel ?? 'Hear it in the catalog'} <IconArrowUpRight size={12} />
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One track, start to finish: what it is, whether its stems are in, and where
 * it went. Works for a track in My music (with all its sends) and for a track
 * sent straight to a request.
 */
const SPLITS_NOTE = {
  waiting: 'We emailed each co-writer a link to confirm their share. They do not need an account.',
  flagged: 'A co-writer says the split is wrong. Agree it between you, then write to luke@sonant.ac and we will update it with the house.',
  confirmed: 'Every co-writer confirmed their share.',
} as const;

/** Who wrote a signed track, and whether each co-writer confirmed their share. */
function WritersSection({ splits }: { splits: SplitsSummary }) {
  const state = splitsState(splits);
  return (
    <section className="mt-9">
      <h3 className="text-[15px] font-semibold tracking-[-0.01em] mb-4">Writers</h3>
      <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4">
        <SplitsTable splits={splits} viewer="composer" />
        <p className="mt-3 pt-3 border-t border-[var(--border-base)] text-[12px] text-[var(--text-dim)]">{codesLine(splits)}</p>
      </div>
      {state && (
        <p className={`mt-2.5 text-[13px] leading-relaxed ${state === 'flagged' ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`}>{SPLITS_NOTE[state]}</p>
      )}
    </section>
  );
}

function TrackSheet({
  track,
  sub,
  sends,
  onPick,
  onClose,
}: {
  track: LibraryRow | null;
  sub: SubmissionItem | null;
  sends: SubmissionItem[];
  onPick: (subId: string | null) => void;
  onClose: () => void;
}) {
  const info = track?.info ?? sub?.info ?? null;
  const flagged = (sub ? [sub] : sends).some((s) => splitsState(s.splits) === 'flagged');
  const status = flagged ? SPLIT_FLAGGED : sub ? composerStatus(sub) : track ? libraryStatus(track) : null;
  const title = info?.title ?? (sub ? trackTitle(sub) : 'Track');
  const showStems = !!info && (track ? true : !!sub && wantsStems(sub));
  // Writers come with signing on, so a track sent several times shows the signed send's.
  const writers = sub?.splits ?? sends.find((s) => s.splits)?.splits ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [onClose]);

  function goToOffer(id: string) {
    window.dispatchEvent(new CustomEvent('tc:open-offer', { detail: id }));
    onClose();
    window.setTimeout(() => {
      const target = document.getElementById(`offer-${id}`) ?? document.getElementById('offers');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  const play = track
    ? { query: `track=${encodeURIComponent(track.id)}`, name: title, briefId: sub?.briefId ?? '', briefName: sub?.briefCodename ?? 'My music' }
    : sub && sub.delivery !== 'disco'
      ? { query: `submission=${encodeURIComponent(sub.id)}`, name: title, briefId: sub.briefId, briefName: sub.briefCodename }
      : null;

  return createPortal(
    <div className="fixed inset-x-0 top-0 bottom-[calc(var(--player-h,0px)+var(--tabbar-h,0px))] z-[60]" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 animate-fade" />
      <div className="absolute inset-y-0 right-0 w-full sm:w-[480px] bg-[var(--bg-sidebar)] border-l border-[var(--border-card)] flex flex-col animate-sheet">
        <div className="flex items-center justify-between px-6 h-16 border-b border-[var(--border-base)] shrink-0">
          {status ? (
            <StatusPill tone={status.tone} pulse={status.pulse}>
              {status.label === 'Exclusive' && (track?.lockedTo ?? sub?.lockedTo) ? `Exclusive to ${track?.lockedTo ?? sub?.lockedTo}` : status.label}
            </StatusPill>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 -mr-2 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto app-scroll px-6 py-7">
          <div className="flex items-start gap-4">
            <span className="relative shrink-0">
              <Artwork dna={info} seed={title} size={56} />
              {play && <PlayButton play={play} size={56} anchor={track ? `track-${track.id}` : sub ? `submission-${sub.id}` : undefined} art={{ genres: info?.genres, moods: info?.moods, seed: title }} />}
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] leading-snug break-words">{title}</h2>
              {sub ? (
                <>
                  <Link
                    href={`/briefs/${sub.briefId}`}
                    className="mt-1 inline-flex items-center gap-1.5 text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <IconBriefs size={13} />
                    {sub.briefCodename}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-[var(--text-dim)]">
                    {kindLabel(sub)}{sub.version ? ` · Version ${sub.version}` : ''} · Sent {shortDate(sub.createdAt)}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">In My music</p>
              )}
            </div>
          </div>

          {info && showStems && <StemsStrip info={info} />}
          {track && <ComposerVersions info={track.versions} hideNotes={!!sub && track.versions.list.length === 1} onAdded={() => onPick(null)} />}
          {info && <AboutTrack info={info} />}

          <section className="mt-9">
            {track && sends.length > 1 && sub && (
              <button type="button" onClick={() => onPick(null)} className="mb-3 inline-flex items-center gap-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                <IconChevronLeft size={13} /> Everywhere it went
              </button>
            )}
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] mb-4">
              {sub ? (track && sends.length > 1 ? sub.briefCodename : 'Progress') : 'Where it went'}
            </h3>
            {sub ? (
              <Timeline steps={stepsFor(sub)} />
            ) : sends.length > 0 ? (
              <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
                {sends.map((s) => {
                  const st = composerStatus(s);
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => onPick(s.id)} className="row-hover w-full text-left flex items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0">
                          <span className="block text-[14px] font-medium truncate">{s.briefCodename}</span>
                          <span className="block text-[12px] text-[var(--text-dim)] truncate">
                            {s.houseName ?? 'Sonant'}{isProject(s) ? ' · Client project' : s.version ? ` · Version ${s.version}` : ''} · {shortDate(s.createdAt)}
                          </span>
                        </span>
                        <StatusPill tone={st.tone} pulse={st.pulse}>
                          {st.label}
                        </StatusPill>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
                Not sent anywhere yet.
                {track && track.fits > 0 ? ` It fits ${track.fits} open ${track.fits === 1 ? 'brief' : 'briefs'}.` : ''}
              </p>
            )}
          </section>

          {writers && <WritersSection splits={writers} />}

          {sub?.feedback && (
            <div className="mt-9">
              <p className="text-[13px] text-[var(--text-muted)] mb-2.5 flex items-center gap-1.5">
                <IconMessage size={13} /> Notes on your track
              </p>
              <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5">
                <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{sub.feedback}</p>
              </div>
            </div>
          )}

          {sub && isProject(sub) && sub.status === 'not_accepted' && (
            <div className="mt-9 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5">
              <p className="text-[14px] font-medium">Give it another life</p>
              <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">
                The client went another way, but the track is still yours. If it fits a library brief, submit it there. It might be right for the next project.
              </p>
              <Link href="/briefs" className={btn('secondary', 'sm', 'mt-4')}>
                See library briefs
              </Link>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-base)] flex flex-wrap gap-2 shrink-0">
          {track && sub?.canRework && !track.versions.lockedNote ? (
            <NewVersionButton info={track.versions} onAdded={() => onPick(null)} className={btn('primary', 'md', 'flex-1')} />
          ) : sub?.needsSignature ? (
            <button type="button" onClick={() => goToOffer(sub.id)} className={btn('accent', 'md', 'flex-1')}>
              Sign on to finish
            </button>
          ) : sub && isProject(sub) ? (
            <Link href={`/projects/${sub.briefId}`} className={btn('primary', 'md', 'flex-1')}>
              Open project
            </Link>
          ) : sub?.catalogLink ? (
            <a href={sub.catalogLink} target="_blank" rel="noopener noreferrer" className={btn('primary', 'md', 'flex-1')}>
              Hear it in the catalog <IconArrowUpRight size={13} />
            </a>
          ) : track && !track.lockedTo && !sub ? (
            <Link href={track.info.pageHref ?? `/tracks/${track.id}`} className={btn('primary', 'md', 'flex-1')}>
              Send to a request
            </Link>
          ) : null}
          {play && <DownloadButton query={play.query} name={title} variant="button" />}
          {track && !sub && <DeleteTrackButton trackId={track.id} sentCount={track.sentCount} variant="icon" onDeleted={onClose} />}
          {sub && !isProject(sub) && (
            <Link href={`/briefs/${sub.briefId}`} className={btn('secondary', 'md')}>
              Open brief
            </Link>
          )}
          {track && sub && (
            <Link href={track.info.pageHref ?? `/tracks/${track.id}`} className={btn('ghost', 'md')}>
              Track page
            </Link>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
