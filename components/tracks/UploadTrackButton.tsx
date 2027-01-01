'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Modal from '@/components/Modal';
import TagPicker from '@/components/TagPicker';
import { postJson, putToSignedUrl } from '@/lib/upload-client';
import { MAX_AUDIO_BYTES, MAX_AUDIO_LABEL } from '@/lib/audio-upload';
import { GENRE_OPTIONS, MOOD_OPTIONS } from '@/lib/sound';
import { temporaryLinkProblem } from '@/lib/files-link';
import { btn, fieldLabel, inputClass, textareaClass } from '@/components/ui';
import { IconCheck, IconClose, IconEye, IconSearch, IconUpload } from '@/components/shell/icons';
import type { BriefOption } from '@/app/api/briefs/options/route';
import type { TrackRights } from '@/lib/tracks';

type Tags = { genres: string[]; moods: string[] };
export type UploadTarget = Pick<BriefOption, 'id' | 'title' | 'kind' | 'house' | 'terms' | 'exclusive'>;

const STEPS = ['Track', 'Sound', 'Stems', 'Rights'] as const;
const BRIEF_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const NO_RIGHTS: TrackRights = { original: false, humanMade: false, cleared: false, oneStop: false, notExclusive: false };

const RIGHTS: { id: keyof TrackRights; label: string; hint: string; required: 'always' | 'exclusive' | 'never' }[] = [
  { id: 'original', label: 'Original', hint: 'Written from scratch. Not a cover or a remix of someone else.', required: 'always' },
  { id: 'humanMade', label: 'Human-made', hint: 'No AI-generated music, stems, or vocals.', required: 'always' },
  { id: 'cleared', label: 'Cleared', hint: 'No uncleared samples or loops.', required: 'always' },
  { id: 'oneStop', label: 'One-stop', hint: 'You control the master and the publishing, so one call clears it.', required: 'never' },
  { id: 'notExclusive', label: 'Not signed elsewhere', hint: 'It is not exclusive to another catalog or library.', required: 'exclusive' },
];

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`h-9 px-3.5 rounded-full text-[13px] border transition-colors ${
        on ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium' : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
      }`}
    >
      {children}
    </button>
  );
}

function targetLabel(b: UploadTarget) {
  return b.kind === 'catalog' ? `${b.house} · Library brief` : 'Practice brief';
}

/** Pick the brief a track was written for: search by name or paste its link. */
function BriefSearch({
  options,
  value,
  onChange,
  locked = false,
}: {
  options: BriefOption[];
  value: UploadTarget | null;
  onChange: (b: UploadTarget | null) => void;
  locked?: boolean;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const pasted = q.match(BRIEF_ID)?.[0]?.toLowerCase();
  const results = useMemo(() => {
    if (pasted) return options.filter((o) => o.id === pasted);
    const t = q.trim().toLowerCase();
    const list = t ? options.filter((o) => `${o.title} ${o.house}`.toLowerCase().includes(t)) : options;
    return list.slice(0, 8);
  }, [q, pasted, options]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
        <span className="min-w-0">
          <span className="block text-[14px] font-medium truncate">{value.title}</span>
          <span className="block text-[12px] text-[var(--text-dim)]">{targetLabel(value)}</span>
        </span>
        {!locked && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Remove brief"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-soft)]"
          >
            <IconClose size={14} />
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)] pointer-events-none">
        <IconSearch size={14} />
      </span>
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value.slice(0, 300));
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search briefs by name, or paste a brief link"
        className={`${inputClass} pl-9`}
      />
      {open && (
        <ul className="mt-1.5 w-full max-h-56 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1">
          {results.length === 0 ? (
            <li className="px-3.5 py-2.5 text-[13px] text-[var(--text-dim)]">
              {pasted ? 'That link is not a brief you can upload to.' : options.length ? 'No brief matches that.' : 'Loading briefs…'}
            </li>
          ) : (
            results.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(o);
                    setQ('');
                    setOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[var(--accent-soft)]"
                >
                  <span className="block text-[14px] truncate">{o.title}</span>
                  <span className="block text-[12px] text-[var(--text-dim)]">{targetLabel(o)}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * Add a track to My music in four short steps, and send it on when it was
 * written for a library brief. Opened from My music, a practice brief, or a
 * library brief (which fills in the brief).
 */
export default function UploadTrackButton({
  className,
  label = 'Upload a track',
  writtenTo,
}: {
  className?: string;
  label?: string;
  /** Opened from a brief: it is filled in and cannot be changed. */
  writtenTo?: UploadTarget;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [options, setOptions] = useState<{ briefs: BriefOption[]; tracks: { id: string; title: string }[]; profileReady: boolean } | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState<UploadTarget | null>(writtenTo ?? null);
  const [send, setSend] = useState(true);
  const [tags, setTags] = useState<Tags>({ genres: [], moods: [] });
  const [vocals, setVocals] = useState<'Instrumental' | 'Vocals'>('Instrumental');
  const [notes, setNotes] = useState('');
  const [bpm, setBpm] = useState('');
  const [musicKey, setMusicKey] = useState('');
  const [stemsUrl, setStemsUrl] = useState('');
  const [rights, setRights] = useState<TrackRights>(NO_RIGHTS);
  const [scout, setScout] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    if (!open || options) return;
    fetch('/api/briefs/options')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {});
  }, [open, options]);

  const sending = !!brief && brief.kind === 'catalog' && send;
  const duplicate = options?.tracks.find((t) => t.title.trim().toLowerCase() === title.trim().toLowerCase());
  const stemsLinkProblem = temporaryLinkProblem(stemsUrl);
  const stemsOk = !stemsUrl.trim() || (/^https?:\/\/\S+$/.test(stemsUrl.trim()) && !stemsLinkProblem);
  const isNeeded = (r: (typeof RIGHTS)[number]) => r.required === 'always' || (r.required === 'exclusive' && sending && !!brief?.exclusive);
  const rightsOk = RIGHTS.every((r) => rights[r.id] || !isNeeded(r));
  const profileBlocked = sending && !!options && !options.profileReady;
  const canNext = [!!file && title.trim().length > 0 && !duplicate, tags.genres.length + tags.moods.length > 0, stemsOk, rightsOk && !profileBlocked][step];

  function close() {
    if (busy) return;
    setOpen(false);
    setStep(0);
    setFile(null);
    setTitle('');
    setBrief(writtenTo ?? null);
    setSend(true);
    setTags({ genres: [], moods: [] });
    setVocals('Instrumental');
    setNotes('');
    setBpm('');
    setMusicKey('');
    setStemsUrl('');
    setRights(NO_RIGHTS);
    setScout(false);
    setError(null);
  }

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.(mp3|wav)$/i.test(f.name)) return setError('Tracks need to be MP3 or WAV.');
    if (f.size > MAX_AUDIO_BYTES) return setError(`That file is over ${MAX_AUDIO_LABEL}. Bounce a smaller one.`);
    setError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.(mp3|wav)$/i, '').replace(/[_]+/g, ' ').trim());
  }

  async function finish() {
    if (!file) return;
    setError(null);
    setProgress(0);
    let trackId = '';
    try {
      const ticket = await postJson<{ trackId: string; storagePath: string; signedUrl: string; contentType: string }>('/api/tracks/upload-url', {
        fileName: file.name,
        fileSize: file.size,
        contentType: file.type,
        title,
      });
      trackId = ticket.trackId;
      await putToSignedUrl(ticket.signedUrl, file, ticket.contentType, setProgress);
      await postJson('/api/tracks', {
        trackId,
        storagePath: ticket.storagePath,
        title,
        ...tags,
        vocals,
        notes,
        bpm,
        key: musicKey,
        stemsUrl,
        rights,
        scout,
        writtenTo: brief?.id ?? null,
      });
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : 'The upload did not finish. Try again.');
      return;
    }

    let sendError = '';
    let submissionId = '';
    if (sending && brief) {
      try {
        submissionId = (await postJson<{ submissionId?: string }>(`/api/tracks/${trackId}/submit`, { briefId: brief.id })).submissionId ?? '';
      } catch (e) {
        // Saved, but not sent. The track page has a Send button to try again.
        sendError = e instanceof Error ? e.message : 'It did not send.';
      }
    }
    setProgress(null);
    setOpen(false);
    // Sent: land in My music with the track open. Not sent: its page, which lists the requests it fits.
    router.push(
      sendError
        ? `/tracks/${trackId}?sendError=${encodeURIComponent(sendError)}`
        : submissionId
          ? `/dashboard#submission-${submissionId}`
          : `/tracks/${trackId}`,
    );
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? btn('primary', 'md')}>
        <IconUpload size={14} /> {label}
      </button>
      {open && (
        <Modal
          title={sending ? `Send to ${brief?.house}` : 'Upload a track'}
          subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
          locked={busy}
          wide
          onClose={close}
          footer={
            <div className="flex items-center justify-between gap-3 w-full pt-4 border-t border-[var(--border-base)]">
              <div className="flex items-center gap-1.5" aria-hidden>
                {STEPS.map((s, i) => (
                  <span
                    key={s}
                    className={`h-1.5 rounded-full transition-all ${
                      i === step ? 'w-6 bg-[var(--accent)]' : i < step ? 'w-1.5 bg-[var(--text-muted)]' : 'w-1.5 bg-[var(--border-subtle)]'
                    }`}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                {step > 0 && (
                  <button type="button" disabled={busy} onClick={() => setStep((s) => s - 1)} className={btn('ghost', 'md')}>
                    Back
                  </button>
                )}
                {step < STEPS.length - 1 ? (
                  <button type="button" disabled={!canNext} onClick={() => setStep((s) => s + 1)} className={btn('primary', 'md')}>
                    {step === 2 && !stemsUrl.trim() ? 'Skip for now' : 'Next'}
                  </button>
                ) : (
                  <button type="button" disabled={!canNext || busy} onClick={finish} className={btn(sending ? 'accent' : 'primary', 'md')}>
                    {busy ? `Uploading ${progress}%` : sending ? `Send to ${brief?.house}` : 'Save to My music'}
                  </button>
                )}
              </div>
            </div>
          }
        >
          <div className="px-6 py-5 grid gap-6">
            {step === 0 && (
              <>
                <div>
                  <input ref={input} type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
                  <button
                    type="button"
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      pick(e.dataTransfer.files?.[0]);
                    }}
                    className="w-full rounded-2xl border border-dashed border-[var(--border-hover)] bg-[var(--bg-card)] px-5 py-7 text-center hover:border-[var(--text-muted)] hover:bg-[var(--bg-elevated)] transition-colors"
                  >
                    {file ? (
                      <>
                        <span className="block text-[14px] font-medium truncate">{file.name}</span>
                        <span className="block mt-1 text-[12px] text-[var(--text-dim)]">{(file.size / 1024 / 1024).toFixed(1)} MB · click to change</span>
                      </>
                    ) : (
                      <>
                        <span className="block text-[14px] font-medium">Drop an MP3 or WAV here</span>
                        <span className="block mt-1 text-[12px] text-[var(--text-dim)]">or click to choose a file · up to {MAX_AUDIO_LABEL}</span>
                      </>
                    )}
                  </button>
                </div>
                <label>
                  <span className={fieldLabel}>Track title</span>
                  <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="What the track is called" className={inputClass} />
                  {duplicate && (
                    <span className="block mt-1.5 text-[12px] text-[var(--warning)]">
                      You already have a track called this. If this is a new version of it,{' '}
                      <Link href={`/dashboard#track-${duplicate.id}`} onClick={close} className="underline underline-offset-4">
                        open the track
                      </Link>{' '}
                      and upload it there. If it is a different track, give it its own name.
                    </span>
                  )}
                </label>
                <div>
                  <span className={fieldLabel}>Written for a brief? (optional)</span>
                  <BriefSearch options={options?.briefs ?? []} value={brief} onChange={setBrief} locked={!!writtenTo} />
                  {brief?.kind === 'catalog' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Choice on={send} onClick={() => setSend(true)}>
                        Send it to {brief.house}
                      </Choice>
                      <Choice on={!send} onClick={() => setSend(false)}>
                        Just save to My music
                      </Choice>
                    </div>
                  )}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div>
                  <span className={fieldLabel}>Genres and moods. These decide which briefs it fits.</span>
                  <TagPicker genreOptions={GENRE_OPTIONS} moodOptions={MOOD_OPTIONS} value={tags} onChange={setTags} strike={false} />
                </div>
                <div>
                  <span className={fieldLabel}>Track</span>
                  <div className="flex gap-2">
                    <Choice on={vocals === 'Instrumental'} onClick={() => setVocals('Instrumental')}>
                      Instrumental
                    </Choice>
                    <Choice on={vocals === 'Vocals'} onClick={() => setVocals('Vocals')}>
                      With vocals
                    </Choice>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    <span className={fieldLabel}>BPM (optional)</span>
                    <input value={bpm} onChange={(e) => setBpm(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} inputMode="decimal" placeholder="92" className={inputClass} />
                  </label>
                  <label>
                    <span className={fieldLabel}>Key (optional)</span>
                    <input value={musicKey} onChange={(e) => setMusicKey(e.target.value.slice(0, 24))} placeholder="A minor" className={inputClass} />
                  </label>
                </div>
                <label>
                  <span className={fieldLabel}>Notes (optional)</span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value.slice(0, 600))}
                    rows={3}
                    placeholder="What it would suit, anything a house should know."
                    className={textareaClass}
                  />
                </label>
              </>
            )}

            {step === 2 && (
              <label>
                <span className={fieldLabel}>Stems link (optional)</span>
                <input
                  value={stemsUrl}
                  onChange={(e) => setStemsUrl(e.target.value.slice(0, 500))}
                  placeholder="https:// DISCO, Google Drive, or Dropbox link to the stems"
                  className={inputClass}
                />
                <span className="block mt-2 text-[13px] text-[var(--text-muted)] leading-relaxed">
                  Make sure anyone with the link can open it. Houses ask for stems when they accept a track, and this fills that in for you. You can also add it later on the track page.
                </span>
                {!stemsOk && (
                  <span role="alert" className="block mt-1.5 text-[12px] text-[var(--signal)]">{stemsLinkProblem ?? 'Paste a full link, starting with https://'}</span>
                )}
              </label>
            )}

            {step === 3 && (
              <>
                <div className="grid gap-2.5">
                  {RIGHTS.map((r) => (
                    <label key={r.id} className="flex items-start gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rights[r.id]}
                        onChange={(e) => setRights((x) => ({ ...x, [r.id]: e.target.checked }))}
                        className="mt-1 accent-[var(--signal)]"
                      />
                      <span>
                        <span className="block text-[14px] font-medium">
                          {r.label} {!isNeeded(r) && <span className="text-[var(--text-dim)] font-normal">· optional</span>}
                        </span>
                        <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] leading-snug">{r.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>

                {sending && brief && brief.terms.length > 0 && (
                  <div>
                    <p className="text-[13px] text-[var(--text-muted)] mb-2">If {brief.house} accepts it</p>
                    <ul className="grid gap-1 text-[14px] text-[var(--text-secondary)] leading-relaxed list-disc pl-5">
                      {brief.terms.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!sending && (
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={scout} onChange={(e) => setScout(e.target.checked)} className="mt-1 accent-[var(--signal)]" />
                    <span>
                      <span className="flex items-center gap-1.5 text-[14px] font-medium">
                        <IconEye size={14} /> Let Sonant scout this track
                      </span>
                      <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] leading-snug">
                        Sonant listens to every scouted track. If a house wants it, we send it there for you and email you. You confirm the terms before anything is signed.
                      </span>
                    </span>
                  </label>
                )}

                {profileBlocked && (
                  <p className="text-[13px] text-[var(--signal)]">
                    Finish your profile first, with your PRO and IPI, so an accepted track can be registered.{' '}
                    <Link href="/dashboard?tab=profile#rights" className="underline underline-offset-4">
                      Go to Profile
                    </Link>
                  </p>
                )}
                {busy && (
                  <div className="h-1 rounded-full bg-[var(--border-card)] overflow-hidden">
                    <div className="h-full bg-[var(--signal)] transition-[width]" style={{ width: `${progress}%` }} />
                  </div>
                )}
                {!busy && rightsOk && !profileBlocked && (
                  <p className="text-[12px] text-[var(--text-dim)] flex items-center gap-1.5">
                    <IconCheck size={12} />
                    {sending ? `It goes privately to ${brief?.house}, and it lands in My music too.` : 'It stays private in My music until you send it.'}
                  </p>
                )}
              </>
            )}

            {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
