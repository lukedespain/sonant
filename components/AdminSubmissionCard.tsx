'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { recordDecision, type SubmissionDecision } from '@/app/briefs/actions';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { StatusPill, btn, inputClass, textareaClass, type Tone } from '@/components/ui';
import { IconArrowUpRight, IconChevronRight } from '@/components/shell/icons';
import { catalogPartnerById } from '@/lib/partners';
import type { SplitsSummary } from '@/lib/splits';
import SplitsTable, { codesLine } from '@/components/SplitsTable';
import TagPicker from '@/components/TagPicker';
import Modal from '@/components/Modal';
import { openTrackPanel, rememberTrack } from '@/lib/track-panel';
import type { ReviewItem } from '@/lib/review-items';

export type AdminHandoff = {
  agreedAt: string | null;
  stemsUrl: string | null;
  noStems: boolean;
  humanMade: boolean;
  rights: {
    legalName: string;
    pro: string;
    composerIpi: string;
    publisherName: string;
    publisherIpi: string;
  } | null;
};

/** What the composer says about the track. */
export type ComposerTrackInfo = {
  genres: string[];
  moods: string[];
  vocals: 'Instrumental' | 'Vocals' | null;
  bpm: number | null;
  key: string;
  notes: string;
  stemsUrl: string | null;
  noStems: boolean;
};

/** The composer's own details, the way a house reads a track: sound, tempo, key, stems. */
export function TrackFacts({ info }: { info: ComposerTrackInfo }) {
  const facts = [
    info.vocals === 'Vocals' ? 'With vocals' : info.vocals === 'Instrumental' ? 'Instrumental' : null,
    info.bpm ? `${info.bpm} BPM` : null,
    info.key || null,
  ].filter(Boolean) as string[];
  const tags = [...info.genres, ...info.moods];
  return (
    <div className="rounded-xl border border-[var(--border-card)] px-4 py-3.5">
      <p className="text-[12px] text-[var(--text-dim)] mb-2">From the composer</p>
      {tags.length + facts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {[...tags, ...facts].map((t) => (
            <span key={t} className="inline-flex items-center h-6 px-2.5 rounded-full text-[12px] bg-[var(--accent-soft)] text-[var(--text-secondary)]">
              {t}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-[var(--text-muted)]">No genre, tempo, or key given.</p>
      )}
      {info.notes && <p className="mt-2.5 text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{info.notes}</p>}
      <p className="mt-2.5 text-[13px]">
        {info.stemsUrl ? (
          <a href={info.stemsUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--signal)] hover:underline">
            Open the stems ↗
          </a>
        ) : info.noStems ? (
          <span className="text-[var(--text-muted)]">No stems. The full mix is all there is.</span>
        ) : (
          <span className="text-[var(--text-muted)]">No stems added yet.</span>
        )}
      </p>
    </div>
  );
}

/** The last step after a track is accepted: where it lives in the house catalog. */
export function CatalogLinkField({ submissionId, catalogName, initial }: { submissionId: string; catalogName: string; initial: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? '');
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/submissions/${submissionId}/catalog-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: value }),
    });
    const json = (await res.json().catch(() => ({}))) as { url?: string | null; error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? 'Could not save the link.');
    setSaved(json.url ?? null);
    setValue(json.url ?? '');
    router.refresh();
  }

  return (
    <form
      onSubmit={save}
      className={`rounded-xl border px-4 py-3.5 flex flex-col gap-2.5 ${saved ? 'border-[var(--border-card)] bg-[var(--bg-base)]' : 'border-[var(--signal-line)] bg-[var(--signal-soft)]'}`}
    >
      <div>
        <p className="text-[13px] font-medium">{saved ? 'Catalog link' : 'Last step: add the catalog link'}</p>
        <p className="mt-0.5 text-[12px] text-[var(--text-muted)] leading-relaxed">
          {saved
            ? 'The composer can open it from My music.'
            : `Once it is up in ${catalogName}, paste its link there, like the track's DISCO link. The composer gets an email so they can hear it.`}
        </p>
      </div>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://"
          inputMode="url"
          aria-label="Link to the track in the catalog"
          className={`${inputClass} h-9`}
        />
        <button type="submit" disabled={busy || value.trim() === (saved ?? '')} className={btn(saved ? 'secondary' : 'primary', 'sm', 'h-9 shrink-0')}>
          {busy ? 'Saving…' : saved ? 'Update' : 'Save link'}
        </button>
        {saved && (
          <a href={saved} target="_blank" rel="noopener noreferrer" className={btn('ghost', 'sm', 'h-9 shrink-0')}>
            Open <IconArrowUpRight size={12} />
          </a>
        )}
      </div>
      {error && <p className="text-[12px] text-[var(--danger)]">{error}</p>}
    </form>
  );
}

/**
 * A row in the review queue. Play and the quick Accept and Pass stay on the
 * row for fast listening; everything else opens in the track panel.
 */
export default function AdminSubmissionCard({ item }: { item: ReviewItem }) {
  const router = useRouter();
  const { track: activeTrack, isPlaying, play, pause } = useAudioPlayer();
  const isDisco = item.delivery === 'disco';
  const isDecided = item.status === 'accepted' || item.status === 'not_accepted';
  const isSent = item.status === 'sent_to_catalog';
  const catalogName = catalogPartnerById(item.catalogId)?.name ?? 'Sonant';
  const [feedback, setFeedback] = useState(item.feedback ?? '');
  // Starts with everything on the brief ticked; untick what the track does not nail.
  // The composer's own tags come first when they gave some.
  const [tags, setTags] = useState(
    item.savedTags ??
      (item.composerInfo && item.composerInfo.genres.length + item.composerInfo.moods.length > 0
        ? { genres: item.composerInfo.genres, moods: item.composerInfo.moods }
        : { genres: item.briefGenres, moods: item.briefMoods }),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [confirmPass, setConfirmPass] = useState(false);

  async function handleDecision(decision: SubmissionDecision): Promise<boolean> {
    if (decision === 'accepted' && (tags.genres.length === 0 || tags.moods.length === 0)) {
      setError('Tag at least one genre and one mood this track nails.');
      return false;
    }
    setSubmitting(true);
    setError(null);
    let result: Awaited<ReturnType<typeof recordDecision>>;
    try {
      result = await recordDecision({
        submissionId: item.id,
        decision,
        feedback,
        catalogId: item.catalogId,
        tags: decision === 'accepted' ? tags : undefined,
      });
    } catch {
      setSubmitting(false);
      router.refresh();
      setError('The page lost touch with the server. Reload to see whether it saved before trying again.');
      return false;
    }
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return false;
    }
    router.refresh();
    return true;
  }

  const isCurrentlyPlaying = isPlaying && (activeTrack?.submissionId === item.id || (!!item.audioUrl && activeTrack?.url === item.audioUrl));

  function handlePlay(event?: React.MouseEvent) {
    event?.stopPropagation();
    if (!item.audioUrl) return;
    if (isCurrentlyPlaying) return pause();
    rememberTrack(item);
    play({ url: item.audioUrl, fileName: item.trackTitle, briefId: item.briefId, briefName: item.projectName, submissionId: item.id });
  }

  const pill: { label: string; tone: Tone } = isDisco
    ? item.deliveryConfirmedAt
      ? { label: 'Delivered', tone: 'positive' }
      : { label: 'Clicked through', tone: 'warning' }
    : status_(item.status, isSent, catalogName, item.handoff, !!catalogPartnerById(item.catalogId)?.exclusive);

  const composer = item.composerName || item.composerEmail;
  const undecided = !isDisco && !isDecided;
  const version = item.versions.find((v) => v.current)?.n;

  async function pass() {
    if (!confirmPass) {
      setConfirmPass(true);
      window.setTimeout(() => setConfirmPass(false), 3000);
      return;
    }
    setConfirmPass(false);
    await handleDecision('not_accepted');
  }

  return (
    <div
      data-queue-row
      className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden transition-colors outline-none hover:border-[var(--border-hover)] data-[active=true]:border-[var(--signal-line)] data-[active=true]:shadow-[0_0_0_3px_var(--signal-soft)]"
    >
      <div className="flex items-center gap-3 md:gap-4 pl-3 pr-3 md:pl-4 py-3">
        <button
          type="button"
          data-action="play"
          onClick={handlePlay}
          disabled={!item.audioUrl}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
            isCurrentlyPlaying
              ? 'bg-[var(--signal)] text-[#0A0A0A]'
              : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-hover)]'
          }`}
          aria-label={isCurrentlyPlaying ? 'Pause' : `Play ${item.trackTitle}`}
        >
          <PlayPauseIcon playing={isCurrentlyPlaying} size={11} />
        </button>
        <button
          type="button"
          data-action="toggle"
          onClick={() => openTrackPanel(item.id, item)}
          className="min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px_150px] gap-x-4 items-center text-left"
          aria-label={`Open ${item.trackTitle}`}
        >
          <span className="min-w-0">
            <span className="flex items-baseline gap-2 min-w-0">
              <span className="text-[14px] font-medium truncate">{item.trackTitle}</span>
              {version && <span className="shrink-0 text-[12px] text-[var(--signal)]">Version {version}</span>}
            </span>
            <span className="block text-[12px] text-[var(--text-dim)] truncate">
              {[composer, item.composerInfo?.bpm ? `${item.composerInfo.bpm} BPM` : null, item.composerInfo?.key || null].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="hidden md:block min-w-0 text-[14px] text-[var(--text-secondary)] truncate">{item.projectName}</span>
          <span className="hidden xl:block text-[13px] text-[var(--text-muted)] tabular-nums">{item.submittedAt}</span>
          <span className="justify-self-end md:justify-self-start">
            <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
          </span>
        </button>
        {undecided ? (
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button type="button" data-action="pass" onClick={pass} disabled={submitting} className={btn(confirmPass ? 'danger' : 'ghost', 'sm', 'px-3')}>
              {confirmPass ? 'Confirm pass' : 'Pass'}
            </button>
            <button type="button" data-action="accept" onClick={() => setAccepting(true)} disabled={submitting} className={btn('accent', 'sm')}>
              Accept
            </button>
          </div>
        ) : (
          <span className="hidden sm:block text-[var(--text-dimmer)]" aria-hidden="true">
            <IconChevronRight size={14} />
          </span>
        )}
      </div>

      {accepting && (
        <Modal title="Accept this track" subtitle={`${item.trackTitle} · ${composer}`} onClose={() => setAccepting(false)} locked={submitting}
          footer={
            <>
              <button
                type="button"
                onClick={async () => {
                  const ok = await handleDecision('accepted');
                  if (ok) setAccepting(false);
                }}
                disabled={submitting || tags.genres.length === 0 || tags.moods.length === 0}
                className={btn('accent', 'lg', 'flex-1')}
              >
                {submitting ? 'Accepting…' : 'Accept'}
              </button>
              <button type="button" onClick={() => setAccepting(false)} disabled={submitting} className={btn('secondary', 'lg')}>
                Cancel
              </button>
            </>
          }
        >
          <div className="px-6 py-6 flex flex-col gap-5">
            <div>
              <p className="text-[14px] font-medium">What does it nail?</p>
              <p className="mt-0.5 mb-3 text-[13px] text-[var(--text-muted)]">These tag the composer on the roster. Only admins see them.</p>
              <TagPicker genreOptions={item.briefGenres} moodOptions={item.briefMoods} value={tags} onChange={setTags} />
            </div>
            <label className="block">
              <span className="block text-[13px] text-[var(--text-muted)] mb-1.5">Note to the composer (optional)</span>
              <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={2} className={textareaClass} />
            </label>
            {error && (
              <p role="alert" className="text-[13px] text-[var(--danger)]">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
      {error && !accepting && (
        <p role="alert" className="px-4 pb-3 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

export function status_(
  status: string,
  isSent: boolean,
  catalogName: string,
  handoff: AdminHandoff | null,
  exclusive = false,
): { label: string; tone: Tone } {
  // The same words the composer sees in My music.
  if (status === 'accepted') {
    if (handoff && !handoff.agreedAt) return { label: 'Awaiting signature', tone: 'warning' };
    if (handoff && exclusive) return { label: 'Exclusive', tone: 'positive' };
    return { label: 'Accepted', tone: 'positive' };
  }
  if (status === 'not_accepted') return { label: 'Not accepted', tone: 'muted' };
  if (isSent) return { label: 'Shortlisted', tone: 'info' };
  return { label: 'To review', tone: 'warning' };
}

/** Who wrote it, each writer's share and IDs, and whether co-writers confirmed. */
function SplitsBlock({ splits }: { splits: SplitsSummary }) {
  return (
    <div className="mt-4 pt-4 border-t border-[var(--border-base)]">
      <p className="text-[12px] text-[var(--text-dim)] mb-2">Writers</p>
      <SplitsTable splits={splits} />
      <p className="mt-3 text-[12px] text-[var(--text-dim)]">{codesLine(splits)}</p>
    </div>
  );
}

export function HandoffPanel({ handoff, catalogName, splits }: { handoff: AdminHandoff; catalogName: string; splits: SplitsSummary | null }) {
  if (!handoff.agreedAt) {
    return (
      <div className="rounded-xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-4 py-3 text-[13px] text-[var(--signal)]">
        Waiting on the composer to sign on with {catalogName}.
      </div>
    );
  }
  const r = handoff.rights;
  const rows: [string, string][] = r
    ? [
        ['Legal name', r.legalName],
        ['PRO', r.pro],
        ['Composer IPI', r.composerIpi],
        ['Publisher', r.publisherName || 'None'],
        ['Publisher IPI', r.publisherIpi || 'None'],
        ['Human-made', handoff.humanMade ? 'Confirmed' : 'Not confirmed'],
        ['Stems', handoff.noStems ? 'None, full mix only' : 'Linked'],
      ]
    : [];
  return (
    <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-base)] p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <StatusPill tone="positive">
          Signed {new Date(handoff.agreedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
        </StatusPill>
        <span className="text-[12px] text-[var(--text-dim)]">Ready for {catalogName}</span>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 mb-1">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[12px] text-[var(--text-dim)]">{k}</dt>
            <dd className="text-[13px] break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {handoff.stemsUrl && (
        <a href={handoff.stemsUrl} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'sm', 'mt-3')}>
          Open stems <IconArrowUpRight size={12} />
        </a>
      )}
      {splits && <SplitsBlock splits={splits} />}
    </div>
  );
}
