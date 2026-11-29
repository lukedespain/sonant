'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setHouseMembership } from '@/app/houses/actions';
import { btn } from '@/components/ui';
import { IconCheck, IconPlus } from '@/components/shell/icons';

/** + Add for open houses, + Request for houses that approve composers. */
export default function HouseJoinButton({
  slug,
  join,
  status,
  signedIn,
  size = 'sm',
}: {
  slug: string;
  join: 'everyone' | 'open' | 'request';
  status: 'joined' | 'pending' | null;
  signedIn: boolean;
  size?: 'sm' | 'md';
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (join === 'everyone') {
    return (
      <span className={btn('ghost', size, 'pointer-events-none text-[var(--text-dim)]')}>
        <IconCheck size={13} /> Everyone is in
      </span>
    );
  }
  if (!signedIn) {
    return (
      <Link href={`/signup?redirect=/${slug}`} className={btn('primary', size)}>
        <IconPlus size={13} /> {join === 'request' ? 'Request' : 'Add'}
      </Link>
    );
  }

  function toggle(next: boolean) {
    setError(null);
    start(async () => {
      const res = await setHouseMembership(slug, next);
      if (res.error) return setError(res.error);
      setCurrent(res.status ?? null);
      router.refresh();
    });
  }

  const label = current === 'joined' ? 'Added' : current === 'pending' ? 'Requested' : join === 'request' ? 'Request' : 'Add';
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => toggle(!current)}
        aria-pressed={!!current}
        title={current ? 'Click to remove' : undefined}
        className={btn(current ? 'secondary' : 'primary', size, 'disabled:opacity-60')}
      >
        {current ? <IconCheck size={13} /> : <IconPlus size={13} />} {label}
      </button>
      {error && <span className="text-[12px] text-[var(--signal)]">{error}</span>}
    </span>
  );
}
