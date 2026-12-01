'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { recordDecision, type SubmissionDecision } from '@/app/briefs/actions';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { StatusPill, btn, inputClass, textareaClass, type Tone } from '@/components/ui';
import { IconArrowUpRight, IconChevronRight, IconDownload } from '@/components/shell/icons';
import { catalogPartnerById } from '@/lib/partners';
import { STATUS_LABEL as SPLIT_STATUS, formatIsrc, type SplitsSummary } from '@/lib/splits';
import TagPicker from '@/components/TagPicker';
import Link from 'next/link';
import Modal from '@/components/Modal';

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
function TrackFacts({ info }: { info: ComposerTrackInfo }) {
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

type AdminSubmissionCardProps = {
  submissionId: string;
  briefId: string;
  projectName: string;
  composerEmail: string;
  status: string;
  existingFeedback: string | null;
  submittedAt: string;
  briefType?: 'client' | 'catalog';
  delivery?: 'upload' | 'disco';
  discoInboxUrl?: string | null;
  deliveryConfirmedAt?: string | null;
  audioUrl?: string | null;
  audioName?: string | null;
  downloadHref?: string | null;
  playlistHref?: string | null;
  catalogId?: string;
  handoff?: AdminHandoff | null;
  briefGenres?: string[];
  briefMoods?: string[];
  savedTags?: { genres: string[]; moods: string[] } | null;
  /** The public link to this track in the house catalog, once added. */
  catalogLink?: string | null;
  composerInfo?: ComposerTrackInfo | null;
  /** Writers, shares, and codes the composer gave at sign-on. */
  splits?: SplitsSummary | null;
};

/** The last step after a track is accepted: where it lives in the house catalog. */
function CatalogLinkField({ submissionId, catalogName, initial }: { submissionId: string; catalogName: string; initial: string | null }) {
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
        <p className="text-[13px] font-medium">{saved ? 'In the catalog' : 'Last step: add the catalog link'}</p>
        <p className="mt-0.5 text-[12px] text-[var(--text-muted)] leading-relaxed">
          {saved
            ? 'The composer can open it from My music.'
            : `Once the track is up in ${catalogName}, paste its link. The composer gets an email so they can hear it there.`}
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

export default function AdminSubmissionCard({
  submissionId,
  briefId,
  projectName,
  composerEmail,
  status,
  existingFeedback,
  submittedAt,
  delivery = 'upload',
  discoInboxUrl = null,
  deliveryConfirmedAt = null,
  audioUrl = null,
  audioName = null,
  downloadHref = null,
  playlistHref = null,
  catalogId = 'sonant',
  handoff = null,
  briefGenres = [],
  briefMoods = [],
  savedTags = null,
  catalogLink = null,
  composerInfo = null,
  splits = null,
  briefType = 'catalog',
}: AdminSubmissionCardProps) {
  const router = useRouter();
  const { track: activeTrack, isPlaying, play, pause } = useAudioPlayer();
  const isDisco = delivery === 'disco';
  const isDecided = status === 'accepted' || status === 'not_accepted';
  const isSent = status === 'sent_to_catalog';
  const catalogName = catalogPartnerById(catalogId)?.name ?? 'Sonant';
  const selectedCatalog = catalogId;
  const canSend = selectedCatalog !== 'sonant';
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState(existingFeedback ?? '');
  // Starts with everything on the brief ticked; untick what the track does not nail.
  // The composer's own tags come first when they gave some.
  const [tags, setTags] = useState(
    savedTags ??
      (composerInfo && composerInfo.genres.length + composerInfo.moods.length > 0
        ? { genres: composerInfo.genres, moods: composerInfo.moods }
        : { genres: briefGenres, moods: briefMoods }),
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
    const result = await recordDecision({
      submissionId,
      decision,
      feedback,
      catalogId: selectedCatalog,
      tags: decision === 'accepted' ? tags : undefined,
    });
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return false;
    }
    setOpen(false);
    router.refresh();
    return true;
  }

  async function handleDelivered(confirmed: boolean) {
    setSubmitting(true);
    setError(null);
    const res = await fetch('/api/admin/submissions/delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId, confirmed }),
    });
    setSubmitting(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError((json as { error?: string }).error ?? 'Could not update delivery.');
      return;
    }
    router.refresh();
  }

  const isCurrentlyPlaying = !!audioUrl && activeTrack?.url === audioUrl && isPlaying;

  function handlePlay(event?: React.MouseEvent) {
    event?.stopPropagation();
    if (!audioUrl) return;
    if (isCurrentlyPlaying) pause();
    else play({ url: audioUrl, fileName: audioName || 'Submission', briefId, briefName: projectName });
  }

  const pill: { label: string; tone: Tone } = isDisco
    ? deliveryConfirmedAt
      ? { label: 'Delivered', tone: 'positive' }
      : { label: 'Clicked through', tone: 'warning' }
    : status_(status, isSent, catalogName, handoff);

  const [composerName, composerAddress] = composerEmail.includes(' · ')
    ? composerEmail.split(' · ')
    : ['', composerEmail];
  const trackTitle = audioName?.replace(/\.[^/.]+$/, '') || (isDisco ? 'Disco delivery' : 'Untitled track');
  const undecided = !isDisco && !isDecided;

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
      className={`rounded-2xl border bg-[var(--bg-card)] overflow-hidden transition-colors outline-none data-[active=true]:border-[var(--signal-line)] data-[active=true]:shadow-[0_0_0_3px_var(--signal-soft)] ${
        open ? 'border-[var(--border-subtle)]' : 'border-[var(--border-card)]'
      }`}
    >
      <div className="flex items-center gap-3 md:gap-4 pl-3 pr-3 md:pl-4 py-3">
        <button
          type="button"
          data-action="play"
          onClick={handlePlay}
          disabled={!audioUrl}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
            isCurrentlyPlaying
              ? 'bg-[var(--signal)] text-[#0A0A0A]'
              : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-hover)]'
          }`}
          aria-label={isCurrentlyPlaying ? 'Pause' : `Play ${trackTitle}`}
        >
          <PlayPauseIcon playing={isCurrentlyPlaying} size={11} />
        </button>
        <button
          type="button"
          data-action="toggle"
          onClick={() => setOpen((o) => !o)}
          className="min-w-0 flex-1 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px_150px] gap-x-4 items-center text-left"
          aria-expanded={open}
        >
          <span className="min-w-0">
            <span className="block text-[14px] font-medium truncate">{trackTitle}</span>
            <span className="block text-[12px] text-[var(--text-dim)] truncate">
              {[composerName || composerAddress, composerInfo?.bpm ? `${composerInfo.bpm} BPM` : null, composerInfo?.key || null].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="hidden md:block min-w-0 text-[14px] text-[var(--text-secondary)] truncate">{projectName}</span>
          <span className="hidden xl:block text-[13px] text-[var(--text-muted)] tabular-nums">{submittedAt}</span>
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
          <span className={`hidden sm:block text-[var(--text-dimmer)] transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden="true">
            <IconChevronRight size={14} />
          </span>
        )}
      </div>

      {open && (
        <div className="border-t border-[var(--border-base)] grid lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="p-4 md:p-5 flex flex-col gap-4 min-w-0">
            {isDisco ? (
              <p className="text-[14px] text-[var(--text-muted)]">A click-through to Disco. Mark it delivered once it is in the inbox.</p>
            ) : (
              <>
                {composerInfo && <TrackFacts info={composerInfo} />}
                {handoff && <HandoffPanel handoff={handoff} catalogName={catalogName} splits={splits ?? null} />}
                {status === 'accepted' && briefType !== 'client' && (!handoff || handoff.agreedAt) && (
                  <CatalogLinkField submissionId={submissionId} catalogName={catalogName} initial={catalogLink} />
                )}
                <label className="block">
                  <span className="block text-[13px] text-[var(--text-muted)] mb-1.5">Note to the composer (optional)</span>
                  <textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Sent with the decision email."
                    rows={2}
                    className={textareaClass}
                  />
                </label>
                {status === 'accepted' && (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    {savedTags ? <>Tagged {[...savedTags.genres, ...savedTags.moods].join(' · ')}. </> : <>Not tagged yet. </>}
                    <Link href="/admin?tab=roster" className="underline underline-offset-4 hover:text-[var(--text-primary)]">
                      Edit in roster
                    </Link>
                  </p>
                )}
              </>
            )}

            {error && (
              <p role="alert" className="text-[13px] text-[var(--danger)]">
                {error}
              </p>
            )}

            <div className="flex gap-2 flex-wrap items-center">
              {isDisco ? (
                deliveryConfirmedAt ? (
                  <button type="button" onClick={() => handleDelivered(false)} disabled={submitting} className={btn('secondary', 'sm')}>
                    Undo delivered
                  </button>
                ) : (
                  <button type="button" onClick={() => handleDelivered(true)} disabled={submitting} className={btn('accent', 'sm')}>
                    Mark delivered
                  </button>
                )
              ) : (
                <>
                  {undecided && canSend && !isSent && (
                    <button type="button" onClick={() => handleDecision('sent_to_catalog')} disabled={submitting} className={btn('secondary', 'sm')}>
                      Shortlist
                    </button>
                  )}
                  {undecided && (
                    <>
                      <button type="button" onClick={pass} disabled={submitting} className={btn(confirmPass ? 'danger' : 'secondary', 'sm', 'sm:hidden')}>
                        {confirmPass ? 'Confirm pass' : 'Pass'}
                      </button>
                      <button type="button" onClick={() => setAccepting(true)} disabled={submitting} className={btn('accent', 'sm', 'sm:hidden')}>
                        Accept
                      </button>
                    </>
                  )}
                  {isDecided && (
                    <>
                      <span className="text-[12px] text-[var(--text-dim)]">Change the decision:</span>
                      {status !== 'accepted' && (
                        <button type="button" onClick={() => setAccepting(true)} disabled={submitting} className={btn('secondary', 'sm')}>
                          Accept
                        </button>
                      )}
                      {status !== 'not_accepted' && (
                        <button type="button" onClick={pass} disabled={submitting} className={btn(confirmPass ? 'danger' : 'secondary', 'sm')}>
                          {confirmPass ? 'Confirm pass' : 'Pass'}
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <aside className="border-t lg:border-t-0 lg:border-l border-[var(--border-base)] p-4 md:p-5 flex flex-col gap-3 bg-[var(--bg-card-deep)] text-[13px]">
            <div>
              <p className="text-[var(--text-dim)]">Composer</p>
              <p className="mt-0.5 break-words">{composerName || composerAddress}</p>
              {composerName && <p className="text-[var(--text-muted)] break-all">{composerAddress}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <a href={`/briefs/${briefId}`} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'sm', 'justify-between')}>
                View brief <IconArrowUpRight size={12} />
              </a>
              {downloadHref && (
                <a href={downloadHref} download={audioName || true} className={btn('secondary', 'sm', 'justify-between')}>
                  Download track <IconDownload size={12} />
                </a>
              )}
              {isDisco && discoInboxUrl && (
                <a href={discoInboxUrl} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'sm', 'justify-between')}>
                  Open Disco inbox <IconArrowUpRight size={12} />
                </a>
              )}
              {playlistHref && (
                <a href={playlistHref} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'sm', 'justify-between')}>
                  Brief playlist <IconArrowUpRight size={12} />
                </a>
              )}
            </div>
          </aside>
        </div>
      )}

      {accepting && (
        <Modal title="Accept this track" subtitle={`${trackTitle} · ${composerName || composerAddress}`} onClose={() => setAccepting(false)} locked={submitting}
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
                {submitting ? 'Accepting…' : 'Accept and email them'}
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
              <TagPicker genreOptions={briefGenres} moodOptions={briefMoods} value={tags} onChange={setTags} />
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
    </div>
  );
}

function status_(
  status: string,
  isSent: boolean,
  catalogName: string,
  handoff: AdminHandoff | null,
): { label: string; tone: Tone } {
  if (status === 'accepted') {
    if (handoff) return handoff.agreedAt ? { label: 'Accepted · signed', tone: 'positive' } : { label: 'Awaiting signature', tone: 'signal' };
    return { label: 'Accepted', tone: 'positive' };
  }
  if (status === 'not_accepted') return { label: 'Not accepted', tone: 'muted' };
  if (isSent) return { label: 'Shortlisted', tone: 'info' };
  return { label: 'To review', tone: 'warning' };
}

/** Who wrote it, each writer's share and IDs, and whether co-writers confirmed. */
function SplitsTable({ splits }: { splits: SplitsSummary }) {
  const tone = (s: SplitsSummary['writers'][number]['status']): Tone =>
    s === 'confirmed' || s === 'self' ? 'positive' : s === 'disputed' ? 'warning' : 'muted';
  return (
    <div className="mt-4 pt-4 border-t border-[var(--border-base)]">
      <p className="text-[12px] text-[var(--text-dim)] mb-2">Writers</p>
      <ul className="flex flex-col gap-2">
        {splits.writers.map((w) => (
          <li key={`${w.name}-${w.share}`} className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-[13px] font-medium">{w.name}</span>
              <span className="block text-[12px] text-[var(--text-dim)]">
                {[w.pro, w.ipi ? `IPI ${w.ipi}` : null, w.publisherName ? `${w.publisherName}${w.publisherIpi ? ` (IPI ${w.publisherIpi})` : ''}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'No PRO or IPI yet'}
              </span>
              {w.status === 'disputed' && w.note && <span className="block mt-1 text-[12px] text-[var(--warning)]">“{w.note}”</span>}
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {!w.you && <StatusPill tone={tone(w.status)}>{SPLIT_STATUS[w.status]}</StatusPill>}
              <span className="text-[14px] font-semibold tabular-nums">{w.share}%</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] text-[var(--text-dim)]">
        ISRC {splits.isrc ? formatIsrc(splits.isrc) : 'not given'} · ISWC {splits.iswc || 'not given'}
      </p>
    </div>
  );
}

function HandoffPanel({ handoff, catalogName, splits }: { handoff: AdminHandoff; catalogName: string; splits: SplitsSummary | null }) {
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
          Signed {new Date(handoff.agreedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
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
      {splits && <SplitsTable splits={splits} />}
    </div>
  );
}
