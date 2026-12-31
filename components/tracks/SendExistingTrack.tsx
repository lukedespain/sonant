'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { postJson } from '@/lib/upload-client';
import { btn } from '@/components/ui';
import { AGREEMENTS } from '@/components/tracks/SendTrackButton';

export type ExistingTrack = { id: string; title: string; tags: string[]; fit: string[]; scout?: boolean; /** Set when the brief had an earlier version. */ version?: number | null };

/** Send a track already in My music to this request: pick it, confirm the terms, send. */
export default function SendExistingTrack({
  briefId,
  briefTitle,
  houseName,
  terms: houseTerms,
  exclusive = false,
  tracks,
  profileReady,
}: {
  briefId: string;
  briefTitle: string;
  houseName: string;
  terms: string[];
  /** Accepted tracks live only in this house's catalog. */
  exclusive?: boolean;
  tracks: ExistingTrack[];
  profileReady: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ExistingTrack | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agreements = [...AGREEMENTS, { id: 'private', label: `It goes privately to ${houseName}. You will hear back if it is picked.` }];
  const confirmed = agreements.every((a) => checks[a.id]);
  const terms = picked?.scout && exclusive ? [...houseTerms, 'Sonant stops scouting it for you.'] : houseTerms;

  function close() {
    if (sending) return;
    setOpen(false);
    setPicked(null);
    setChecks({});
    setError(null);
  }

  async function send() {
    if (!picked) return;
    setSending(true);
    setError(null);
    try {
      await postJson(`/api/tracks/${picked.id}/submit`, { briefId });
      setSending(false);
      close();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It did not send. Try again.');
      setSending(false);
    }
  }

  if (!profileReady) {
    return (
      <Link href="/dashboard?tab=profile#rights" className={btn('ghost', 'md', 'w-full')}>
        Finish your profile to send one from My music
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn('ghost', 'md', 'w-full')}>
        Send one from My music
      </button>
      {open && (
        <Modal
          title={picked ? `Send to ${houseName}` : 'Pick a track'}
          subtitle={picked ? `${picked.title} for ${briefTitle}` : `From My music, for ${briefTitle}`}
          locked={sending}
          onClose={close}
          footer={
            picked ? (
              <div className="flex justify-between gap-2 w-full pt-4 border-t border-[var(--border-base)]">
                <button type="button" disabled={sending} onClick={() => setPicked(null)} className={btn('ghost', 'md')}>
                  Back
                </button>
                <button type="button" onClick={() => void send()} disabled={!confirmed || sending} className={btn('primary', 'md')}>
                  {sending ? 'Sending…' : 'Send track'}
                </button>
              </div>
            ) : undefined
          }
        >
          {picked ? (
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
          ) : (
            <ul className="py-2">
              {tracks.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setPicked(t)} className="row-hover w-full text-left px-6 py-3 flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium truncate">
                        {t.title}
                        {t.version ? <span className="ml-2 text-[12px] font-normal text-[var(--signal)]">Version {t.version}</span> : null}
                      </span>
                      <span className="block text-[12px] text-[var(--text-dim)] truncate">{t.tags.join(', ') || 'No tags yet'}</span>
                    </span>
                    {t.fit.length > 0 ? (
                      <span className="shrink-0 text-[12px] text-[var(--signal)]">Fits: {t.fit.slice(0, 2).join(', ')}</span>
                    ) : (
                      <span className="shrink-0 text-[12px] text-[var(--text-dimmer)]">Not a close match</span>
                    )}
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
