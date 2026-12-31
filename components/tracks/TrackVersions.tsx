'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { btn, fieldLabel, textareaClass } from '@/components/ui';
import { IconUpload } from '@/components/shell/icons';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import { MAX_AUDIO_BYTES, MAX_AUDIO_LABEL } from '@/lib/audio-upload';
import { postJson, putToSignedUrl } from '@/lib/upload-client';
import { VERSION_NOTE_MAX, type VersionsInfo } from '@/lib/track-versions';

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Plays one version in the player bar, from a link or by asking for a fresh one. */
function PlayVersion({ name, source, brief }: { name: string; source: { url: string } | { query: string }; brief: { id: string; name: string } }) {
  const { track, isPlaying, play, pause } = useAudioPlayer();
  const [url, setUrl] = useState<string | null>('url' in source ? source.url : null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const on = !!url && track?.url === url && isPlaying;

  async function toggle() {
    if (on) return pause();
    let next = url;
    if (!next && 'query' in source) {
      setState('loading');
      const res = await fetch(`/api/tracks/play?${source.query}`).catch(() => null);
      next = res?.ok ? (((await res.json().catch(() => ({}))) as { url?: string }).url ?? null) : null;
      setState(next ? 'idle' : 'failed');
      setUrl(next);
    }
    if (next) play({ url: next, fileName: name, briefId: brief.id, briefName: brief.name });
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={state === 'loading'}
      title={state === 'failed' ? 'Could not load it. Try again.' : undefined}
      aria-label={`${on ? 'Pause' : 'Play'} ${name}`}
      className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center transition-colors disabled:opacity-50 ${
        on ? 'bg-[var(--signal)] text-[#0A0A0A]' : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)]'
      } ${state === 'failed' ? 'text-[var(--danger)]' : ''}`}
    >
      <PlayPauseIcon playing={on} size={10} />
    </button>
  );
}

export type VersionRow = {
  n: number;
  at: string;
  note: string;
  /** The version in use: the composer's latest, or the one a house is deciding on. */
  tag: string | null;
  source: { url: string } | { query: string } | null;
  notes: { from: string; text: string }[];
};

/** Versions of one track, newest first, each with what was said about it. */
export function VersionList({ title, rows, brief }: { title: string; rows: VersionRow[]; brief: { id: string; name: string } }) {
  return (
    <ul className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
      {[...rows]
        .sort((a, b) => b.n - a.n)
        .map((v) => (
          <li key={v.n} className="px-4 py-3 flex items-start gap-3">
            {v.source ? <PlayVersion name={`${title}, version ${v.n}`} source={v.source} brief={brief} /> : <span className="w-9 shrink-0" />}
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium flex flex-wrap items-center gap-x-2">
                Version {v.n}
                {v.tag && <span className="text-[12px] font-normal text-[var(--signal)]">{v.tag}</span>}
              </p>
              <p className="text-[12px] text-[var(--text-dim)]">{shortDate(v.at)}</p>
              {v.note && <p className="mt-1.5 text-[13px] text-[var(--text-secondary)] leading-relaxed break-words">What changed: {v.note}</p>}
              {v.notes.map((x, i) => (
                <details key={i} className="mt-2 group">
                  <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                    {x.from} <span className="inline-block transition-transform group-open:rotate-90">›</span>
                  </summary>
                  <p className="mt-1.5 text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap break-words">{x.text}</p>
                </details>
              ))}
            </div>
          </li>
        ))}
    </ul>
  );
}

/** The composer's side: every version of a track in My music, and a button to add the next. */
export function ComposerVersions({
  info,
  hideNotes = false,
  onAdded,
}: {
  info: VersionsInfo;
  /** The notes already show elsewhere on the same panel. */
  hideNotes?: boolean;
  onAdded?: () => void;
}) {
  const newest = info.list.at(-1)!.n;
  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em]">Versions</h3>
        {!info.lockedNote && <NewVersionButton info={info} onAdded={onAdded} />}
      </div>
      <VersionList
        title={info.title}
        brief={{ id: '', name: 'My music' }}
        rows={info.list.map((v) => ({
          n: v.n,
          at: v.at,
          note: v.note,
          tag: v.n === newest && info.list.length > 1 ? 'Current' : null,
          source: { query: `track=${encodeURIComponent(info.trackId)}&version=${v.n}` },
          notes: hideNotes ? [] : v.sends.filter((s) => s.feedback).map((s) => ({ from: `Notes from ${s.briefTitle}`, text: s.feedback })),
        }))}
      />
      {info.lockedNote && <p className="mt-2 text-[12px] text-[var(--text-dim)]">{info.lockedNote}</p>}
    </section>
  );
}

/** Upload a rework of a track and send it back to the briefs that had the last one. */
export function NewVersionButton({ info, className, onAdded }: { info: VersionsInfo; className?: string; onAdded?: () => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const next = info.list.at(-1)!.n + 1;
  // Ticked to begin with: briefs still waiting on it, and ones that gave notes to work from.
  const preset = () => info.targets.filter((t) => t.move === 'replace' || t.hasNotes).map((t) => t.briefId);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Saved, but a send did not go through: nothing left to upload. */
  const [savedOnly, setSavedOnly] = useState(false);
  const busy = progress !== null;

  function start() {
    setFile(null);
    setNote('');
    setPicked(preset());
    setConfirmed(false);
    setError(null);
    setSavedOnly(false);
    setOpen(true);
  }

  function close() {
    if (busy) return;
    setOpen(false);
    if (savedOnly) {
      router.refresh();
      onAdded?.();
    }
  }

  // The track panel underneath also closes on Escape, so this takes the key first.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      closeRef.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.(mp3|wav)$/i.test(f.name)) return setError('Tracks need to be MP3 or WAV.');
    if (f.size > MAX_AUDIO_BYTES) return setError(`That file is over ${MAX_AUDIO_LABEL}. Bounce a smaller one.`);
    setError(null);
    setFile(f);
  }

  async function finish() {
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      const ticket = await postJson<{ storagePath: string; signedUrl: string; contentType: string }>(`/api/tracks/${info.trackId}/versions/upload-url`, {
        fileName: file.name,
        fileSize: file.size,
        contentType: file.type,
      });
      await putToSignedUrl(ticket.signedUrl, file, ticket.contentType, setProgress);
      const saved = await postJson<{ version: number; sendError: string | null }>(`/api/tracks/${info.trackId}/versions`, {
        storagePath: ticket.storagePath,
        note,
        briefIds: picked,
      });
      setProgress(null);
      if (saved.sendError) {
        setSavedOnly(true);
        return setError(`Version ${saved.version} is saved, but it did not send: ${saved.sendError} You can send it from the track page.`);
      }
      setOpen(false);
      router.refresh();
      onAdded?.();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : 'The upload did not finish. Try again.');
    }
  }

  return (
    <>
      <button type="button" onClick={start} className={className ?? btn('secondary', 'sm', 'shrink-0')}>
        <IconUpload size={13} /> Upload new version
      </button>
      {open && (
        <Modal
          title={`Upload version ${next}`}
          subtitle={info.title}
          locked={busy}
          onClose={close}
          footer={
            <div className="flex justify-end w-full pt-4 border-t border-[var(--border-base)]">
              {savedOnly ? (
                <button type="button" onClick={close} className={btn('primary', 'md')}>
                  Close
                </button>
              ) : (
                <button type="button" onClick={() => void finish()} disabled={!file || !confirmed || busy} className={btn(picked.length ? 'accent' : 'primary', 'md')}>
                  {busy ? `Uploading ${progress}%` : picked.length ? 'Upload and send' : 'Save version'}
                </button>
              )}
            </div>
          }
        >
          <div className="px-6 py-5 grid gap-5">
            {!savedOnly && (
              <>
                <div>
                  <input ref={input} type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      pick(e.dataTransfer.files?.[0]);
                    }}
                    className="w-full rounded-2xl border border-dashed border-[var(--border-hover)] bg-[var(--bg-card)] px-5 py-6 text-center hover:border-[var(--text-muted)] hover:bg-[var(--bg-elevated)] transition-colors"
                  >
                    <span className="block text-[14px] font-medium truncate">{file ? file.name : 'Drop an MP3 or WAV here'}</span>
                    <span className="block mt-1 text-[12px] text-[var(--text-dim)]">
                      {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · click to change` : `or click to choose a file · up to ${MAX_AUDIO_LABEL}`}
                    </span>
                  </button>
                </div>
                <label>
                  <span className={fieldLabel}>What changed? (optional)</span>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, VERSION_NOTE_MAX))}
                    disabled={busy}
                    rows={3}
                    placeholder="Cleaner low end, louder melody, new intro."
                    className={textareaClass}
                  />
                </label>
                {info.targets.length > 0 && (
                  <div>
                    <span className={fieldLabel}>Send it to</span>
                    <div className="grid gap-2">
                      {info.targets.map((t) => (
                        <label key={t.briefId} className="flex items-start gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={picked.includes(t.briefId)}
                            disabled={busy}
                            onChange={(e) => setPicked((p) => (e.target.checked ? [...p, t.briefId] : p.filter((x) => x !== t.briefId)))}
                            className="mt-1 accent-[var(--signal)]"
                          />
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium">{t.briefTitle}</span>
                            <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] leading-snug">
                              {t.houseName}. {t.move === 'replace' ? 'Takes the place of the version waiting there.' : 'Goes back in for a fresh review.'}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <label className="flex items-start gap-3 text-[14px] leading-snug cursor-pointer">
                  <input type="checkbox" checked={confirmed} disabled={busy} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 accent-[var(--signal)]" />
                  Still original and human-made, with no AI-generated music, stems, or vocals.
                </label>
                <p className="text-[12px] text-[var(--text-dim)]">The track keeps its name, details, and history. Earlier versions stay in the list.</p>
              </>
            )}
            {error && (
              <p role="alert" className="text-[13px] text-[var(--danger)]">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
