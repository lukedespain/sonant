'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import NdaDocument, { type NdaView } from '@/components/projects/NdaDocument';
import { IconLock } from '@/components/shell/icons';
import { btn, card, fieldLabel, inputClass } from '@/components/ui';

/** What an invited composer sees before signing: the NDA, a typed name, and a date. */
export default function NdaGate({
  projectId,
  title,
  houseName,
  facts,
  nda,
  perProject,
  defaultName,
}: {
  projectId: string;
  title: string;
  houseName: string;
  facts: string[];
  nda: NdaView;
  /** The client's own NDA for this project only, rather than the house's. */
  perProject: boolean;
  defaultName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const ready = agree && name.trim().includes(' ') && name.trim().length >= 3;

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/nda`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sign', name: name.trim(), agree }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not sign. Try again.');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[680px] mx-auto">
      <div className="flex items-start gap-4">
        <span className="w-11 h-11 rounded-full bg-[var(--signal-soft)] text-[var(--signal)] flex items-center justify-center shrink-0">
          <IconLock size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-muted)]">Client project · {houseName}</p>
          <h1 className="mt-1 text-[26px] md:text-[32px] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">{title}</h1>
          {facts.length > 0 && <p className="mt-2 text-[14px] text-[var(--text-muted)]">{facts.join(' · ')}</p>}
        </div>
      </div>

      <div className={`${card} mt-8 p-5 md:p-6`}>
        <p className="text-[17px] font-semibold tracking-[-0.015em]">Sign the NDA to open the brief</p>
        <p className="mt-1.5 text-[14px] text-[var(--text-muted)] leading-relaxed">
          {perProject
            ? `The client asked for their own NDA on this project. Sign it once and the brief, references, and workspace open.`
            : `${houseName} asks every composer to keep client work private. Sign once and every client project from ${houseName} opens.`}
        </p>

        <div className="mt-5">
          <NdaDocument nda={nda} compact />
        </div>

        <div className="mt-6 grid sm:grid-cols-[minmax(0,1fr)_auto] gap-4 items-end">
          <label className="block">
            <span className={fieldLabel}>Your full legal name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 120))}
              placeholder="First and last name"
              autoComplete="name"
              className={inputClass}
            />
          </label>
          <div>
            <span className={fieldLabel}>Date</span>
            <p className="h-10 flex items-center text-[14px] tabular-nums">{today}</p>
          </div>
        </div>

        <label className="mt-4 flex items-start gap-3 cursor-pointer text-[14px] leading-relaxed">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-[var(--signal)]" />
          <span>
            I have read this NDA and agree to it. Typing my name is my signature.
          </span>
        </label>

        {error && <p className="mt-3 text-[13px] text-[var(--danger)]">{error}</p>}

        <button type="button" onClick={() => void sign()} disabled={!ready || busy} className={btn('accent', 'md', 'mt-6 w-full sm:w-auto')}>
          {busy ? 'Signing…' : 'Sign and open the project'}
        </button>
      </div>
    </div>
  );
}
