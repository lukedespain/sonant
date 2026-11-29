'use client';

import { useRouter } from 'next/navigation';
import { setPracticeHidden } from '@/app/briefs/actions';
import ConfirmActionButton from '@/components/ConfirmActionButton';

/** Admin: take a practice brief off the Practice list, for tests and duds. */
export default function HidePracticeButton({ briefId, hidden }: { briefId: string; hidden: boolean }) {
  const router = useRouter();
  return (
    <ConfirmActionButton
      label={hidden ? 'Show on Practice' : 'Hide from Practice'}
      confirmLabel={hidden ? 'Show it again?' : 'Hide it? Link stays live'}
      pendingLabel="Saving…"
      onConfirm={async () => {
        const result = await setPracticeHidden(briefId, !hidden);
        if (result.error) return result.error;
        router.refresh();
        return null;
      }}
    />
  );
}
