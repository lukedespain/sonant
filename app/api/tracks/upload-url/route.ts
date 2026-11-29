import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MAX_AUDIO_BYTES, SUBMISSION_BUCKET, contentTypeFor, detectAudioKind, tooLargeMessage, toStorageStem } from '@/lib/audio-upload';
import { libraryPrefix, readLibrary } from '@/lib/tracks';

const LIBRARY_MAX = 200;

/**
 * Step one of adding a track to My music: check the file and hand back a
 * signed URL the browser uploads to directly. Step two is POST /api/tracks.
 */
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
  const fileName = typeof body.fileName === 'string' ? body.fileName : '';
  const fileSize = typeof body.fileSize === 'number' ? body.fileSize : 0;
  const contentType = typeof body.contentType === 'string' ? body.contentType : null;
  const title = typeof body.title === 'string' ? body.title.trim() : '';

  const kind = detectAudioKind(fileName, contentType);
  if (!kind) return NextResponse.json({ error: 'Tracks need to be MP3 or WAV.' }, { status: 400 });
  if (fileSize <= 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
  if (fileSize > MAX_AUDIO_BYTES) return NextResponse.json({ error: tooLargeMessage(fileSize, 'MP3 or WAV') }, { status: 400 });

  const admin = createAdminClient();
  if ((await readLibrary(admin, user.id)).length >= LIBRARY_MAX) {
    return NextResponse.json({ error: `My music holds ${LIBRARY_MAX} tracks. Delete one to add another.` }, { status: 400 });
  }

  const trackId = crypto.randomUUID();
  const storagePath = `${libraryPrefix(user.id, trackId)}/${toStorageStem(title || fileName)}.${kind}`;
  const { data: signed, error } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUploadUrl(storagePath);
  if (error || !signed) return NextResponse.json({ error: error?.message ?? 'Could not start the upload.' }, { status: 500 });

  return NextResponse.json({ trackId, storagePath, signedUrl: signed.signedUrl, contentType: contentTypeFor(kind) });
}
