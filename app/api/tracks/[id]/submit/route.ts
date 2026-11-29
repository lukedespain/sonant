import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { classifyBrief } from '@/lib/brief-kind';
import { readRights, validateRights } from '@/lib/handoff';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { sendSubmissionReceivedEmail } from '@/lib/email';
import { loadLibrary, readLibrary, writeLibrary } from '@/lib/tracks';

/**
 * Send a track from My music to a catalog request. The audio is copied into
 * an ordinary submission, so review works the same as a brief upload.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: trackId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to submit.' }, { status: 401 });

  let briefId = '';
  try {
    const body = (await req.json()) as { briefId?: unknown };
    briefId = typeof body.briefId === 'string' ? body.briefId : '';
  } catch {
    return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });
  }
  if (!briefId) return NextResponse.json({ error: 'Pick a request to send it to.' }, { status: 400 });

  if (!isSiteAdmin(user) && validateRights(readRights(user.user_metadata)) !== null) {
    return NextResponse.json({ error: 'Finish your profile first: your PRO and IPI.' }, { status: 400 });
  }

  const admin = createAdminClient();
  const views = await loadLibrary(admin, user.id);
  const track = views.find((t) => t.id === trackId);
  if (!track) return NextResponse.json({ error: 'That track is not in your music.' }, { status: 404 });
  if (track.lockedTo) {
    return NextResponse.json({ error: `This track is exclusive to ${track.lockedTo} now, so it cannot go anywhere else.` }, { status: 400 });
  }
  if (track.sent.some((s) => s.briefId === briefId)) {
    return NextResponse.json({ error: 'You already sent this track to that request.' }, { status: 400 });
  }

  const { data: brief } = await admin
    .from('briefs')
    .select('id, user_id, brief_type, generated_content')
    .eq('id', briefId)
    .maybeSingle();
  if (!brief || classifyBrief(brief) !== 'catalog') {
    return NextResponse.json({ error: 'Tracks from My music go to catalog requests only.' }, { status: 400 });
  }

  const submissionId = crypto.randomUUID();
  const fileName = track.storagePath.split('/').pop() ?? 'track.mp3';
  const { error: copyError } = await admin.storage.from(SUBMISSION_BUCKET).copy(track.storagePath, `${submissionId}/${fileName}`);
  if (copyError) {
    console.error('Copying library track failed', copyError);
    return NextResponse.json({ error: 'Could not send the track. Try again.' }, { status: 500 });
  }

  const { error: dbError } = await admin
    .from('submissions')
    .insert({ id: submissionId, user_id: user.id, brief_id: briefId, status: 'received' });
  if (dbError) {
    await admin.storage.from(SUBMISSION_BUCKET).remove([`${submissionId}/${fileName}`]);
    return NextResponse.json({ error: 'Could not record the submission. Try again.' }, { status: 500 });
  }

  // Re-read so a second tab's change to the library is not lost.
  const library = await readLibrary(admin, user.id);
  try {
    await writeLibrary(
      admin,
      user.id,
      library.map((t) => (t.id === trackId ? { ...t, sent: [...t.sent, { submissionId, briefId, at: new Date().toISOString() }] } : t)),
    );
  } catch (error) {
    console.error('Recording library send failed', error);
  }

  if (user.email) {
    const to = user.email;
    const projectName = (brief.generated_content as { codename?: string } | null)?.codename ?? 'your request';
    const send = () => sendSubmissionReceivedEmail({ to, projectName });
    try {
      after(send);
    } catch {
      void send();
    }
  }

  revalidatePath('/dashboard');
  revalidatePath(`/tracks/${trackId}`);
  revalidatePath(`/briefs/${briefId}`);
  revalidatePath('/admin');
  return NextResponse.json({ success: true, submissionId });
}
