import { after } from 'next/server';
import type { createAdminClient } from '@/lib/supabase/admin';
import { sendSubmissionReceivedEmail } from '@/lib/email';
import { alertNewSubmission } from '@/lib/submission-alert';
import { versionsOf } from '@/lib/track-versions';
import type { SentTrack } from '@/lib/tracks';

type AdminClient = ReturnType<typeof createAdminClient>;

/** After a composer sends a track to a brief: a receipt for them, and an alert for Luke. Neither holds up the response. */
export function emailTrackSent(admin: AdminClient, user: { id: string; email?: string }, sent: SentTrack) {
  const later = (job: () => Promise<unknown>) => {
    try {
      after(job);
    } catch {
      void job();
    }
  };
  if (user.email) {
    const to = user.email;
    later(() => sendSubmissionReceivedEmail({ to, projectName: sent.briefTitle }));
  }
  later(() =>
    alertNewSubmission(admin, {
      userId: user.id,
      email: user.email ?? null,
      trackName: sent.track.title,
      briefTitle: sent.briefTitle,
      briefContent: sent.briefContent,
      ...(sent.rework ? { version: sent.version, note: versionsOf(sent.track).at(-1)?.note } : {}),
    }),
  );
}
