'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { recordDecision, type SubmissionDecision } from '@/app/briefs/actions';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import BriefArt from '@/components/BriefArt';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import TagPicker from '@/components/TagPicker';
import { CatalogLinkField, HandoffPanel, TrackFacts, status_ } from '@/components/AdminSubmissionCard';
import { StatusPill, btn, textareaClass, type Tone } from '@/components/ui';
import { IconArrowUpRight, IconBriefcase, IconBriefs, IconClose, IconDownload } from '@/components/shell/icons';
import { catalogPartnerById } from '@/lib/partners';
import { titleCase } from '@/lib/sound';
import { OPEN_TRACK_EVENT, openTrackPanel, rememberTrack, type OpenTrackDetail } from '@/lib/track-panel';
import type { ReviewItem, ReviewSend } from '@/lib/review-items';

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function sendStatus(s: ReviewSend): { label: string; tone: Tone } {
  if (s.status === 'accepted') return { label: s.isClient ? 'Picked' : 'Accepted', tone: 'positive' };
  if (s.status === 'not_accepted') return { label: 'Not accepted', tone: 'muted' };
  if (s.status === 'sent_to_catalog') return { label: s.isClient ? 'Sent to the client' : 'Shortlisted', tone: 'info' };
  return { label: 'To review', tone: 'warning' };
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The genres and moods a house tagged an accepted track with, editable in place. */
function HouseTags({ item, onSaved }: { item: ReviewItem; onSaved: () => void }) {
  const start = item.savedTags ?? { genres: item.composerInfo?.genres ?? [], moods: item.composerInfo?.moods ?? [] };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/admin/roster/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: item.id, ...draft }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? 'Could not save.');
    setEditing(false);
    onSaved();
  }

  const tags = item.savedTags ? [...item.savedTags.genres, ...item.savedTags.moods] : [];
  return (
    <Section
      title="Your tags"
      action={
        !editing && (
          <button type="button" onClick={() => setEditing(true)} className="text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            {tags.length ? 'Edit' : 'Add tags'}
          </button>
        )
      }
    >
      {editing ? (
        <div className="flex flex-col gap-3">
          <TagPicker
            genreOptions={[...new Set([...item.briefGenres, ...(item.composerInfo?.genres ?? [])])]}
            moodOptions={[...new Set([...item.briefMoods, ...(item.composerInfo?.moods ?? [])])]}
            value={draft}
            onChange={setDraft}
          />
          {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={busy} className={btn('primary', 'sm')}>
              {busy ? 'Saving…' : 'Save tags'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className={btn('ghost', 'sm')}>
              Cancel
            </button>
          </div>
        </div>
      ) : tags.length ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--accent-soft)] text-[12px] text-[var(--text-secondary)]">
              {titleCase(t)}
            </span>
          ))}
        </div>
      ) : (
        <StatusPill tone="warning">Needs tags</StatusPill>
      )}
      <p className="mt-2 text-[12px] text-[var(--text-dim)]">They place the composer on your roster and filter your catalog. Only your team sees them.</p>
    </Section>
  );
}

/**
 * One submitted track, the way a house sees it: the sound, where it went,
 * sign-on and stems, the catalog link, and the decision. The same panel
 * opens from the review queue, the roster, the catalog, and the player.
 */
export function HouseTrackPanel({ item, onClose, onChanged }: { item: ReviewItem; onClose: () => void; onChanged: () => void }) {
  const router = useRouter();
  const { track: active, isPlaying, play, pause } = useAudioPlayer();
  const isDisco = item.delivery === 'disco';
  const isDecided = item.status === 'accepted' || item.status === 'not_accepted';
  const isSent = item.status === 'sent_to_catalog';
  const undecided = !isDisco && !isDecided;
  const catalogName = catalogPartnerById(item.catalogId)?.name ?? 'Sonant';
  const canShortlist = item.catalogId !== 'sonant' && !isSent;
  const [feedback, setFeedback] = useState(item.feedback ?? '');
  const [tags, setTags] = useState(
    item.savedTags ??
      (item.composerInfo && item.composerInfo.genres.length + item.composerInfo.moods.length > 0
        ? { genres: item.composerInfo.genres, moods: item.composerInfo.moods }
        : { genres: item.briefGenres, moods: item.briefMoods }),
  );
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmPass, setConfirmPass] = useState(false);
  const deciding = undecided || changing;
  const pill = isDisco
    ? item.deliveryConfirmedAt
      ? { label: 'Delivered', tone: 'positive' as Tone }
      : { label: 'Clicked through', tone: 'warning' as Tone }
    : item.isClient && isSent
      ? { label: 'Sent to the client', tone: 'info' as Tone }
      : status_(item.status, isSent, catalogName, item.handoff);
  const playing = isPlaying && (active?.submissionId === item.id || (!!item.audioUrl && active?.url === item.audioUrl));
  const composer = item.composerName || item.composerEmail;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [onClose]);

  function togglePlay() {
    if (!item.audioUrl) return;
    if (playing) pause();
    else play({ url: item.audioUrl, fileName: item.trackTitle, briefId: item.briefId, briefName: item.projectName, submissionId: item.id });
  }

  async function decide(decision: SubmissionDecision) {
    if (decision === 'accepted' && (tags.genres.length === 0 || tags.moods.length === 0)) {
      setError('Tag at least one genre and one mood this track nails.');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await recordDecision({
      submissionId: item.id,
      decision,
      feedback,
      catalogId: item.catalogId,
      tags: decision === 'accepted' ? tags : undefined,
    });
    setBusy(false);
    if (result.error) return setError(result.error);
    setChanging(false);
    router.refresh();
    onChanged();
  }

  async function pass() {
    if (!confirmPass) {
      setConfirmPass(true);
      window.setTimeout(() => setConfirmPass(false), 3000);
      return;
    }
    setConfirmPass(false);
    await decide('not_accepted');
  }

  async function delivered(confirmed: boolean) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/admin/submissions/delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: item.id, confirmed }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not update delivery.');
    router.refresh();
    onChanged();
  }

  return createPortal(
    <div className="fixed inset-x-0 top-0 bottom-[var(--player-h,0px)] z-[60]" role="dialog" aria-modal="true" aria-label={item.trackTitle}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 animate-fade" />
      <div className="absolute inset-y-0 right-0 w-full sm:w-[480px] bg-[var(--bg-sidebar)] border-l border-[var(--border-card)] flex flex-col animate-sheet">
        <div className="flex items-center justify-between px-6 h-16 border-b border-[var(--border-base)] shrink-0">
          <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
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
            <span className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)]">
              <BriefArt seed={item.briefId} size="sm" />
              {item.audioUrl && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pause' : `Play ${item.trackTitle}`}
                  className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 text-white transition-colors"
                >
                  <PlayPauseIcon playing={playing} size={14} />
                </button>
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] leading-snug break-words">{item.trackTitle}</h2>
              <p className="mt-0.5 text-[14px] text-[var(--text-secondary)] break-words">{composer}</p>
              {item.composerName && <p className="text-[12px] text-[var(--text-dim)] break-all">{item.composerEmail}</p>}
            </div>
          </div>

          {isDisco ? (
            <p className="mt-6 text-[14px] text-[var(--text-muted)]">A click-through to Disco. Mark it delivered once it is in the inbox.</p>
          ) : (
            <>
              <Section title="The sound">{item.composerInfo ? <TrackFacts info={item.composerInfo} /> : <p className="text-[14px] text-[var(--text-muted)]">The composer gave no details.</p>}</Section>

              {item.status === 'accepted' && !item.isClient && <HouseTags key={JSON.stringify(item.savedTags)} item={item} onSaved={() => { router.refresh(); onChanged(); }} />}

              {item.status === 'accepted' && !item.isClient && (!item.handoff || item.handoff.agreedAt) && (
                <div className="mt-8">
                  <CatalogLinkField key={item.catalogLink ?? ''} submissionId={item.id} catalogName={catalogName} initial={item.catalogLink} />
                </div>
              )}

              {item.handoff && (
                <Section title="Sign-on">
                  <HandoffPanel handoff={item.handoff} catalogName={catalogName} splits={item.splits} />
                </Section>
              )}
            </>
          )}

          <Section title="Where it went">
            <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
              {item.sends.map((s) => {
                const st = sendStatus(s);
                const here = s.submissionId === item.id;
                const Icon = s.isClient ? IconBriefcase : IconBriefs;
                return (
                  <li key={s.submissionId}>
                    <button
                      type="button"
                      disabled={here}
                      onClick={() => openTrackPanel(s.submissionId)}
                      className={`w-full text-left flex items-center gap-3 px-4 py-3 ${here ? 'bg-[var(--accent-soft)]' : 'row-hover'}`}
                    >
                      <span className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)] shrink-0" title={s.isClient ? 'Custom brief' : 'Library brief'}>
                        <Icon size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium truncate">{s.briefName}</span>
                        <span className="block text-[12px] text-[var(--text-dim)] truncate">
                          {s.isClient ? 'Custom brief' : 'Library brief'} · {shortDate(s.at)}
                        </span>
                      </span>
                      <StatusPill tone={st.tone}>{st.label}</StatusPill>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Link
              href={item.isClient ? `/projects/${item.briefId}` : `/briefs/${item.briefId}`}
              className="mt-3 inline-flex items-center gap-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Open {item.isClient ? 'the custom brief' : 'the brief'} <IconArrowUpRight size={12} />
            </Link>
          </Section>

          {!isDisco && deciding && (
            <>
              {(undecided || item.status !== 'accepted') && !item.isClient && (
                <Section title="What does it nail?">
                  <p className="-mt-1 mb-3 text-[13px] text-[var(--text-muted)]">Untick what it does not. These tag the composer on your roster when you accept.</p>
                  <TagPicker genreOptions={item.briefGenres} moodOptions={item.briefMoods} value={tags} onChange={setTags} />
                </Section>
              )}
              <Section title="Note to the composer">
                <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Optional. Sent with the decision email." rows={3} className={textareaClass} />
              </Section>
            </>
          )}

          {!isDisco && isDecided && !changing && (
            <div className="mt-8 flex items-center gap-2 text-[13px] text-[var(--text-dim)]">
              {item.feedback && <span className="flex-1 min-w-0">Your note: “{item.feedback}”</span>}
              <button type="button" onClick={() => setChanging(true)} className="ml-auto underline underline-offset-4 hover:text-[var(--text-primary)]">
                Change the decision
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-6 text-[13px] text-[var(--danger)]">
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-base)] flex flex-wrap gap-2 shrink-0">
          {isDisco ? (
            <>
              <button type="button" onClick={() => void delivered(!item.deliveryConfirmedAt)} disabled={busy} className={btn(item.deliveryConfirmedAt ? 'secondary' : 'accent', 'md', 'flex-1')}>
                {item.deliveryConfirmedAt ? 'Undo delivered' : 'Mark delivered'}
              </button>
              {item.discoInboxUrl && (
                <a href={item.discoInboxUrl} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'md')}>
                  Disco inbox <IconArrowUpRight size={12} />
                </a>
              )}
            </>
          ) : deciding ? (
            <>
              {item.status !== 'accepted' && (
                <button type="button" onClick={() => void decide('accepted')} disabled={busy} className={btn('accent', 'md', 'flex-1')}>
                  {busy ? 'Saving…' : 'Accept and email them'}
                </button>
              )}
              {undecided && canShortlist && (
                <button type="button" onClick={() => void decide('sent_to_catalog')} disabled={busy} className={btn('secondary', 'md')}>
                  Shortlist
                </button>
              )}
              {item.status !== 'not_accepted' && (
                <button type="button" onClick={() => void pass()} disabled={busy} className={btn(confirmPass ? 'danger' : 'secondary', 'md')}>
                  {confirmPass ? 'Confirm pass' : 'Pass'}
                </button>
              )}
              {changing && (
                <button type="button" onClick={() => setChanging(false)} className={btn('ghost', 'md')}>
                  Cancel
                </button>
              )}
            </>
          ) : (
            <>
              {item.catalogLink && (
                <a href={item.catalogLink} target="_blank" rel="noopener noreferrer" className={btn('primary', 'md', 'flex-1')}>
                  Open in {catalogName} <IconArrowUpRight size={12} />
                </a>
              )}
              {item.downloadHref && (
                <a href={item.downloadHref} download={item.audioName || true} className={btn('secondary', 'md', item.catalogLink ? '' : 'flex-1')}>
                  <IconDownload size={13} /> Download
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Listens for openTrackPanel() anywhere on a house's pages and shows the
 * panel, loading the track when it was not handed over already.
 */
export default function HouseTrackHost() {
  const [open, setOpen] = useState<{ id: string; item: ReviewItem | null } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (id: string) => {
    setFailed(false);
    const res = await fetch(`/api/admin/track-panel/${id}`, { cache: 'no-store' }).catch(() => null);
    const json = res?.ok ? ((await res.json()) as { item?: ReviewItem }) : null;
    if (json?.item) rememberTrack(json.item);
    setOpen((cur) => (cur?.id === id ? { id, item: json?.item ?? cur.item } : cur));
    if (!json?.item) setFailed(true);
  }, []);

  useEffect(() => {
    function onOpen(e: Event) {
      const { id, item } = (e as CustomEvent<OpenTrackDetail>).detail;
      e.preventDefault();
      setOpen({ id, item: item ?? null });
      if (!item) void load(id);
    }
    window.addEventListener(OPEN_TRACK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TRACK_EVENT, onOpen);
  }, [load]);

  const close = useCallback(() => setOpen(null), []);
  if (!open) return null;
  if (!open.item) {
    return createPortal(
      <div className="fixed inset-x-0 top-0 bottom-[var(--player-h,0px)] z-[60]" role="dialog" aria-modal="true" aria-label="Track">
        <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 bg-black/70 animate-fade" />
        <div className="absolute inset-y-0 right-0 w-full sm:w-[480px] bg-[var(--bg-sidebar)] border-l border-[var(--border-card)] flex items-center justify-center text-[14px] text-[var(--text-muted)] animate-sheet">
          {failed ? 'Could not load this track.' : 'Loading…'}
        </div>
      </div>,
      document.body,
    );
  }
  return <HouseTrackPanel key={`${open.item.id}:${open.item.status}:${open.item.catalogLink ?? ''}`} item={open.item} onClose={close} onChanged={() => void load(open.id)} />;
}
