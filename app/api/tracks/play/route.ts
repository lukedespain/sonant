import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { readLibrary, trackAudioUrl } from '@/lib/tracks';
import { submissionFileName } from '@/lib/submission-files';

/**
 * A short-lived link to play one of your own tracks: a track in My music
 * (?track=) or a version you sent (?submission=). Only your own.
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to play this.' }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const admin = createAdminClient();

  const trackId = params.get('track');
  if (trackId) {
    const track = (await readLibrary(admin, user.id)).find((t) => t.id === trackId);
    const url = track ? await trackAudioUrl(admin, track) : null;
    return url ? NextResponse.json({ url }) : NextResponse.json({ error: 'That track was not found.' }, { status: 404 });
  }

  const submissionId = params.get('submission');
  if (submissionId) {
    const { data } = await admin.from('submissions').select('id, user_id').eq('id', submissionId).maybeSingle();
    if (!data || (data as { user_id: string }).user_id !== user.id) {
      return NextResponse.json({ error: 'That track was not found.' }, { status: 404 });
    }
    const name = await submissionFileName(admin, submissionId);
    if (!name) return NextResponse.json({ error: 'This one was delivered through DISCO, so there is no file here to play.' }, { status: 404 });
    const { data: signed } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(`${submissionId}/${name}`, 60 * 60 * 6);
    return signed?.signedUrl ? NextResponse.json({ url: signed.signedUrl }) : NextResponse.json({ error: 'Could not load the track.' }, { status: 500 });
  }

  return NextResponse.json({ error: 'Nothing to play.' }, { status: 400 });
}
