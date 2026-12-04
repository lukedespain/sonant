'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { btn } from '@/components/ui';

export const MENU_ITEM =
  'w-full text-left px-3 py-2.5 rounded-xl text-[14px] hover:bg-[var(--accent-soft)] transition-colors flex flex-col items-start';

/**
 * One "Add a version" button that opens a short menu: upload a new track, or
 * use one from My music. Both windows render outside the menu, so closing it
 * leaves the chosen window open.
 */
export default function AddVersionMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const el = ref.current;
      if (el?.open && !el.contains(event.target as Node)) el.open = false;
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary className={btn('accent', 'md', 'list-none cursor-pointer [&::-webkit-details-marker]:hidden')}>
        {label} <span aria-hidden="true">▾</span>
      </summary>
      <div
        className="absolute right-0 mt-2 z-40 w-72 p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl flex flex-col gap-1 animate-rise"
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
