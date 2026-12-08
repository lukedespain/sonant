'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setHouseFeatured } from '@/app/briefs/actions';

/** Star a library request to lead its house's page. One per house. */
export default function HouseStarButton({ briefId, featured }: { briefId: string; featured: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const label = featured ? 'Featured on the house page. Click to unfeature.' : 'Feature on the house page';
  return (
    <button
      type="button"
      onClick={() =>
        startTransition(async () => {
          const result = await setHouseFeatured(briefId, !featured);
          if (result.error) window.alert(result.error);
          else router.refresh();
        })
      }
      disabled={pending}
      title={label}
      aria-label={label}
      aria-pressed={featured}
      className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-full border text-[15px] transition-colors disabled:opacity-50 ${
        featured
          ? 'bg-[var(--signal)] border-[var(--signal)] text-[#0A0A0A]'
          : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
      }`}
    >
      {featured ? '★' : '☆'}
    </button>
  );
}
