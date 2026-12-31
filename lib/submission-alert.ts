import type { createAdminClient } from '@/lib/supabase/admin';
import { sendNewSubmissionAlert } from '@/lib/email';
import { houseForBrief } from '@/lib/houses';

type AdminClient = ReturnType<typeof createAdminClient>;

/** Email Luke that a composer sent a track to a library brief. Never throws: the submission is already saved. */
export async function alertNewSubmission(
  admin: AdminClient,
  params: { userId: string; email: string | null; trackName: string; briefTitle: string; briefContent: unknown; version?: number; note?: string },
) {
  try {
    const { data } = await admin.from('profiles').select('full_name').eq('id', params.userId).maybeSingle();
    const name = (data as { full_name?: string | null } | null)?.full_name?.trim();
    await sendNewSubmissionAlert({
      composerName: name || params.email || 'A composer',
      composerEmail: params.email,
      trackName: params.trackName,
      briefTitle: params.briefTitle,
      houseName: houseForBrief(params.briefContent).name,
      version: params.version,
      note: params.note,
    });
  } catch (error) {
    console.error('alertNewSubmission failed:', error);
  }
}
