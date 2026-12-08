'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Reference } from '@/components/BriefDocument';
import ReferenceList from '@/components/ReferenceList';
import { btn } from '@/components/ui';
import { IconClose, IconPlus } from '@/components/shell/icons';
import { MAX_REFERENCES } from '@/lib/request-form';
import { BRIEF_LIMITS, MAX_DIRECTION, type BriefDraft, type DraftReference, type TextField } from '@/lib/brief-edit';

type Ctx = {
  draft: BriefDraft;
  setText: (field: TextField, value: string) => void;
  setDraft: (fn: (d: BriefDraft) => BriefDraft) => void;
};

const EditCtx = createContext<Ctx | null>(null);

const editBox =
  'block w-full bg-transparent resize-none overflow-hidden rounded-lg outline outline-1 outline-dashed outline-offset-[6px] outline-[var(--border-hover)] hover:outline-[var(--text-dim)] focus:outline-solid focus:outline-[var(--signal)] placeholder:text-[var(--text-dimmer)] [font-family:inherit]';

/** A textarea that grows with its text, so an edited part keeps the shape it has on the page. */
function GrowText({
  value,
  onChange,
  max,
  singleLine = false,
  className = '',
  style,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  max: number;
  singleLine?: boolean;
  className?: string;
  style?: CSSProperties;
  placeholder?: string;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  const near = value.length >= max * 0.8;
  return (
    <span className="block">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        maxLength={max}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => onChange(singleLine ? e.target.value.replace(/\s*\n+\s*/g, ' ') : e.target.value)}
        onKeyDown={(e) => {
          if (singleLine && e.key === 'Enter') e.preventDefault();
        }}
        className={`${editBox} ${className}`}
        style={style}
      />
      {near && (
        <span className="block mt-2 text-right text-[11px] tabular-nums" style={{ color: value.length >= max ? 'var(--signal)' : 'var(--brief-text-meta)' }}>
          {value.length}/{max}
        </span>
      )}
    </span>
  );
}

/**
 * Text on a brief. Read normally it is just the text; inside the editor it
 * becomes a box you can type in, in the same place and style.
 */
export function EditText({
  field,
  value,
  as: Tag = 'p',
  className = '',
  style,
  singleLine = false,
  placeholder,
  label,
  title,
}: {
  field: TextField;
  value: string;
  as?: 'p' | 'h1' | 'dd' | 'span';
  className?: string;
  style?: CSSProperties;
  singleLine?: boolean;
  placeholder?: string;
  label: string;
  title?: string;
}) {
  const ctx = useContext(EditCtx);
  if (!ctx) {
    return (
      <Tag className={className} style={style} title={title}>
        {value}
      </Tag>
    );
  }
  return (
    <GrowText
      value={ctx.draft[field]}
      onChange={(v) => ctx.setText(field, v)}
      max={BRIEF_LIMITS[field]}
      singleLine={singleLine}
      className={className.replace(/line-clamp-\d/g, '')}
      style={style}
      placeholder={placeholder}
      label={label}
    />
  );
}

/** Whether the brief around this is being edited. */
export function useBriefEditing() {
  return !!useContext(EditCtx);
}

/** The direction points: a numbered list, or editable lines while editing. */
export function EditDirection({ items }: { items: string[] }) {
  const ctx = useContext(EditCtx);
  const list = ctx ? ctx.draft.direction : items;
  const row = 'grid grid-cols-[32px_1fr] py-3 text-[17px] leading-snug';
  return (
    <ol className="max-w-3xl">
      {list.map((d, i) => (
        <li
          key={i}
          className={`${row} ${ctx ? 'items-start gap-y-1' : ''}`}
          style={{ borderTop: i === 0 ? undefined : '1px solid var(--brief-divider)', color: 'var(--brief-text-body)' }}
        >
          <span className="tabular-nums text-[15px]" style={{ color: 'var(--brief-text-meta)' }}>
            {String(i + 1).padStart(2, '0')}
          </span>
          {ctx ? (
            <span className="flex items-start gap-2">
              <span className="flex-1 min-w-0">
                <GrowText
                  value={d}
                  max={BRIEF_LIMITS.direction}
                  singleLine
                  label={`Direction ${i + 1}`}
                  placeholder="One clear point for the composer"
                  onChange={(v) => ctx.setDraft((x) => ({ ...x, direction: x.direction.map((y, j) => (j === i ? v : y)) }))}
                  className="leading-snug"
                />
              </span>
              <RemoveButton label={`Remove direction ${i + 1}`} onClick={() => ctx.setDraft((x) => ({ ...x, direction: x.direction.filter((_, j) => j !== i) }))} />
            </span>
          ) : (
            <span>{d}</span>
          )}
        </li>
      ))}
      {ctx && list.length < MAX_DIRECTION && (
        <li className="pt-3">
          <button type="button" onClick={() => ctx.setDraft((x) => ({ ...x, direction: [...x.direction, ''] }))} className={btn('ghost', 'sm')}>
            <IconPlus size={13} /> Add a point
          </button>
        </li>
      )}
    </ol>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--accent-soft)] transition-colors"
      style={{ color: 'var(--brief-text-meta)' }}
    >
      <IconClose size={13} />
    </button>
  );
}

/** The references: the player list, or every reference opened up to edit. */
export function EditReferences({ references, searchLinks }: { references: Reference[]; searchLinks: boolean }) {
  const ctx = useContext(EditCtx);
  if (!ctx) return <ReferenceList references={references} searchLinks={searchLinks} />;
  const refs = ctx.draft.references;
  const update = (i: number, patch: Partial<DraftReference>) =>
    ctx.setDraft((x) => ({ ...x, references: x.references.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  return (
    <div className="max-w-3xl flex flex-col gap-4">
      {refs.map((r, i) => (
        <div key={i} className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className="flex-1 min-w-0">
              <GrowText
                value={r.track}
                max={BRIEF_LIMITS.track}
                singleLine
                label={`Reference ${i + 1}, artist and song`}
                placeholder="Artist - Song"
                onChange={(v) => update(i, { track: v })}
                className="text-[16px] font-medium tracking-[-0.01em]"
              />
            </span>
            <RemoveButton label={`Remove reference ${i + 1}`} onClick={() => ctx.setDraft((x) => ({ ...x, references: x.references.filter((_, j) => j !== i) }))} />
          </div>
          <label className="grid grid-cols-[44px_1fr] gap-3 items-start text-[15px] leading-relaxed">
            <span className="pt-0.5" style={{ color: 'var(--brief-text-h)' }}>
              Use
            </span>
            <GrowText
              value={r.like}
              max={BRIEF_LIMITS.like}
              label={`Reference ${i + 1}, what to use`}
              placeholder="What to take from it"
              onChange={(v) => update(i, { like: v })}
              className="leading-relaxed"
              style={{ color: 'var(--brief-text-body)' }}
            />
          </label>
          <label className="grid grid-cols-[44px_1fr] gap-3 items-start text-[15px] leading-relaxed">
            <span className="pt-0.5" style={{ color: 'var(--brief-text-meta)' }}>
              Skip
            </span>
            <GrowText
              value={r.avoid}
              max={BRIEF_LIMITS.avoid}
              label={`Reference ${i + 1}, what to skip`}
              placeholder="Optional. What not to copy"
              onChange={(v) => update(i, { avoid: v })}
              className="leading-relaxed"
              style={{ color: 'var(--brief-text-meta)' }}
            />
          </label>
        </div>
      ))}
      {refs.length < MAX_REFERENCES && (
        <div>
          <button
            type="button"
            onClick={() => ctx.setDraft((x) => ({ ...x, references: [...x.references, { track: '', like: '', avoid: '', from: null }] }))}
            className={btn('ghost', 'sm')}
          >
            <IconPlus size={13} /> Add a reference
          </button>
        </div>
      )}
    </div>
  );
}

/** The editor around a library request: holds the changes and saves them in one go. */
export function BriefEditProvider({ briefId, initial, children }: { briefId: string; initial: BriefDraft; children: ReactNode }) {
  const router = useRouter();
  const [draft, setDraftState] = useState<BriefDraft>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);

  const ctx: Ctx = {
    draft,
    setText: (field, value) => setDraftState((d) => ({ ...d, [field]: value })),
    setDraft: (fn) => setDraftState(fn),
  };

  async function save() {
    if (!draft.projectTitle.trim()) return setError('Give the brief a title.');
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/briefs/${briefId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
        signal: AbortSignal.timeout(30000),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not save. Try again.');
        setSaving(false);
        return;
      }
      router.push(`/briefs/${briefId}`);
      router.refresh();
    } catch {
      setError('Could not save. Check your connection and try again.');
      setSaving(false);
    }
  }

  return (
    <EditCtx.Provider value={ctx}>
      <div className="no-print sticky top-14 lg:top-0 z-30 -mx-5 md:-mx-10 mb-8 px-5 md:px-10 py-3 bg-[var(--bg-base)]/90 backdrop-blur-md border-b border-[var(--border-base)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 text-[13px] text-[var(--text-muted)]">
            <span className="text-[var(--text-primary)] font-medium">Editing.</span> Click any text to change it, or{' '}
            <Link
              href={`/briefs/${briefId}/edit`}
              className="underline underline-offset-4 hover:text-[var(--text-primary)]"
              title="Rewrites the whole brief from the request form. Edits made here are replaced."
            >
              rewrite it from the form
            </Link>
            .
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Link href={`/briefs/${briefId}`} className={btn('secondary', 'sm')}>
              Cancel
            </Link>
            <button type="button" onClick={() => void save()} disabled={saving || !changed} className={btn('primary', 'sm')}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
        {error && <p className="mt-2 text-[13px] text-[var(--danger)]">{error}</p>}
      </div>
      {children}
    </EditCtx.Provider>
  );
}
