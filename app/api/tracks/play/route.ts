import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { readLibrary, trackAudioUrl } from '@/lib/tracks';
import { submissionFileName } from '@/lib/submission-files';
import { versionsOf } from '@/lib/track-versions';

/**
 * A short-lived link to play one of your own tracks: a track in My music
 * (?track=, and &version= for an earlier one) or a version you sent (?submission=). Only your own.
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to play this.' }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const admin = createAdminClient();
  // ?download=1 gives a link that saves the file under its own name instead of playing it.
  const download = params.get('download') === '1';
  const sign = async (path: string) => {
    const name = path.split('/').pop() || 'track';
    const { data } = await admin.storage
      .from(SUBMISSION_BUCKET)
      .createSignedUrl(path, 60 * 60 * 6, download ? { download: name } : undefined);
    return data?.signedUrl ?? null;
  };

  const trackId = params.get('track');
  if (trackId) {
    const track = (await readLibrary(admin, user.id)).find((t) => t.id === trackId);
    const wanted = params.get('version');
    const file = track && (wanted ? versionsOf(track).find((v) => String(v.n) === wanted) : track);
    const url = file ? (download ? await sign(file.storagePath) : await trackAudioUrl(admin, file)) : null;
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
    const url = await sign(`${submissionId}/${name}`);
    return url ? NextResponse.json({ url }) : NextResponse.json({ error: 'Could not load the track.' }, { status: 500 });
  }

  return NextResponse.json({ error: 'Nothing to play.' }, { status: 400 });
}
