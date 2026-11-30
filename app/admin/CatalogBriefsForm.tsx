'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import HousePicker from '@/components/HousePicker';
import { DEFAULT_CATALOG_PARTNER_ID } from '@/lib/partners';
import { btn, fieldLabel, inputClass, textareaClass } from '@/components/ui';
import { IconClose, IconPlus } from '@/components/shell/icons';
import { postJson, putToSignedUrl } from '@/lib/upload-client';
import {
  MAX_REFERENCES,
  VOCAL_OPTIONS,
  emptyReference,
  emptyRequestForm,
  youtubeIdFrom,
  type FormReference,
  type RequestForm,
} from '@/lib/request-form';

const hint = 'mt-1.5 text-[12px] text-[var(--text-dim)] leading-relaxed';

function Part({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 pt-8 first:pt-0">
      <div>
        <h3 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h3>
        {help && <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">{help}</p>}
      </div>
      {children}
    </section>
  );
}

/** One reference: a name, and a YouTube link or an uploaded file to play it from. */
function ReferenceRow({
  index,
  value,
  onChange,
  onRemove,
}: {
  index: number;
  value: FormReference;
  onChange: (next: FormReference) => void;
  onRemove: (() => void) | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const linkBad = !!value.link.trim() && !youtubeIdFrom(value.link);

  async function upload(file: File) {
    setError(null);
    setProgress(0);
    try {
      const ticket = await postJson<{ storagePath: string; signedUrl: string; contentType: string }>('/api/admin/reference-upload-url', {
        fileName: file.name,
        fileSize: file.size,
        contentType: file.type,
      });
      await putToSignedUrl(ticket.signedUrl, file, ticket.contentType, setProgress);
      onChange({ ...value, audioPath: ticket.storagePath, audioName: file.name, track: value.track || file.name.replace(/\.(mp3|wav)$/i, '') });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The upload failed.');
    } finally {
      setProgress(null);
    }
  }

  // Pasting a YouTube link into the name box moves it to the link box.
  function setTrack(text: string) {
    if (youtubeIdFrom(text) && !value.link) onChange({ ...value, track: '', link: text.trim() });
    else onChange({ ...value, track: text });
  }

  return (
    <li className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="w-6 h-6 shrink-0 rounded-full bg-[var(--bg-elevated)] text-[12px] font-medium text-[var(--text-muted)] flex items-center justify-center tabular-nums">
          {index + 1}
        </span>
        <input
          aria-label={`Reference ${index + 1}, artist and song`}
          value={value.track}
          onChange={(e) => setTrack(e.target.value)}
          placeholder="Artist - Song"
          className={inputClass}
        />
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove reference ${index + 1}`}
            className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
          >
            <IconClose size={13} />
          </button>
        )}
      </div>

      <div className="grid sm:grid-cols-[minmax(0,1fr)_auto] gap-3 sm:pl-9">
        <div>
          <input
            aria-label={`Reference ${index + 1}, YouTube link`}
            value={value.link}
            onChange={(e) => onChange({ ...value, link: e.target.value })}
            placeholder="YouTube link (optional)"
            inputMode="url"
            className={inputClass}
          />
          {linkBad && <p className="mt-1 text-[12px] text-[var(--danger)]">That does not look like a YouTube video link.</p>}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = '';
          }}
        />
        {value.audioPath ? (
          <span className="inline-flex items-center gap-2 h-10 pl-3.5 pr-1.5 rounded-xl border border-[var(--border-card)] text-[13px] min-w-0">
            <span className="truncate max-w-[180px]">{value.audioName}</span>
            <button
              type="button"
              onClick={() => onChange({ ...value, audioPath: null, audioName: null })}
              aria-label="Remove the file"
              className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
            >
              <IconClose size={12} />
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} disabled={progress !== null} className={btn('secondary', 'md', 'h-10')}>
            {progress !== null ? `Uploading ${progress}%` : 'Upload MP3 or WAV'}
          </button>
        )}
      </div>
      {error && <p className="sm:pl-9 text-[12px] text-[var(--danger)]">{error}</p>}

      <div className="sm:pl-9">
        <input
          aria-label={`Reference ${index + 1}, what to take from it`}
          value={value.note}
          onChange={(e) => onChange({ ...value, note: e.target.value })}
          placeholder="What to take from it (optional): the drums, the vocal, the energy"
          className={inputClass}
        />
      </div>
    </li>
  );
}

export default function CatalogBriefsForm({
  lockedHouse = null,
  initial,
  editId,
}: {
  lockedHouse?: string | null;
  /** Editing: the answers the request was written from. */
  initial?: RequestForm;
  editId?: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<RequestForm>(initial ?? emptyRequestForm());
  const [catalogId, setCatalogId] = useState(lockedHouse ?? DEFAULT_CATALOG_PARTNER_ID);
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof RequestForm>(k: K, v: RequestForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setRef = (i: number, next: FormReference) => set('references', form.references.map((r, j) => (j === i ? next : r)));
  const filled = form.references.filter((r) => r.track.trim() || r.audioPath).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) return setError('Give the request a name.');
    if (!form.sound.trim() && !form.notes.trim() && files.length === 0) return setError('Describe the sound you want.');
    const nameless = form.references.findIndex((r) => !r.track.trim() && !r.audioPath && r.link.trim());
    if (nameless >= 0) return setError(`Add the artist and song for reference ${nameless + 1}.`);
    if (form.references.some((r) => r.link.trim() && !youtubeIdFrom(r.link))) return setError('Fix the YouTube link that does not look right.');

    setSubmitting(true);
    const body = new FormData();
    body.set('form', JSON.stringify(form));
    body.set('catalogId', catalogId);
    if (editId) body.set('editId', editId);
    files.forEach((file) => body.append('files', file));

    const res = await fetch('/api/admin/catalog-briefs', { method: 'POST', body });
    setSubmitting(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error ?? 'Could not save the request.');
      return;
    }
    const json = await res.json();
    router.push(`/briefs/${json.briefId}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl flex flex-col divide-y divide-[var(--border-base)] [&>section]:pb-8">
      <Part title="The request" help="Composers see the name first, then where the music is going.">
        {!lockedHouse && !editId && (
          <div>
            <span className={fieldLabel}>House</span>
            <HousePicker value={catalogId} onChange={setCatalogId} kind="catalog" className={inputClass} />
          </div>
        )}
        <div>
          <label htmlFor="req-title" className={fieldLabel}>
            Name
          </label>
          <input id="req-title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Tribe Type Beat" className={inputClass} />
          <p className={hint}>What you would call this track in your catalog.</p>
        </div>
        <div>
          <label htmlFor="req-use" className={fieldLabel}>
            Where it is going
          </label>
          <textarea
            id="req-use"
            value={form.useFor}
            onChange={(e) => set('useFor', e.target.value)}
            rows={2}
            placeholder="Sport and lifestyle ads, mostly US brands. Some trailer cuts."
            className={textareaClass}
          />
        </div>
      </Part>

      <Part title="The sound" help="Write it the way you would explain it to a composer on the phone.">
        <div>
          <label htmlFor="req-sound" className={fieldLabel}>
            What you want more of
          </label>
          <textarea
            id="req-sound"
            value={form.sound}
            onChange={(e) => set('sound', e.target.value)}
            rows={5}
            placeholder="Genre, mood, instruments, energy. Hard-hitting drums, chanted vocals, builds to a big drop by the first minute."
            className={textareaClass}
          />
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="req-vocals" className={fieldLabel}>
              Vocals
            </label>
            <select id="req-vocals" value={form.vocals} onChange={(e) => set('vocals', e.target.value as RequestForm['vocals'])} className={inputClass}>
              {VOCAL_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="req-tempo" className={fieldLabel}>
              Tempo
            </label>
            <input id="req-tempo" value={form.tempo} onChange={(e) => set('tempo', e.target.value)} placeholder="90-100 BPM" className={inputClass} />
          </div>
          <div>
            <label htmlFor="req-length" className={fieldLabel}>
              Length
            </label>
            <input id="req-length" value={form.length} onChange={(e) => set('length', e.target.value)} placeholder="2:30, plus a 30s cut" className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="req-avoid" className={fieldLabel}>
            What to avoid
          </label>
          <textarea
            id="req-avoid"
            value={form.avoid}
            onChange={(e) => set('avoid', e.target.value)}
            rows={2}
            placeholder="Anything that gets a track passed on. Lo-fi mixes, long intros, sound-alikes."
            className={textareaClass}
          />
        </div>
      </Part>

      <Part
        title="References"
        help="Three to five tracks that sound like what you want. Type the artist and song, and add a YouTube link or upload the file so composers can play it right on the page."
      >
        <ol className="flex flex-col gap-3">
          {form.references.map((r, i) => (
            <ReferenceRow
              key={i}
              index={i}
              value={r}
              onChange={(next) => setRef(i, next)}
              onRemove={form.references.length > 1 ? () => set('references', form.references.filter((_, j) => j !== i)) : null}
            />
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-3">
          {form.references.length < MAX_REFERENCES && (
            <button type="button" onClick={() => set('references', [...form.references, emptyReference()])} className={btn('ghost', 'sm')}>
              <IconPlus size={13} /> Add a reference
            </button>
          )}
          <span className="text-[12px] text-[var(--text-dim)] tabular-nums">
            {filled} of {MAX_REFERENCES}
            {filled > 0 && filled < 3 ? '. Three or more works best.' : ''}
          </span>
        </div>
      </Part>

      <Part title="Anything else" help="Optional. Client notes, a playlist screenshot, or a PDF. We read it when we write the request.">
        <textarea
          aria-label="More notes"
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
          rows={4}
          placeholder="Paste anything else here."
          className={textareaClass}
        />
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => {
            const next = Array.from(e.target.files ?? []);
            setFiles((prev) => [...prev, ...next]);
            if (fileInputRef.current) fileInputRef.current.value = '';
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => fileInputRef.current?.click()} className={btn('secondary', 'sm')}>
            <IconPlus size={13} /> Attach a file
          </button>
          <span className="text-[12px] text-[var(--text-dim)]">Photo, PDF, or Word. Up to 15 MB.</span>
        </div>
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 text-[13px] text-[var(--text-muted)]">
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                  className="text-[12px] text-[var(--text-dim)] hover:text-[var(--danger)]"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {editId && <p className={hint}>Files you attached before were already read into the request. Attach new ones only if something changed.</p>}
      </Part>

      <section className="pt-8 flex flex-col gap-3">
        {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={submitting} className={btn('primary', 'lg')}>
            {submitting ? 'Writing the request…' : editId ? 'Save changes' : 'Post request'}
          </button>
          <span className="text-[12px] text-[var(--text-dim)]">
            {submitting ? 'This takes about half a minute.' : 'We turn your answers into the request page composers see.'}
          </span>
        </div>
      </section>
    </form>
  );
}
