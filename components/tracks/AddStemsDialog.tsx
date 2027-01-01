'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { btn, inputClass } from '@/components/ui';
import { temporaryLinkProblem } from '@/lib/files-link';

const LINK = /^https?:\/\/\S+$/;

/** Add a stems link to a track in My music, or say it has none. */
export default function AddStemsDialog({
  endpoint,
  trackTitle,
  initialUrl = '',
  onClose,
}: {
  /** Where to save: a track in My music, or a track sent straight to a request. */
  endpoint: string;
  trackTitle: string;
  initialUrl?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [none, setNone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linkProblem = temporaryLinkProblem(url);
  const ok = none || (LINK.test(url.trim()) && !linkProblem);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(none ? { noStems: true } : { stemsUrl: url.trim(), noStems: false }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save that.');
      router.refresh();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
      setBusy(false);
    }
  }

  return (
    <Modal
      title={initialUrl ? 'Change stems' : 'Add stems'}
      subtitle={trackTitle}
      onClose={onClose}
      locked={busy}
      footer={
        <>
          <button type="button" onClick={() => void save()} disabled={!ok || busy} className={btn('primary', 'md')}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className={btn('ghost', 'md')}>
            Cancel
          </button>
        </>
      }
    >
      <div className="px-6 py-5 space-y-4">
        <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
          Houses ask for stems when they accept a track. Add them now and signing on takes one click.
        </p>
        {!none && (
          <label className="block">
            <span className="block text-[13px] text-[var(--text-dim)] mb-1.5">Link to the stems</span>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value.slice(0, 500))}
              placeholder="https:// DISCO, Google Drive, or Dropbox"
              autoFocus
              className={`${inputClass} w-full`}
            />
            {linkProblem && <span role="alert" className="block mt-1.5 text-[12px] text-[var(--signal)]">{linkProblem}</span>}
            <span className="block mt-1.5 text-[12px] text-[var(--text-dim)]">Make sure anyone with the link can open it.</span>
          </label>
        )}
        <label className="flex items-start gap-3 cursor-pointer text-[14px]">
          <input type="checkbox" checked={none} onChange={(e) => setNone(e.target.checked)} className="mt-1 accent-[var(--signal)]" />
          <span>This track has no stems, like a solo piano piece. The full mix is all there is.</span>
        </label>
        {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
      </div>
    </Modal>
  );
}
