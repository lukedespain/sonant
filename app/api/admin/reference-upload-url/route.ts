import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { MAX_AUDIO_BYTES, SUBMISSION_BUCKET, contentTypeFor, detectAudioKind, tooLargeMessage, toStorageStem } from '@/lib/audio-upload';
import { REFERENCE_PREFIX } from '@/lib/request-form';

/**
 * A reference track for a catalog request: check the file and hand back a
 * signed URL the browser uploads to directly. The form then saves the path.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isSiteAdmin(user) && !staffHouseFor(user)) return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });
  }
  const fileName = typeof body.fileName === 'string' ? body.fileName : '';
  const fileSize = typeof body.fileSize === 'number' ? body.fileSize : 0;
  const contentType = typeof body.contentType === 'string' ? body.contentType : null;

  const kind = detectAudioKind(fileName, contentType);
  if (!kind) return NextResponse.json({ error: 'Reference files need to be MP3 or WAV.' }, { status: 400 });
  if (fileSize <= 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
  if (fileSize > MAX_AUDIO_BYTES) return NextResponse.json({ error: tooLargeMessage(fileSize, 'MP3 or WAV') }, { status: 400 });

  const storagePath = `${REFERENCE_PREFIX}/${crypto.randomUUID()}/${toStorageStem(fileName.replace(/\.(mp3|wav)$/i, ''), 'reference')}.${kind}`;
  const { data: signed, error } = await createAdminClient().storage.from(SUBMISSION_BUCKET).createSignedUploadUrl(storagePath);
  if (error || !signed) return NextResponse.json({ error: error?.message ?? 'Could not start the upload.' }, { status: 500 });

  return NextResponse.json({ storagePath, signedUrl: signed.signedUrl, contentType: contentTypeFor(kind) });
}
