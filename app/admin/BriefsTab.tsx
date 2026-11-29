'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import CatalogBriefsForm from './CatalogBriefsForm';
import HousePicker from '@/components/HousePicker';
import { DEFAULT_CATALOG_PARTNER_ID } from '@/lib/partners';

export default function BriefsTab({
  kind = 'client',
  lockedHouse = null,
}: {
  kind?: 'client' | 'catalog';
  /** House staff post for their own house only. */
  lockedHouse?: string | null;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceText, setSourceText] = useState('');
  const [clientName, setClientName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [winFee, setWinFee] = useState('');
  const [demoFee, setDemoFee] = useState('');
  const [catalogId, setCatalogId] = useState(lockedHouse ?? DEFAULT_CATALOG_PARTNER_ID);
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-card)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)] hover:border-[var(--border-subtle)] focus:border-[var(--signal-line)] focus:outline-none focus:ring-4 focus:ring-[var(--signal-soft)] transition-colors';
  const labelClass = 'block text-[13px] text-[var(--text-muted)] mb-1.5';
  const mono = { fontFamily: "var(--brand-mono)" } as const;
  const sans = { fontFamily: "var(--brand-sans)" } as const;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clientName.trim()) {
      setError('Add a client name.');
      return;
    }
    if (!sourceText.trim() && files.length === 0) {
      setError('Paste the brief or upload a file.');
      return;
    }
    setSubmitting(true);
    setError(null);

    const body = new FormData();
    body.set('sourceText', sourceText);
    body.set('clientName', clientName);
    body.set('projectTitle', projectTitle);
    body.set('dueDate', dueDate);
    body.set('winFee', winFee);
    body.set('demoFee', demoFee);
    body.set('catalogId', catalogId);
    files.forEach((file) => body.append('files', file));

    const res = await fetch('/api/admin/client-briefs', { method: 'POST', body });
    setSubmitting(false);

    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error ?? 'Could not create the brief.');
      return;
    }
    const json = await res.json();
    router.push(`/projects/${json.briefId}?view=invite`);
    router.refresh();
  }

  return (
    <>
      {kind === 'catalog' ? <CatalogBriefsForm lockedHouse={lockedHouse} /> : (
    <form onSubmit={handleSubmit} className="max-w-2xl">
      <p className="text-sm text-[var(--text-muted)] leading-relaxed mb-8" style={sans}>
        Paste the client brief or upload a file. Next, you pick who to invite.
      </p>

      {!lockedHouse && (
        <div className="mb-4">
          <span className={labelClass} style={mono}>House</span>
          <HousePicker value={catalogId} onChange={setCatalogId} kind="client" className={fieldClass} />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label htmlFor="client-name" className={labelClass} style={mono}>Client name</label>
          <input
            id="client-name"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="e.g. US Army"
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
        <div>
          <label htmlFor="project-title" className={labelClass} style={mono}>Project title</label>
          <input
            id="project-title"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="e.g. The Field Is The Teacher"
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
        <div>
          <label htmlFor="due-date" className={labelClass} style={mono}>Due date</label>
          <input
            id="due-date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            placeholder="e.g. Sep 4, 2026"
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
        <div>
          <label htmlFor="demo-fee" className={labelClass} style={mono}>Demo fee</label>
          <input
            id="demo-fee"
            value={demoFee}
            onChange={(e) => setDemoFee(e.target.value)}
            placeholder="e.g. $500"
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="win-fee" className={labelClass} style={mono}>Win fee</label>
          <input
            id="win-fee"
            value={winFee}
            onChange={(e) => setWinFee(e.target.value)}
            placeholder="e.g. $5,000 · 70/30 composer"
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
      </div>

      <label htmlFor="client-brief-source" className={labelClass} style={mono}>
        Client brief
      </label>
      <textarea
        id="client-brief-source"
        value={sourceText}
        onChange={(e) => setSourceText(e.target.value)}
        rows={10}
        placeholder="Paste the client brief here."
        className={`${fieldClass} mb-4`}
        style={{ ...sans }}
      />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          const next = Array.from(e.target.files ?? []);
          setFiles((prev) => [...prev, ...next]);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
      />

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-full text-[13px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors disabled:opacity-40"
          style={{ ...mono }}
        >
          + Upload file
        </button>
        <span className="text-[12px] text-[var(--text-dimmer)]" style={mono}>
          Photo, PDF, or Word · max 15 MB
        </span>
      </div>

      {files.length > 0 && (
        <ul className="mb-6 space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]"
              style={sans}
            >
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                className="text-[12px] text-[var(--text-dimmer)] hover:text-[#C5564A]"
                style={mono}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="text-[12px] text-[var(--danger)] mb-4" style={mono}>× {error}</p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full text-[14px] font-medium bg-[var(--accent)] text-[#0A0A0A] hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        style={{ ...mono, fontWeight: 500 }}
      >
        {submitting ? 'Writing the project…' : 'Create project and pick composers'}
      </button>
    </form>
      )}
    </>
  );
}
