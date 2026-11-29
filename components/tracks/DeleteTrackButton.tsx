'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { btn } from '@/components/ui';

/** Remove a track from My music. Anything already sent keeps its own copy. */
export default function DeleteTrackButton({ trackId, sentCount }: { trackId: string; sentCount: number }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/tracks/${trackId}`, { method: 'DELETE' });
    if (res.ok) router.push('/dashboard');
    else setBusy(false);
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={btn('ghost', 'sm')}>
        Delete
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-[var(--text-muted)]">
      {sentCount > 0 ? 'Delete it here? Houses keep what you sent.' : 'Delete this track?'}
      <button type="button" onClick={remove} disabled={busy} className={btn('danger', 'sm')}>
        {busy ? 'Deleting…' : 'Delete'}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className={btn('ghost', 'sm')}>
        Keep
      </button>
    </span>
  );
}
