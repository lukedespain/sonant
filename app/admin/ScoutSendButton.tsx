'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { postJson } from '@/lib/upload-client';
import { btn } from '@/components/ui';

/** Pick a library request and send a scouted track to it for the composer. */
export default function ScoutSendButton({
  userId,
  trackId,
  requests,
}: {
  userId: string;
  trackId: string;
  /** Best fit first. */
  requests: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [briefId, setBriefId] = useState(requests[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (requests.length === 0) return <span className="text-[13px] text-[var(--text-dim)]">No open requests left for it.</span>;
  if (done) return <span className="text-[13px] text-[var(--positive)]">Sent. The composer got an email.</span>;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await postJson('/api/admin/scout', { userId, trackId, briefId });
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send it.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
      <select
        value={briefId}
        onChange={(e) => setBriefId(e.target.value)}
        aria-label="Library request"
        className="h-8 px-3 rounded-full bg-[var(--bg-input)] border border-[var(--border-card)] text-[13px] max-w-full sm:max-w-[320px]"
      >
        {requests.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
      <button type="button" onClick={send} disabled={busy || !briefId} className={btn('primary', 'sm')}>
        {busy ? 'Sending…' : 'Send to the house'}
      </button>
      {error && <span className="text-[12px] text-[var(--danger)]">{error}</span>}
    </div>
  );
}
