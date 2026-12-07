'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PRO_OPTIONS } from '@/lib/handoff';
import type { WriterStatus } from '@/lib/splits';
import { StatusPill, btn, card, fieldLabel, inputClass, textareaClass } from '@/components/ui';

export default function SplitAnswer({
  submissionId,
  token,
  status: initial,
  share,
  pro: initialPro,
  ipi: initialIpi,
}: {
  submissionId: string;
  token: string;
  status: WriterStatus;
  share: number;
  pro: string;
  ipi: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [pro, setPro] = useState(initialPro);
  const [ipi, setIpi] = useState(initialIpi);
  const [flagging, setFlagging] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(action: 'confirm' | 'dispute') {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/splits/${submissionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ t: token, action, pro, ipi, note }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; status?: WriterStatus };
      if (!res.ok) throw new Error(data.error ?? 'Could not send. Try again.');
      setStatus(data.status ?? (action === 'confirm' ? 'confirmed' : 'disputed'));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send. Try again.');
    }
    setBusy(false);
  }

  if (status !== 'pending') {
    return (
      <div className={`${card} p-5`}>
        <StatusPill tone={status === 'confirmed' ? 'positive' : 'warning'}>{status === 'confirmed' ? 'Confirmed' : 'Flagged'}</StatusPill>
        <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-relaxed">
          {status === 'confirmed'
            ? 'Thanks. Your share is on record with the house.'
            : 'Thanks. We told the composer and the Sonant team. Sort out the split together and we will update it.'}
        </p>
      </div>
    );
  }

  return (
    <div className={`${card} p-5 md:p-6`}>
      <p className="text-[17px] font-semibold tracking-[-0.015em]">Your share: {share}%</p>
      <p className="mt-1.5 text-[14px] text-[var(--text-muted)] leading-relaxed">Add your PRO and IPI so the house can register you and you get paid. Both are optional.</p>
      <div className="mt-5 grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={fieldLabel}>PRO</span>
          <input value={pro} onChange={(e) => setPro(e.target.value.slice(0, 40))} list="split-pros" placeholder="ASCAP, PRS, …" className={inputClass} />
          <datalist id="split-pros">
            {PRO_OPTIONS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className={fieldLabel}>IPI</span>
          <input value={ipi} onChange={(e) => setIpi(e.target.value.slice(0, 20))} inputMode="numeric" placeholder="9 to 11 digits" className={inputClass} />
        </label>
      </div>

      {flagging && (
        <label className="block mt-5">
          <span className={fieldLabel}>What should the split be?</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={3} className={textareaClass} autoFocus />
        </label>
      )}

      {error && <p className="mt-4 text-[13px] text-[var(--danger)]">{error}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {flagging ? (
          <>
            <button type="button" disabled={busy || !note.trim()} onClick={() => void answer('dispute')} className={btn('primary', 'md')}>
              {busy ? 'Sending…' : 'Send'}
            </button>
            <button type="button" disabled={busy} onClick={() => setFlagging(false)} className={btn('ghost', 'md')}>
              Back
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void answer('confirm')} className={btn('accent', 'md')}>
              {busy ? 'Sending…' : `Confirm my ${share}%`}
            </button>
            <button type="button" disabled={busy} onClick={() => setFlagging(true)} className={btn('ghost', 'md')}>
              Something is wrong
            </button>
          </>
        )}
      </div>
    </div>
  );
}
