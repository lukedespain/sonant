'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { btn } from '@/components/ui';
import { IconTrash } from '@/components/shell/icons';

/**
 * Remove a track from My music: its file and its record. Anything already sent
 * keeps its own copy, so houses and projects lose nothing.
 */
export default function DeleteTrackButton({
  trackId,
  sentCount,
  variant = 'text',
  onDeleted,
}: {
  trackId: string;
  sentCount: number;
  variant?: 'text' | 'icon';
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/tracks/${trackId}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) {
      onDeleted?.();
      router.push('/dashboard');
      router.refresh();
    } else {
      setBusy(false);
      setError('It did not delete. Try again.');
    }
  }

  if (!confirming) {
    return variant === 'icon' ? (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label="Delete this track"
        title="Delete this track"
        className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--accent-soft)] transition-colors"
      >
        <IconTrash size={16} />
      </button>
    ) : (
      <button type="button" onClick={() => setConfirming(true)} className={btn('ghost', 'sm')}>
        Delete
      </button>
    );
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-muted)] ${variant === 'icon' ? 'w-full' : ''}`}>
      <span className={variant === 'icon' ? 'flex-1 min-w-[12rem]' : ''}>
        {error ?? (sentCount > 0 ? 'Delete it for good? Houses and projects keep what you sent.' : 'Delete it for good? This cannot be undone.')}
      </span>
      <button type="button" onClick={remove} disabled={busy} className={btn('danger', 'sm')}>
        {busy ? 'Deleting…' : 'Delete'}
      </button>
      <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={btn('ghost', 'sm')}>
        Keep
      </button>
    </span>
  );
}
