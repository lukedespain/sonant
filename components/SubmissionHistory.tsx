'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmptyState, StatusPill, btn, inputClass } from '@/components/ui';
import BriefArt from '@/components/BriefArt';
import {
  IconBriefs,
  IconCheck,
  IconChevronRight,
  IconClose,
  IconArrowUpRight,
  IconDownload,
  IconMessage,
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
  /** Where the house put it in their catalog, once they share the link. */
  catalogLink?: string | null;
  /** Stems for a track sent straight to a request. */
  stems?: 'link' | 'none' | 'missing';
  stemsUrl?: string | null;
};

type Filter = 'all' | 'unsent' | 'review' | 'accepted' | 'closed';

import { composerStatus, isProject } from '@/lib/submission-status';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import type { LibraryRow } from '@/app/dashboard/DashboardView';
import AddStemsDialog from '@/components/tracks/AddStemsDialog';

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

function Artwork({ seed, text, size = 40 }: { seed: string; text?: string; size?: number }) {
  return (
    <span
      className="relative shrink-0 rounded-lg overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-card)] flex items-center justify-center text-[var(--text-dim)]"
      style={{ width: size, height: size }}
    >
      <BriefArt seed={seed} text={text} size="sm" />
    </span>
  );
}

/** Where a version went, in words: the house and what kind of brief. */
function kindLabel(sub: { briefType?: string; houseName?: string }) {
  if (isProject(sub)) return sub.houseName && sub.houseName !== 'Sonant' ? `${sub.houseName} · Client project` : 'Client project';
  if (sub.briefType === 'community') return 'Practice brief';
  return sub.houseName ? `${sub.houseName} · Catalog request` : 'Catalog request';
}

type Row = {
  key: string;
  title: string;
  artSeed: string;
  artText?: string;
  where: { title: string; sub: string } | null;
  date: string;
  status: { label: string; tone: React.ComponentProps<typeof StatusPill>['tone']; pulse?: boolean };
  bucket: Exclude<Filter, 'all'>;
  feedback: boolean;
  play: { query: string; name: string; briefId: string; briefName: string } | null;
  open: { kind: 'track'; href: string } | { kind: 'sheet'; id: string };
  /** A track with no stems yet: where to save them. */
  needsStems: { endpoint: string } | null;
};

function bucketFor(status: string): Row['bucket'] {
  if (status === 'accepted') return 'accepted';
  if (status === 'not_accepted') return 'closed';
  return 'review';
}

/** A track's play button. Fetches a fresh link, then plays in the player bar. */
function PlayButton({ play, size = 40 }: { play: NonNullable<Row['play']>; size?: number }) {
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
    start({ url: next, fileName: play.name, briefId: play.briefId, briefName: play.briefName });
  }

  return (
    <button
      type="button"
      onClick={(e) => void toggle(e)}
      aria-label={on ? `Pause ${play.name}` : `Play ${play.name}`}
      title={error ?? undefined}
      className="group/play absolute inset-0 flex items-center justify-center rounded-lg"
      style={{ width: size, height: size }}
    >
      {/* Always visible, so it reads as a play button at a glance. */}
      <span
        className={`flex items-center justify-center rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-transform group-hover/play:scale-110 ${
          on ? 'bg-[var(--signal)] text-[#0A0A0A]' : error ? 'bg-black/60 text-white/50' : 'bg-black/60 text-white group-hover/play:bg-[var(--accent)] group-hover/play:text-[#0A0A0A]'
        }`}
        style={{ width: Math.round(size * 0.6), height: Math.round(size * 0.6) }}
      >
        {loading ? (
          <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
        ) : (
          <PlayPauseIcon playing={on} size={size > 48 ? 13 : 10} />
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

export default function SubmissionHistory({ items, tracks = [] }: { items: SubmissionItem[]; tracks?: LibraryRow[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [stemsFor, setStemsFor] = useState<{ endpoint: string; title: string } | null>(null);

  // One row per track: tracks in My music carry the versions they were sent as.
  const rows = useMemo<Row[]>(() => {
    const underTrack = new Set(tracks.flatMap((t) => t.submissionIds));
    const library: Row[] = tracks.map((t) => {
      const latest = t.latest;
      const st = t.lockedTo
        ? { label: `Exclusive to ${t.lockedTo}`, tone: 'positive' as const }
        : latest
          ? composerStatus({ status: latest.status, briefType: 'catalog' })
          : t.fits > 0
            ? { label: `Fits ${t.fits} ${t.fits === 1 ? 'request' : 'requests'}`, tone: 'signal' as const }
            : { label: 'Not sent yet', tone: 'muted' as const };
      return {
        key: `t-${t.id}`,
        title: t.title,
        artSeed: latest?.briefId ?? t.id,
        where: latest
          ? { title: latest.briefTitle, sub: `${latest.house} · Catalog request${t.sentCount > 1 ? ` · sent to ${t.sentCount}` : ''}` }
          : { title: 'In My music', sub: t.tags.join(', ') || 'Not sent yet' },
        date: latest?.at ?? t.createdAt,
        status: st,
        bucket: latest ? bucketFor(latest.status) : 'unsent',
        feedback: false,
        play: { query: `track=${encodeURIComponent(t.id)}`, name: t.title, briefId: latest?.briefId ?? '', briefName: latest?.briefTitle ?? 'My music' },
        open: { kind: 'track', href: `/tracks/${t.id}` },
        needsStems: t.stems === 'missing' ? { endpoint: `/api/tracks/${t.id}` } : null,
      };
    });
    const sent: Row[] = items
      .filter((sub) => !underTrack.has(sub.id))
      .map((sub) => ({
        key: `s-${sub.id}`,
        title: trackTitle(sub),
        artSeed: sub.briefId,
        artText: sub.briefArtText,
        where: { title: sub.briefCodename, sub: kindLabel(sub) },
        date: sub.createdAt,
        status: composerStatus(sub),
        bucket: bucketFor(sub.status),
        feedback: !!sub.feedback,
        play: sub.delivery === 'disco' ? null : { query: `submission=${encodeURIComponent(sub.id)}`, name: trackTitle(sub), briefId: sub.briefId, briefName: sub.briefCodename },
        open: { kind: 'sheet', id: sub.id },
        needsStems: wantsStems(sub) && sub.stems === 'missing' ? { endpoint: `/api/submissions/${sub.id}/details` } : null,
      }));
    return [...library, ...sent].sort((a, b) => b.date.localeCompare(a.date));
  }, [items, tracks]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, unsent: 0, review: 0, accepted: 0, closed: 0 };
    for (const r of rows) c[r.bucket] += 1;
    return c;
  }, [rows]);

  const visible = filter === 'all' ? rows : rows.filter((r) => r.bucket === filter);
  const open = items.find((s) => s.id === openId) ?? null;

  // Alerts and emails link to /dashboard#submission-<id>: open that track.
  useEffect(() => {
    const openFromHash = () => {
      const id = window.location.hash.match(/^#submission-(.+)$/)?.[1];
      if (id && items.some((s) => s.id === id)) setOpenId(id);
    };
    const timer = window.setTimeout(openFromHash, 0);
    window.addEventListener('hashchange', openFromHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', openFromHash);
    };
  }, [items]);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<IconWaveform size={18} />}
        title="No music here yet"
        body="Upload a finished track, or write to a catalog request and send it. Every track shows up here with where it went and how it is doing."
        action={
          <Link href="/briefs" className={btn('primary', 'md')}>
            See catalog requests
          </Link>
        }
      />
    );
  }

  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'unsent', label: 'Not sent' },
    { id: 'review', label: 'In review' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'closed', label: 'Not selected' },
  ];

  return (
    <div>
      <div className="flex items-center gap-1 mb-4 overflow-x-auto [scrollbar-width:none] -mx-1 px-1" role="tablist">
        {FILTERS.filter((f) => f.id === 'all' || counts[f.id] > 0 || f.id === 'review' || f.id === 'accepted').map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`h-8 px-3 rounded-full text-[13px] whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[var(--accent)] text-[#0A0A0A] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              {f.label}
              <span className={`tabular-nums ${active ? 'text-[#0A0A0A]/60' : 'text-[var(--text-dimmer)]'}`}>
                {counts[f.id]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden">
        <div className="hidden md:grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_120px_170px_64px] gap-4 px-5 h-10 items-center border-b border-[var(--border-base)] text-[12px] text-[var(--text-dim)]">
          <span>Track</span>
          <span>Where</span>
          <span>Date</span>
          <span>Status</span>
          <span />
        </div>

        {visible.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-[var(--text-muted)]">Nothing here yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-base)]">
            {visible.map((row) => {
              const body = (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="relative shrink-0">
                      <Artwork seed={row.artSeed} text={row.artText} />
                      {row.play && <PlayButton play={row.play} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium truncate">{row.title}</span>
                      <span className="block md:hidden text-[12px] text-[var(--text-dim)] truncate">
                        {row.where ? `${row.where.title} · ` : ''}
                        {shortDate(row.date)}
                      </span>
                      {row.needsStems && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setStemsFor({ endpoint: row.needsStems!.endpoint, title: row.title });
                          }}
                          className="mt-0.5 inline-flex items-center gap-1 h-5 px-2 rounded-full border border-dashed border-[var(--border-card)] text-[11px] text-[var(--text-muted)] hover:text-[var(--signal)] hover:border-[var(--signal)] transition-colors"
                        >
                          + Add stems
                        </button>
                      )}
                      {row.feedback && (
                        <span className="hidden md:inline-flex items-center gap-1 text-[12px] text-[var(--text-dim)]">
                          <IconMessage size={12} /> Notes
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="hidden md:block min-w-0">
                    <span className="block text-[14px] text-[var(--text-secondary)] truncate">{row.where?.title}</span>
                    <span className="block text-[12px] text-[var(--text-dim)] truncate">{row.where?.sub}</span>
                  </span>
                  <span className="hidden md:block text-[13px] text-[var(--text-muted)] tabular-nums">{shortDate(row.date)}</span>
                  <span className="justify-self-end md:justify-self-start">
                    <StatusPill tone={row.status.tone} pulse={row.status.pulse}>
                      {row.status.label}
                    </StatusPill>
                  </span>
                  <span className="flex items-center justify-end gap-1 text-[var(--text-dimmer)]">
                    {row.play && <DownloadButton query={row.play.query} name={row.title} />}
                    <span className="hidden md:inline-flex">
                      <IconChevronRight size={14} />
                    </span>
                  </span>
                </>
              );
              const cls =
                'row-hover w-full text-left px-4 md:px-5 py-3.5 grid grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_120px_170px_64px] gap-x-4 gap-y-1 items-center';
              return (
                <li key={row.key} id={row.open.kind === 'sheet' ? `submission-${row.open.id}` : undefined} className="scroll-mt-28">
                  {row.open.kind === 'track' ? (
                    <Link href={row.open.href} className={cls}>
                      {body}
                    </Link>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setOpenId((row.open as { id: string }).id)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpenId((row.open as { id: string }).id)}
                      className={`${cls} cursor-pointer`}
                    >
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {open && <SubmissionSheet sub={open} onClose={() => setOpenId(null)} />}
      {stemsFor && <AddStemsDialog endpoint={stemsFor.endpoint} trackTitle={stemsFor.title} onClose={() => setStemsFor(null)} />}
    </div>
  );
}

type Step = { label: string; detail?: string; state: 'done' | 'current' | 'upcoming' | 'stopped'; href?: string };

function stepsFor(sub: SubmissionItem): Step[] {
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
        ? { label: 'Not selected this time', detail: 'Read the notes, then try another brief.', state: 'stopped' }
        : { label: 'Decision', state: 'upcoming' },
  );
  if (sub.status === 'accepted') {
    steps.push(
      sub.needsSignature
        ? { label: 'Sign on', detail: 'Confirm your details and send stems to finish.', state: 'current' }
        : { label: 'Signed on', detail: 'You are on the roster.', state: 'done' },
    );
    if (!sub.needsSignature) {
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

/** Title and stems for a track sent straight to a request, editable in place. */
function TrackDetails({ sub }: { sub: SubmissionItem }) {
  const router = useRouter();
  const [editing, setEditing] = useState<'title' | 'stems' | null>(null);
  const [title, setTitle] = useState(trackTitle(sub));
  const [stems, setStems] = useState(sub.stemsUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showStems = wantsStems(sub);

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/submissions/${sub.id}/details`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save that.');
      setEditing(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  const label = 'text-[12px] text-[var(--text-dim)]';
  const actions = (onSave: () => void, canSave: boolean) => (
    <div className="mt-2 flex gap-2">
      <button type="button" disabled={busy || !canSave} onClick={onSave} className={btn('primary', 'sm')}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      <button type="button" disabled={busy} onClick={() => setEditing(null)} className={btn('ghost', 'sm')}>
        Cancel
      </button>
    </div>
  );

  return (
    <div className="mt-7 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
      <div className="px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <p className={label}>Title</p>
          {editing !== 'title' && (
            <button type="button" onClick={() => setEditing('title')} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              Edit
            </button>
          )}
        </div>
        {editing === 'title' ? (
          <>
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} autoFocus className={`${inputClass} mt-1.5 w-full`} />
            <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">This is the file name the house sees and downloads.</p>
            {actions(() => void save({ title }), !!title.trim())}
          </>
        ) : (
          <p className="mt-0.5 text-[14px] truncate">{trackTitle(sub)}</p>
        )}
      </div>

      {showStems && (
        <div className="px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className={label}>
              Stems{sub.stems === 'missing' && editing !== 'stems' && <span className="ml-2 text-[var(--signal)]">Missing</span>}
            </p>
            {editing !== 'stems' && (
              <button type="button" onClick={() => setEditing('stems')} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                {sub.stems === 'missing' ? 'Add' : 'Change'}
              </button>
            )}
          </div>
          {editing === 'stems' ? (
            <>
              <input
                value={stems}
                onChange={(e) => setStems(e.target.value.slice(0, 500))}
                placeholder="https:// Google Drive, Dropbox, or WeTransfer folder"
                autoFocus
                className={`${inputClass} mt-1.5 w-full`}
              />
              <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">Make sure anyone with the link can open it.</p>
              <div className="flex flex-wrap items-center gap-x-4">
                {actions(() => void save({ stemsUrl: stems, noStems: false }), /^https?:\/\/\S+$/.test(stems.trim()))}
                <button type="button" disabled={busy} onClick={() => void save({ noStems: true })} className="mt-2 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  It has no stems
                </button>
              </div>
            </>
          ) : sub.stems === 'link' && sub.stemsUrl ? (
            <a href={sub.stemsUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-[14px] truncate hover:underline underline-offset-4">
              {sub.stemsUrl.replace(/^https?:\/\//, '')}
            </a>
          ) : sub.stems === 'none' ? (
            <p className="mt-0.5 text-[14px] text-[var(--text-muted)]">No stems. The full mix is all there is.</p>
          ) : (
            <p className="mt-0.5 text-[14px] text-[var(--text-muted)]">
              {sub.status === 'accepted' ? 'The house needs these to use the track.' : 'Houses ask for stems when they accept a track.'}
            </p>
          )}
        </div>
      )}
      {error && <p className="px-4 py-2.5 text-[13px] text-[var(--signal)]">{error}</p>}
    </div>
  );
}

function SubmissionSheet({ sub, onClose }: { sub: SubmissionItem; onClose: () => void }) {
  const status = composerStatus(sub);
  const steps = stepsFor(sub);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [onClose]);

  function goToOffer() {
    window.dispatchEvent(new CustomEvent('tc:open-offer', { detail: sub.id }));
    onClose();
    window.setTimeout(() => {
      const target = document.getElementById(`offer-${sub.id}`) ?? document.getElementById('offers');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={trackTitle(sub)}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 animate-fade" />
      <div className="absolute inset-y-0 right-0 w-full sm:w-[460px] bg-[var(--bg-sidebar)] border-l border-[var(--border-card)] flex flex-col animate-sheet">
        <div className="flex items-center justify-between px-6 h-16 border-b border-[var(--border-base)] shrink-0">
          <StatusPill tone={status.tone} pulse={status.pulse}>
            {status.label}
          </StatusPill>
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
              <Artwork seed={sub.briefId} text={sub.briefArtText} size={56} />
              {sub.delivery !== 'disco' && (
                <PlayButton play={{ query: `submission=${encodeURIComponent(sub.id)}`, name: trackTitle(sub), briefId: sub.briefId, briefName: sub.briefCodename }} size={56} />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] leading-snug break-words">{trackTitle(sub)}</h2>
              <Link
                href={`/briefs/${sub.briefId}`}
                className="mt-1 inline-flex items-center gap-1.5 text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                <IconBriefs size={13} />
                {sub.briefCodename}
              </Link>
              <p className="mt-0.5 text-[12px] text-[var(--text-dim)]">{kindLabel(sub)}</p>
            </div>
          </div>

          {sub.delivery !== 'disco' && <TrackDetails sub={sub} />}

          <ol className="mt-9 relative">
            {steps.map((step, i) => {
              const last = i === steps.length - 1;
              return (
                <li key={step.label} className="relative flex gap-4 pb-6 last:pb-0">
                  {!last && (
                    <span
                      className={`absolute left-[11px] top-6 bottom-0 w-px ${
                        step.state === 'done' ? 'bg-[var(--border-hover)]' : 'bg-[var(--border-card)]'
                      }`}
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
                    <p
                      className={`text-[14px] font-medium ${
                        step.state === 'upcoming' ? 'text-[var(--text-dim)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {step.label}
                    </p>
                    {step.detail && <p className="mt-0.5 text-[13px] text-[var(--text-muted)] leading-relaxed">{step.detail}</p>}
                    {step.href && (
                      <a
                        href={step.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-[var(--signal)] hover:underline"
                      >
                        Hear it in the catalog <IconArrowUpRight size={12} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {sub.feedback && (
            <div className="mt-9">
              <p className="text-[13px] text-[var(--text-muted)] mb-2.5 flex items-center gap-1.5">
                <IconMessage size={13} /> Notes on your track
              </p>
              <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5">
                <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{sub.feedback}</p>
              </div>
            </div>
          )}

          {isProject(sub) && sub.status === 'not_accepted' && (
            <div className="mt-9 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5">
              <p className="text-[14px] font-medium">Give it another life</p>
              <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">
                The client went another way, but the track is still yours. If it fits a catalog request, submit it there. It might be right for the next project.
              </p>
              <Link href="/briefs" className={btn('secondary', 'sm', 'mt-4')}>
                See catalog requests
              </Link>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-base)] flex gap-2 shrink-0">
          {sub.needsSignature ? (
            <button type="button" onClick={goToOffer} className={btn('accent', 'md', 'flex-1')}>
              Sign on to finish
            </button>
          ) : isProject(sub) ? (
            <Link href={`/projects/${sub.briefId}`} className={btn('primary', 'md', 'flex-1')}>
              Open project
            </Link>
          ) : sub.catalogLink ? (
            <a href={sub.catalogLink} target="_blank" rel="noopener noreferrer" className={btn('primary', 'md', 'flex-1')}>
              Hear it in the catalog <IconArrowUpRight size={13} />
            </a>
          ) : null}
          {sub.delivery !== 'disco' && <DownloadButton query={`submission=${encodeURIComponent(sub.id)}`} name={trackTitle(sub)} variant="button" />}
          {!isProject(sub) && (
            <Link href={`/briefs/${sub.briefId}`} className={btn('secondary', 'md')}>
              Open brief
            </Link>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
