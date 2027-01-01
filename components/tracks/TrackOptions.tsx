'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { btn, card, inputClass } from '@/components/ui';
import { temporaryLinkProblem } from '@/lib/files-link';
import { IconEye } from '@/components/shell/icons';

async function patch(trackId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/tracks/${trackId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Could not save that.');
}

/** The brief a track was written to, and whether Sonant may pitch it. */
export default function TrackOptions({
  trackId,
  title: initialTitle,
  scout: initialScout,
  writtenTo,
  stemsUrl,
  noStems = false,
  locked,
}: {
  trackId: string;
  title: string;
  scout: boolean;
  writtenTo: { id: string; title: string } | null;
  stemsUrl: string;
  noStems?: boolean;
  locked: boolean;
}) {
  const router = useRouter();
  const [scout, setScout] = useState(initialScout);
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState('');
  const [stems, setStems] = useState(stemsUrl);
  const stemsProblem = temporaryLinkProblem(stems);
  const [editingStems, setEditingStems] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [editingTitle, setEditingTitle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(body: Record<string, unknown>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await patch(trackId, body);
      after?.();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${card} mt-8 divide-y divide-[var(--border-base)]`}>
      <div className="px-4 md:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-[var(--text-dim)]">Title</p>
          {editingTitle ? (
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} autoFocus className={`${inputClass} mt-1.5 sm:w-80`} />
          ) : (
            <p className="text-[14px] font-medium truncate">{initialTitle}</p>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          {editingTitle ? (
            <>
              <button type="button" disabled={busy || !title.trim()} onClick={() => run({ title }, () => setEditingTitle(false))} className={btn('primary', 'sm')}>
                Save
              </button>
              <button type="button" onClick={() => setEditingTitle(false)} className={btn('ghost', 'sm')}>
                Cancel
              </button>
            </>
          ) : locked ? null : (
            <button type="button" onClick={() => setEditingTitle(true)} className={btn('secondary', 'sm')}>
              Edit
            </button>
          )}
        </div>
      </div>

      <div className="px-4 md:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-dim)]">Written to</p>
          {writtenTo && !editing ? (
            <Link href={`/briefs/${writtenTo.id}`} className="text-[14px] font-medium hover:underline underline-offset-4">
              {writtenTo.title}
            </Link>
          ) : !editing ? (
            <p className="text-[14px] text-[var(--text-muted)]">No brief linked</p>
          ) : null}
          {editing && (
            <input
              value={link}
              onChange={(e) => setLink(e.target.value.slice(0, 300))}
              placeholder="Paste the brief link"
              autoFocus
              className={`${inputClass} mt-1.5 sm:w-80`}
            />
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          {editing ? (
            <>
              <button type="button" disabled={busy || !link.trim()} onClick={() => run({ writtenTo: link }, () => setEditing(false))} className={btn('primary', 'sm')}>
                Save
              </button>
              <button type="button" onClick={() => setEditing(false)} className={btn('ghost', 'sm')}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEditing(true)} className={btn('secondary', 'sm')}>
                {writtenTo ? 'Change' : 'Link a brief'}
              </button>
              {writtenTo && (
                <button type="button" disabled={busy} onClick={() => run({ writtenTo: null })} className={btn('ghost', 'sm')}>
                  Remove
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="px-4 md:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-dim)]">
            Stems{!stemsUrl && !noStems && !editingStems && <span className="ml-2 text-[var(--signal)]">Missing</span>}
          </p>
          {editingStems ? (
            <>
              <input
                value={stems}
                onChange={(e) => setStems(e.target.value.slice(0, 500))}
                placeholder="https:// DISCO, Google Drive, or Dropbox"
                aria-label="Link to the stems"
                autoFocus
                className={`${inputClass} mt-1.5 sm:w-80`}
              />
              {stemsProblem && <span role="alert" className="block mt-1.5 text-[12px] text-[var(--signal)] sm:max-w-80">{stemsProblem}</span>}
            </>
          ) : stemsUrl ? (
            <a href={stemsUrl} target="_blank" rel="noopener noreferrer" className="block text-[14px] font-medium truncate max-w-[18rem] hover:underline underline-offset-4">
              {stemsUrl.replace(/^https?:\/\//, '')}
            </a>
          ) : noStems ? (
            <p className="text-[14px] text-[var(--text-muted)]">No stems. The full mix is all there is.</p>
          ) : (
            <p className="text-[14px] text-[var(--text-muted)]">No link yet. A house asks for stems when it accepts a track.</p>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          {editingStems ? (
            <>
              <button type="button" disabled={busy || !!stemsProblem || (locked && !stems.trim())} onClick={() => run({ stemsUrl: stems }, () => setEditingStems(false))} className={btn('primary', 'sm')}>
                Save
              </button>
              <button type="button" onClick={() => setEditingStems(false)} className={btn('ghost', 'sm')}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEditingStems(true)} className={btn('secondary', 'sm')}>
                {stemsUrl ? 'Change' : 'Add a link'}
              </button>
              {!stemsUrl && !noStems && (
                <button type="button" disabled={busy} onClick={() => run({ noStems: true })} className={btn('ghost', 'sm')}>
                  No stems
                </button>
              )}
              {noStems && (
                <button type="button" disabled={busy} onClick={() => run({ noStems: false })} className={btn('ghost', 'sm')}>
                  Undo
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {!locked && (
        <label className="px-4 md:px-5 py-4 flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={scout}
            disabled={busy}
            onChange={(e) => {
              const next = e.target.checked;
              setScout(next);
              void run({ scout: next });
            }}
            className="mt-1 accent-[var(--signal)]"
          />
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
      {error && <p className="px-5 py-3 text-[13px] text-[var(--danger)]">{error}</p>}
    </div>
  );
}
