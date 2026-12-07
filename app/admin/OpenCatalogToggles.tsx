'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { postJson } from '@/lib/upload-client';
import { card } from '@/components/ui';
import type { OpenCatalog } from '@/lib/open-catalog';

/** Per house: may the Sonant team send any scouted track, even when no request fits? */
export default function OpenCatalogToggles({ catalogs }: { catalogs: OpenCatalog[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(c: OpenCatalog) {
    setBusy(c.partnerId);
    setError(null);
    try {
      await postJson('/api/admin/open-catalog', { partnerId: c.partnerId, open: !c.open });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={`${card} p-4 md:p-5 mb-6`}>
      <p className="text-[14px] font-medium">Open for all submissions</p>
      <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed max-w-2xl">
        When a house is open, you can send it any scouted track, even when none of its requests fit. It lands in the house’s queue as Open catalog.
        Composers never see it.
      </p>
      <div className="mt-4 flex flex-col divide-y divide-[var(--border-base)]">
        {catalogs.map((c) => (
          <div key={c.partnerId} className="flex items-center justify-between gap-4 py-2.5">
            <span className="text-[14px]">{c.houseName}</span>
            <button
              type="button"
              role="switch"
              aria-checked={c.open}
              aria-label={`Open ${c.houseName} for all submissions`}
              disabled={busy === c.partnerId}
              onClick={() => void toggle(c)}
              className={`relative w-10 h-6 rounded-full transition-colors disabled:opacity-50 ${c.open ? 'bg-[var(--signal)]' : 'bg-[var(--border-card)]'}`}
            >
              <span className={`absolute top-1 w-4 h-4 rounded-full transition-all ${c.open ? 'left-5 bg-[#0A0A0A]' : 'left-1 bg-white'}`} />
            </button>
          </div>
        ))}
      </div>
      {error && <p className="mt-2 text-[13px] text-[var(--danger)]">{error}</p>}
    </div>
  );
}
