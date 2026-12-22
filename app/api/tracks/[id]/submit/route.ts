import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { readRights, validateRights } from '@/lib/handoff';
import { sendSubmissionReceivedEmail } from '@/lib/email';
import { sendLibraryTrack } from '@/lib/tracks';
import { alertNewSubmission } from '@/lib/submission-alert';

/**
 * Send a track from My music to a library brief. The audio is copied into
 * an ordinary submission, so review works the same as a brief upload.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: trackId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to submit.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { briefId?: unknown };
  const briefId = typeof body.briefId === 'string' ? body.briefId : '';
  if (!briefId) return NextResponse.json({ error: 'Pick a brief to send it to.' }, { status: 400 });

  if (!isSiteAdmin(user) && validateRights(readRights(user.user_metadata)) !== null) {
    return NextResponse.json({ error: 'Finish your profile first: your PRO and IPI.' }, { status: 400 });
  }

  const admin = createAdminClient();
  const result = await sendLibraryTrack(admin, { userId: user.id, trackId, briefId, status: 'received' });
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });

  if (user.email) {
    const to = user.email;
    const send = () => sendSubmissionReceivedEmail({ to, projectName: result.briefTitle });
    try {
      after(send);
    } catch {
      void send();
    }
  }

  const alert = () =>
    alertNewSubmission(admin, {
      userId: user.id,
      email: user.email ?? null,
      trackName: result.track.title,
      briefTitle: result.briefTitle,
      briefContent: result.briefContent,
    });
  try {
    after(alert);
  } catch {
    void alert();
  }

  revalidatePath('/dashboard');
  revalidatePath(`/tracks/${trackId}`);
  revalidatePath(`/briefs/${briefId}`);
  revalidatePath('/admin');
  return NextResponse.json({ success: true, submissionId: result.submissionId });
}
