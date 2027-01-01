import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MAX_AUDIO_BYTES, SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { temporaryLinkProblem } from '@/lib/files-link';
import { checkWrittenTo, cleanTrackDetails, libraryPrefix, readLibrary, writeLibrary } from '@/lib/tracks';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Step two of adding a track: confirm the audio landed and save its details. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to upload a track.' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });
  }
  const trackId = typeof body.trackId === 'string' ? body.trackId : '';
  const storagePath = typeof body.storagePath === 'string' ? body.storagePath : '';
  const prefix = libraryPrefix(user.id, trackId);
  if (!UUID.test(trackId) || !storagePath.startsWith(`${prefix}/`) || storagePath.includes('..')) {
    return NextResponse.json({ error: 'Unexpected upload location.' }, { status: 400 });
  }
  const details = cleanTrackDetails(body);
  if (!details.title) return NextResponse.json({ error: 'Give the track a title.' }, { status: 400 });
  const linkProblem = temporaryLinkProblem(details.stemsUrl);
  if (linkProblem) return NextResponse.json({ error: linkProblem }, { status: 400 });

  const admin = createAdminClient();
  const library = await readLibrary(admin, user.id);
  if (library.some((t) => t.id === trackId)) return NextResponse.json({ success: true, trackId });

  const objectName = storagePath.slice(prefix.length + 1);
  const { data: listed } = await admin.storage.from(SUBMISSION_BUCKET).list(prefix, { limit: 20 });
  const object = listed?.find((o) => o.name === objectName);
  const size = (object?.metadata as { size?: number } | null)?.size ?? 0;
  if (!object || size <= 0 || size > MAX_AUDIO_BYTES) {
    if (object) await admin.storage.from(SUBMISSION_BUCKET).remove([storagePath]);
    return NextResponse.json({ error: 'We never received the audio. Please try the upload again.', uploadGone: true }, { status: 400 });
  }

  try {
    await writeLibrary(admin, user.id, [
      {
        id: trackId,
        storagePath,
        ...details,
        writtenTo: await checkWrittenTo(admin, details.writtenTo),
        createdAt: new Date().toISOString(),
        sent: [],
      },
      ...library,
    ]);
  } catch (error) {
    console.error('Saving library track failed', error);
    return NextResponse.json({ error: 'Could not save the track. Try again.' }, { status: 500 });
  }

  revalidatePath('/dashboard');
  return NextResponse.json({ success: true, trackId });
}
