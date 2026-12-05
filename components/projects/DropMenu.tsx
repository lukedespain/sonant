'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export const DROP_ITEM =
  'w-full text-left px-3 py-2 rounded-xl text-[14px] hover:bg-[var(--accent-soft)] transition-colors flex items-center gap-2.5 disabled:opacity-40';

/**
 * A trigger that opens a short menu under it. Closes on a pick or a click
 * anywhere else, so a row can keep its actions out of sight until needed.
 */
export default function DropMenu({
  trigger,
  triggerClassName,
  label,
  width = 'w-56',
  children,
}: {
  trigger: ReactNode;
  triggerClassName: string;
  label: string;
  width?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const el = ref.current;
      if (el?.open && !el.contains(event.target as Node)) el.open = false;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && ref.current?.open) ref.current.open = false;
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className={`list-none cursor-pointer [&::-webkit-details-marker]:hidden ${triggerClassName}`}>
        {trigger}
      </summary>
      <div
        className={`absolute right-0 mt-2 z-40 ${width} p-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl flex flex-col gap-0.5 animate-rise`}
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
