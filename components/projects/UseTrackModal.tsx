'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { postJson, putToSignedUrl } from '@/lib/upload-client';
import { btn, fieldLabel, inputClass } from '@/components/ui';
import { IconUpload } from '@/components/shell/icons';

export type ProjectSourceTrack = { id: string; title: string; tags: string[]; signedTo: string | null };

/**
 * Use a track from My music as a version on a client project: pick it, upload
 * the cut (or send it as it is), and add a link to it laid back to picture.
 */
export default function UseTrackModal({
  projectId,
  projectName,
  tracks,
  className,
  label = 'Use a track from My music',
}: {
  projectId: string;
  projectName: string;
  tracks: ProjectSourceTrack[];
  className?: string;
  label?: ReactNode;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ProjectSourceTrack | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [layback, setLayback] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;
  const linkOk = !layback.trim() || /^https?:\/\/\S+$/.test(layback.trim());

  function close() {
    if (busy) return;
    setOpen(false);
    setPicked(null);
    setFile(null);
    setLayback('');
    setError(null);
  }

  async function add() {
    if (!picked) return;
    setError(null);
    setProgress(0);
    try {
      let cut: { submissionId: string; storagePath: string } | undefined;
      if (file) {
        const ticket = await postJson<{ submissionId: string; storagePath: string; signedUrl: string; contentType: string }>(
          '/api/submissions/upload-url',
          { briefId: projectId, fileName: file.name, fileSize: file.size, contentType: file.type, trackName: file.name.replace(/\.[^/.]+$/, '') },
        );
        await putToSignedUrl(ticket.signedUrl, file, ticket.contentType, setProgress);
        cut = { submissionId: ticket.submissionId, storagePath: ticket.storagePath };
      }
      await postJson(`/api/projects/${projectId}/versions`, { trackId: picked.id, laybackUrl: layback.trim(), ...cut });
      setProgress(null);
      close();
      router.refresh();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : 'It did not upload. Try again.');
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? btn('secondary', 'md')}>
        {label}
      </button>
      {open && (
        <Modal
          title={picked ? picked.title : 'Pick a track'}
          subtitle={picked ? `A version for ${projectName}` : `From My music, for ${projectName}`}
          locked={busy}
          onClose={close}
          footer={
            picked ? (
              <div className="flex justify-between gap-2 w-full pt-4 border-t border-[var(--border-base)]">
                <button type="button" disabled={busy} onClick={() => setPicked(null)} className={btn('ghost', 'md')}>
                  Back
                </button>
                <button type="button" onClick={() => void add()} disabled={busy || !linkOk} className={btn('primary', 'md')}>
                  {busy ? (file ? `Uploading ${Math.round(progress ?? 0)}%` : 'Adding…') : 'Add version'}
                </button>
              </div>
            ) : undefined
          }
        >
          {picked ? (
            <div className="px-6 py-5 grid gap-5">
              <div>
                <span className={fieldLabel}>Your edit, as audio (optional)</span>
                <input
                  ref={input}
                  type="file"
                  accept=".mp3,.wav,audio/mpeg,audio/wav"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                  className="mt-1.5 w-full flex items-center gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-3.5 text-left hover:border-[var(--border-hover)] transition-colors"
                >
                  <IconUpload size={15} />
                  <span className="min-w-0">
                    <span className="block text-[14px] truncate">{file ? file.name : 'Choose an MP3 or WAV'}</span>
                    <span className="block text-[12px] text-[var(--text-dim)]">
                      {file ? 'This becomes the version the house hears.' : `Cut to picture from ${picked.title}’s stems. Leave it empty to send ${picked.title} as it is.`}
                    </span>
                  </span>
                </button>
              </div>
              <label className="grid gap-1.5">
                <span className={fieldLabel}>Link to watch it with the video (optional)</span>
                <input
                  value={layback}
                  onChange={(e) => setLayback(e.target.value.slice(0, 500))}
                  placeholder="A DISCO, Vimeo, or Frame.io link"
                  className={inputClass}
                />
                {!linkOk && <span className="text-[12px] text-[var(--signal)]">The link needs to start with https://</span>}
              </label>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                {picked.signedTo ? `The version keeps ${picked.title}’s sound, stems, and the codes and writers from ${picked.signedTo}.` : `The version keeps ${picked.title}’s sound and stems.`}
              </p>
              {error && <p className="text-[13px] text-[var(--signal)]">{error}</p>}
            </div>
          ) : tracks.length === 0 ? (
            <p className="px-6 py-8 text-[14px] text-[var(--text-muted)] leading-relaxed">
              Nothing in My music can go on this project. Tracks signed exclusively to another house stay with that house.
            </p>
          ) : (
            <ul className="py-2">
              {tracks.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setPicked(t)} className="row-hover w-full text-left px-6 py-3 flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium truncate">{t.title}</span>
                      <span className="block text-[12px] text-[var(--text-dim)] truncate">{t.tags.join(', ') || 'No tags yet'}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-[var(--text-dim)]">{t.signedTo ? `Accepted by ${t.signedTo}` : 'Not signed'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
