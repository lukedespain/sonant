'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import NdaDocument, { type NdaView } from '@/components/projects/NdaDocument';
import { uploadNdaPdf } from '@/components/projects/uploadNdaPdf';
import { IconArrowUpRight } from '@/components/shell/icons';
import { btn, card } from '@/components/ui';

type Mode = 'standard' | 'custom' | 'off';

/** The NDA a house asks composers to sign before its client projects open. */
export default function HouseNdaCard({
  slug,
  houseName,
  mode: savedMode,
  file,
  standard,
}: {
  slug: string;
  houseName: string;
  mode: Mode;
  file: { fileName: string; url: string | null } | null;
  standard: NdaView;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(savedMode);
  const [picked, setPicked] = useState<File | null>(null);
  const [showStandard, setShowStandard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const endpoint = `/api/houses/${slug}/nda`;

  const changed = mode !== savedMode || !!picked;
  const ready = changed && (mode !== 'custom' || !!picked || !!file);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      let body: Record<string, unknown> = { action: 'save', mode };
      if (mode === 'custom') {
        if (picked) {
          const path = await uploadNdaPdf(endpoint, picked);
          body = { ...body, path, fileName: picked.name };
        } else {
          // Keeping the PDF already on file: nothing new to save.
          setMode('custom');
          setBusy(false);
          return;
        }
      }
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save.');
      setPicked(null);
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    }
    setBusy(false);
  }

  const option = (value: Mode, title: string, note: string) => (
    <label
      className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 cursor-pointer transition-colors ${
        mode === value ? 'border-[var(--signal-line)] bg-[var(--signal-soft)]' : 'border-[var(--border-card)] hover:border-[var(--border-hover)]'
      }`}
    >
      <input
        type="radio"
        name="nda-mode"
        checked={mode === value}
        onChange={() => {
          setMode(value);
          setSaved(false);
        }}
        className="mt-1 accent-[var(--signal)]"
      />
      <span className="min-w-0">
        <span className="block text-[14px] font-medium">{title}</span>
        <span className="block mt-0.5 text-[13px] text-[var(--text-muted)] leading-relaxed">{note}</span>
      </span>
    </label>
  );

  return (
    <section className={`${card} p-5 md:p-6 mt-10`}>
      <p className="text-[17px] font-semibold tracking-[-0.015em]">NDA for client projects</p>
      <p className="mt-1.5 text-[14px] text-[var(--text-muted)] leading-relaxed">
        Invited composers sign before the brief opens. One signature covers every client project from {houseName}. A project can still use the client’s own NDA.
      </p>

      <div className="mt-5 flex flex-col gap-2.5">
        {option('standard', 'Standard NDA', 'Plain-English confidentiality terms, ready to go.')}
        {mode === 'standard' && (
          <div className="pl-1">
            <button type="button" onClick={() => setShowStandard((s) => !s)} className="text-[13px] text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text-primary)]">
              {showStandard ? 'Hide the wording' : 'Read the wording'}
            </button>
            {showStandard && (
              <div className="mt-3">
                <NdaDocument nda={standard} compact />
              </div>
            )}
          </div>
        )}
        {option('custom', 'Your own NDA', 'Upload the PDF you already use. Composers read it and sign here.')}
        {mode === 'custom' && (
          <div className="pl-1 flex flex-wrap items-center gap-3">
            {file && !picked && (
              <a href={file.url ?? '#'} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                {file.fileName} <IconArrowUpRight size={11} />
              </a>
            )}
            {picked && <span className="text-[13px]">{picked.name}</span>}
            <button type="button" onClick={() => input.current?.click()} className={btn('secondary', 'sm')}>
              {file || picked ? 'Replace PDF' : 'Choose a PDF'}
            </button>
            <input
              ref={input}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                setPicked(e.target.files?.[0] ?? null);
                setSaved(false);
                e.target.value = '';
              }}
            />
            {file && picked && <span className="w-full text-[12px] text-[var(--text-dim)]">A new PDF means composers sign again next time they open a project.</span>}
          </div>
        )}
        {option('off', 'No NDA', 'Client projects open as soon as a composer is invited.')}
      </div>

      {error && <p className="mt-4 text-[13px] text-[var(--danger)]">{error}</p>}
      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={!ready || busy} className={btn('primary', 'md')}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        {saved && <span className="text-[13px] text-[var(--text-muted)]">Saved</span>}
      </div>
    </section>
  );
}
