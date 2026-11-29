'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setHouseHidden } from '@/app/houses/actions';
import { btn } from '@/components/ui';
import { IconEye } from '@/components/shell/icons';

/** Take a house out of your requests and alerts, or bring it back. */
export default function HouseHideButton({ slug, hidden }: { slug: string; hidden: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await setHouseHidden(slug, !hidden);
          router.refresh();
        })
      }
      title={hidden ? 'Show its requests again' : 'Hide its requests and alerts'}
      className={btn('ghost', 'sm', 'disabled:opacity-50')}
    >
      {hidden ? (
        <>
          <IconEye size={13} /> Show
        </>
      ) : (
        'Hide'
      )}
    </button>
  );
}
