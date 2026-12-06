'use client';

import { useEffect, useRef, useState } from 'react';

/* Filters shared by the house catalog and a composer's My music. */

export type Light = 'on' | 'off' | 'na';

/** A small status light: green done, amber to do, grey not needed. */
export function Dot({ light, label }: { light: Light; label: string }) {
  const color = light === 'on' ? 'var(--positive)' : light === 'off' ? 'var(--warning)' : 'var(--text-dimmer)';
  return (
    <span className="inline-flex w-10 justify-center" title={label} aria-label={label}>
      <span className="w-2 h-2 rounded-full" style={{ background: color }} />
    </span>
  );
}

export type Bpm = { mode: 'exact' | 'range'; exact: string; min: string; max: string };
export const NO_BPM: Bpm = { mode: 'exact', exact: '', min: '', max: '' };

export function bpmActive(b: Bpm) {
  return b.mode === 'exact' ? !!b.exact : !!(b.min || b.max);
}

export function bpmMatches(b: Bpm, bpm: number | null | undefined) {
  if (!bpmActive(b)) return true;
  if (!bpm) return false;
  if (b.mode === 'exact') return Math.round(bpm) === Math.round(Number(b.exact));
  return (!b.min || bpm >= Number(b.min)) && (!b.max || bpm <= Number(b.max));
}

/** Tempo, the way sample libraries do it: one exact BPM, or a range between two. */
export function BpmMenu({ value, onChange, low, high }: { value: Bpm; onChange: (b: Bpm) => void; low: number; high: number }) {
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = bpmActive(value);
  const label = !active ? 'BPM' : value.mode === 'exact' ? `${value.exact} BPM` : `${value.min || low}–${value.max || high} BPM`;
  const digits = (v: string) => v.replace(/[^\d]/g, '').slice(0, 3);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const field = 'w-full h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-card)] text-[16px] sm:text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)] focus:outline-none focus:border-[var(--signal-line)]';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={(e) => {
          setFlip(e.currentTarget.getBoundingClientRect().left + 264 > window.innerWidth);
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className={`h-10 px-3.5 rounded-full border text-[13px] flex items-center gap-2 whitespace-nowrap transition-colors ${
          active
            ? 'border-[var(--signal-line)] text-[var(--text-primary)] bg-[var(--signal-soft)]'
            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--border-hover)]'
        }`}
      >
        {label}
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className={`absolute ${flip ? 'right-0' : 'left-0'} top-full mt-2 z-30 w-64 p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl animate-rise`}>
          <div className="grid grid-cols-2 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-card)] mb-3">
            {(['exact', 'range'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ ...value, mode: m })}
                aria-pressed={value.mode === m}
                className={`h-7 rounded-full text-[12px] transition-colors ${value.mode === m ? 'bg-[var(--accent)] text-[#0A0A0A] font-medium' : 'text-[var(--text-muted)]'}`}
              >
                {m === 'exact' ? 'Exact' : 'Range'}
              </button>
            ))}
          </div>
          {value.mode === 'exact' ? (
            <input autoFocus inputMode="numeric" value={value.exact} onChange={(e) => onChange({ ...value, exact: digits(e.target.value) })} placeholder={`e.g. ${low}`} aria-label="BPM" className={field} />
          ) : (
            <div className="flex items-center gap-2">
              <input autoFocus inputMode="numeric" value={value.min} onChange={(e) => onChange({ ...value, min: digits(e.target.value) })} placeholder={String(low)} aria-label="Lowest BPM" className={field} />
              <span className="text-[var(--text-dim)]">to</span>
              <input inputMode="numeric" value={value.max} onChange={(e) => onChange({ ...value, max: digits(e.target.value) })} placeholder={String(high)} aria-label="Highest BPM" className={field} />
            </div>
          )}
          <p className="mt-2 text-[12px] text-[var(--text-dim)]">
            Tracks here run {low === high ? `${low}` : `${low} to ${high}`} BPM.
          </p>
          {active && (
            <button type="button" onClick={() => onChange(NO_BPM)} className="mt-2 w-full h-8 rounded-xl text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]">
              Clear BPM
            </button>
          )}
        </div>
      )}
    </div>
  );
}

