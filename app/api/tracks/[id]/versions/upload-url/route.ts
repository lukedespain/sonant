import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MAX_AUDIO_BYTES, SUBMISSION_BUCKET, contentTypeFor, detectAudioKind, tooLargeMessage, toStorageStem } from '@/lib/audio-upload';
import { libraryPrefix, loadLibrary, versionProblem } from '@/lib/tracks';
import { currentVersion } from '@/lib/track-versions';

/**
 * Step one of a new version of a track in My music: check the file and hand
 * back a signed URL. Step two is POST /api/tracks/[id]/versions.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to upload a version.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const fileSize = typeof body.fileSize === 'number' ? body.fileSize : 0;
  const kind = detectAudioKind(typeof body.fileName === 'string' ? body.fileName : '', typeof body.contentType === 'string' ? body.contentType : null);
  if (!kind) return NextResponse.json({ error: 'Tracks need to be MP3 or WAV.' }, { status: 400 });
  if (fileSize <= 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
  if (fileSize > MAX_AUDIO_BYTES) return NextResponse.json({ error: tooLargeMessage(fileSize, 'MP3 or WAV') }, { status: 400 });

  const admin = createAdminClient();
  const track = (await loadLibrary(admin, user.id)).find((t) => t.id === id);
  if (!track) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });
  const problem = versionProblem(track);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  // Its own folder per upload, and the number in the name so downloads tell the versions apart.
  const n = currentVersion(track) + 1;
  const storagePath = `${libraryPrefix(user.id, id)}/${crypto.randomUUID()}/${toStorageStem(track.title)} v${n}.${kind}`;
  const { data: signed, error } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUploadUrl(storagePath);
  if (error || !signed) return NextResponse.json({ error: error?.message ?? 'Could not start the upload.' }, { status: 500 });
  return NextResponse.json({ storagePath, signedUrl: signed.signedUrl, contentType: contentTypeFor(kind) });
}
