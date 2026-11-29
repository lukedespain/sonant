'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import TagPicker from '@/components/TagPicker';
import { postJson, putToSignedUrl } from '@/lib/upload-client';
import { MAX_AUDIO_BYTES, MAX_AUDIO_LABEL } from '@/lib/audio-upload';
import { GENRE_OPTIONS, MOOD_OPTIONS } from '@/lib/sound';
import { btn, fieldLabel, inputClass, textareaClass } from '@/components/ui';
import { IconUpload } from '@/components/shell/icons';

type Tags = { genres: string[]; moods: string[] };

/** Add a finished track to My music, without sending it anywhere yet. */
export default function UploadTrackButton({
  className,
  label = 'Upload a track',
  writtenTo,
}: {
  className?: string;
  label?: string;
  /** Opened from a brief: the track is for that brief. */
  writtenTo?: { id: string; title: string };
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<Tags>({ genres: [], moods: [] });
  const [vocals, setVocals] = useState<'Instrumental' | 'Vocals'>('Instrumental');
  const [notes, setNotes] = useState('');
  const [briefLink, setBriefLink] = useState('');
  const [scout, setScout] = useState(false);
  const [stemsUrl, setStemsUrl] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  function reset() {
    setFile(null);
    setTitle('');
    setTags({ genres: [], moods: [] });
    setVocals('Instrumental');
    setNotes('');
    setBriefLink('');
    setScout(false);
    setStemsUrl('');
    setProgress(null);
    setError(null);
  }

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.(mp3|wav)$/i.test(f.name)) return setError('Tracks need to be MP3 or WAV.');
    if (f.size > MAX_AUDIO_BYTES) return setError(`That file is over ${MAX_AUDIO_LABEL}. Bounce a smaller one.`);
    setError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.(mp3|wav)$/i, ''));
  }

  async function save() {
    if (!file || !title.trim()) return;
    setError(null);
    setProgress(0);
    try {
      const ticket = await postJson<{ trackId: string; storagePath: string; signedUrl: string; contentType: string }>(
        '/api/tracks/upload-url',
        { fileName: file.name, fileSize: file.size, contentType: file.type, title },
      );
      await putToSignedUrl(ticket.signedUrl, file, ticket.contentType, setProgress);
      await postJson('/api/tracks', {
        trackId: ticket.trackId,
        storagePath: ticket.storagePath,
        title,
        ...tags,
        vocals,
        notes,
        writtenTo: writtenTo?.id ?? briefLink,
        scout,
        stemsUrl,
      });
      setOpen(false);
      reset();
      router.push(`/tracks/${ticket.trackId}`);
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : 'The upload did not finish. Try again.');
    }
  }

  const canSave = !!file && title.trim().length > 0 && tags.genres.length + tags.moods.length > 0 && !busy;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? btn('primary', 'md')}>
        <IconUpload size={14} /> {label}
      </button>
      {open && (
        <Modal
          title="Upload a track"
          subtitle={writtenTo ? `Written to ${writtenTo.title}. It stays private until you send it.` : 'It stays private in My music until you send it to a request.'}
          locked={busy}
          wide
          onClose={() => {
            setOpen(false);
            reset();
          }}
          footer={
            <div className="flex items-center justify-between gap-3 w-full pt-4 border-t border-[var(--border-base)]">
              <span className="text-[12px] text-[var(--text-dim)]">
                {busy ? `Uploading ${progress}%` : 'Tags decide which requests it fits.'}
              </span>
              <button type="button" onClick={save} disabled={!canSave} className={btn('primary', 'md')}>
                {busy ? 'Uploading…' : 'Save track'}
              </button>
            </div>
          }
        >
          <div className="px-6 py-5 grid gap-6">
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
                className="w-full rounded-2xl border border-dashed border-[var(--border-hover)] bg-[var(--bg-card)] px-5 py-7 text-center hover:border-[var(--text-muted)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                {file ? (
                  <>
                    <span className="block text-[14px] font-medium truncate">{file.name}</span>
                    <span className="block mt-1 text-[12px] text-[var(--text-dim)]">
                      {(file.size / 1024 / 1024).toFixed(1)} MB · click to change
                    </span>
                  </>
                ) : (
                  <>
                    <span className="block text-[14px] font-medium">Drop an MP3 or WAV here</span>
                    <span className="block mt-1 text-[12px] text-[var(--text-dim)]">or click to choose a file · up to {MAX_AUDIO_LABEL}</span>
                  </>
                )}
              </button>
              {busy && (
                <div className="mt-3 h-1 rounded-full bg-[var(--border-card)] overflow-hidden">
                  <div className="h-full bg-[var(--signal)] transition-[width]" style={{ width: `${progress}%` }} />
                </div>
              )}
            </div>

            <label>
              <span className={fieldLabel}>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} className={inputClass} />
            </label>

            <div>
              <span className={fieldLabel}>What is it? Pick a few genres and moods.</span>
              <TagPicker genreOptions={GENRE_OPTIONS} moodOptions={MOOD_OPTIONS} value={tags} onChange={setTags} strike={false} />
            </div>

            <div>
              <span className={fieldLabel}>Track</span>
              <div className="flex gap-2">
                {(['Instrumental', 'Vocals'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVocals(v)}
                    aria-pressed={vocals === v}
                    className={`h-9 px-3.5 rounded-full text-[13px] border transition-colors ${
                      vocals === v
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[#0A0A0A] font-medium'
                        : 'border-[var(--border-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {v === 'Vocals' ? 'With vocals' : v}
                  </button>
                ))}
              </div>
            </div>

            <label>
              <span className={fieldLabel}>Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, 600))}
                rows={3}
                placeholder="Tempo, key, what it would suit, anything a house should know."
                className={textareaClass}
              />
            </label>

            <label>
              <span className={fieldLabel}>Stems link (optional)</span>
              <input
                value={stemsUrl}
                onChange={(e) => setStemsUrl(e.target.value.slice(0, 500))}
                placeholder="Dropbox, Google Drive, or WeTransfer folder of WAV stems"
                className={inputClass}
              />
              <span className="block mt-1.5 text-[12px] text-[var(--text-dim)]">Saves a step later. If a house accepts the track, this link is filled in for you.</span>
            </label>

            {!writtenTo && (
              <label>
                <span className={fieldLabel}>Written to a Sonant brief? (optional)</span>
                <input
                  value={briefLink}
                  onChange={(e) => setBriefLink(e.target.value.slice(0, 300))}
                  placeholder="Paste the brief link, like a practice brief you wrote it for"
                  className={inputClass}
                />
              </label>
            )}

            <label className="flex items-start gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3.5 cursor-pointer">
              <input type="checkbox" checked={scout} onChange={(e) => setScout(e.target.checked)} className="mt-1 accent-[var(--signal)]" />
              <span>
                <span className="block text-[14px] font-medium">Let the Sonant team pitch this track</span>
                <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] leading-snug">
                  If we hear a house that wants it, we send it for you and email you. You still see and confirm the terms before anything is signed.
                </span>
              </span>
            </label>

            {error && <p className="text-[13px] text-[var(--signal)]">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
