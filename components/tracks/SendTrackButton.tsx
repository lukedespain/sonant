'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { postJson } from '@/lib/upload-client';
import { btn } from '@/components/ui';

export const AGREEMENTS = [
  { id: 'original', label: 'Original music, start to finish. Not a cover.' },
  { id: 'human', label: 'Human-made. No AI-generated music, stems, or vocals.' },
];

/** Send a track from My music to one library brief. */
export default function SendTrackButton({
  trackId,
  trackTitle,
  briefId,
  briefTitle,
  houseName,
  terms,
  profileReady,
  label = 'Send',
}: {
  trackId: string;
  trackTitle: string;
  briefId: string;
  briefTitle: string;
  houseName: string;
  terms: string[];
  profileReady: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agreements = [...AGREEMENTS, { id: 'private', label: `It goes privately to ${houseName}. You will hear back if it is picked.` }];
  const confirmed = agreements.every((a) => checks[a.id]);

  async function send() {
    setSending(true);
    setError(null);
    try {
      await postJson(`/api/tracks/${trackId}/submit`, { briefId });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It did not send. Try again.');
    } finally {
      setSending(false);
    }
  }

  if (!profileReady) {
    return (
      <Link href="/dashboard?tab=profile#rights" className={btn('secondary', 'sm')}>
        Finish profile to send
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn('primary', 'sm')}>
        {label}
      </button>
      {open && (
        <Modal
          title={`Send to ${houseName}`}
          subtitle={`${trackTitle} for ${briefTitle}`}
          locked={sending}
          onClose={() => setOpen(false)}
          footer={
            <div className="flex justify-end w-full pt-4 border-t border-[var(--border-base)]">
              <button type="button" onClick={send} disabled={!confirmed || sending} className={btn('primary', 'md')}>
                {sending ? 'Sending…' : 'Send track'}
              </button>
            </div>
          }
        >
          <div className="px-6 py-5 grid gap-5">
            {terms.length > 0 && (
              <div>
                <p className="text-[13px] text-[var(--text-muted)] mb-2">If {houseName} accepts it</p>
                <ul className="grid gap-1.5 text-[14px] text-[var(--text-secondary)] leading-relaxed list-disc pl-5">
                  {terms.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid gap-2.5">
              {agreements.map((a) => (
                <label key={a.id} className="flex items-start gap-3 text-[14px] leading-snug cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!checks[a.id]}
                    onChange={(e) => setChecks((c) => ({ ...c, [a.id]: e.target.checked }))}
                    className="mt-0.5 accent-[var(--signal)]"
                  />
                  {a.label}
                </label>
              ))}
            </div>
            {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
