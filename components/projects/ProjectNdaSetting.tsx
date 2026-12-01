'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { uploadNdaPdf } from '@/components/projects/uploadNdaPdf';
import { IconArrowUpRight } from '@/components/shell/icons';
import { btn, card } from '@/components/ui';

/** On a client project: which NDA invitees sign, and the option to use the client's own. */
export default function ProjectNdaSetting({
  projectId,
  houseLabel,
  own,
}: {
  projectId: string;
  /** What composers sign when the project has no NDA of its own, e.g. "Thought Collective’s standard NDA". */
  houseLabel: string | null;
  own: { fileName: string; url: string | null } | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endpoint = `/api/projects/${projectId}/nda`;

  async function post(body: Record<string, unknown>) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? 'Could not save that.');
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that.');
    }
    setBusy(false);
  }

  return (
    <div className={`${card} p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
      <div className="min-w-0">
        <p className="text-[14px] font-medium">NDA</p>
        <p className="mt-0.5 text-[13px] text-[var(--text-muted)] leading-relaxed">
          {own ? (
            <>
              Invitees sign the client’s NDA for this project:{' '}
              <a href={own.url ?? '#'} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                {own.fileName} <IconArrowUpRight size={11} />
              </a>
            </>
          ) : houseLabel ? (
            `Invitees sign ${houseLabel} before the brief opens.`
          ) : (
            'No NDA. The brief opens as soon as a composer is invited.'
          )}
        </p>
        {error && <p className="mt-1 text-[13px] text-[var(--signal)]">{error}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {own ? (
          <button type="button" disabled={busy} onClick={() => void run(() => post({ action: 'remove' }))} className={btn('ghost', 'sm')}>
            {busy ? 'Saving…' : 'Remove client NDA'}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className={btn('secondary', 'sm')}>
            {busy ? 'Uploading…' : 'Use the client’s NDA'}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            void run(async () => {
              const path = await uploadNdaPdf(endpoint, file);
              await post({ action: 'attach', path, fileName: file.name });
            });
          }}
        />
      </div>
    </div>
  );
}
