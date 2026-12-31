import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { MAX_AUDIO_BYTES, SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { readRights, validateRights } from '@/lib/handoff';
import { addTrackVersion, libraryPrefix, sendLibraryTrack } from '@/lib/tracks';
import { cleanVersionNote } from '@/lib/track-versions';
import { emailTrackSent } from '@/lib/track-send-emails';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Step two of a new version: confirm the audio landed, make it the track's
 * current version, and send it to the briefs the composer ticked.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in to upload a version.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const storagePath = typeof body.storagePath === 'string' ? body.storagePath : '';
  const prefix = `${libraryPrefix(user.id, id)}/`;
  const [folder, name, ...rest] = storagePath.slice(prefix.length).split('/');
  if (!UUID.test(id) || !storagePath.startsWith(prefix) || storagePath.includes('..') || !UUID.test(folder) || !name || rest.length) {
    return NextResponse.json({ error: 'Unexpected upload location.' }, { status: 400 });
  }
  const briefIds = Array.isArray(body.briefIds) ? [...new Set(body.briefIds.filter((b): b is string => typeof b === 'string' && UUID.test(b)))].slice(0, 20) : [];

  const admin = createAdminClient();
  const { data: listed } = await admin.storage.from(SUBMISSION_BUCKET).list(`${prefix}${folder}`, { limit: 5 });
  const object = listed?.find((o) => o.name === name);
  const size = (object?.metadata as { size?: number } | null)?.size ?? 0;
  if (!object || size <= 0 || size > MAX_AUDIO_BYTES) {
    if (object) await admin.storage.from(SUBMISSION_BUCKET).remove([storagePath]);
    return NextResponse.json({ error: 'We never received the audio. Please try the upload again.', uploadGone: true }, { status: 400 });
  }

  let added: Awaited<ReturnType<typeof addTrackVersion>>;
  try {
    added = await addTrackVersion(admin, { userId: user.id, trackId: id, storagePath, note: cleanVersionNote(body.note) });
  } catch (error) {
    console.error('Saving a track version failed', error);
    added = { error: 'Could not save the version. Try again.' };
  }
  if ('error' in added) {
    await admin.storage.from(SUBMISSION_BUCKET).remove([storagePath]);
    return NextResponse.json({ error: added.error }, { status: 400 });
  }

  // A repeat of a request that already went through: the version is saved and sent.
  if (added.already) return NextResponse.json({ success: true, version: added.version, sendError: null });

  // One at a time: each send updates the same list of tracks.
  let sendError: string | null = null;
  if (briefIds.length && !isSiteAdmin(user) && validateRights(readRights(user.user_metadata)) !== null) {
    sendError = 'Finish your profile first: your PRO and IPI.';
  } else {
    for (const briefId of briefIds) {
      const result = await sendLibraryTrack(admin, { userId: user.id, trackId: id, briefId, status: 'received' });
      if ('error' in result) sendError = result.error;
      else emailTrackSent(admin, user, result);
      revalidatePath(`/briefs/${briefId}`);
    }
  }

  revalidatePath('/dashboard');
  revalidatePath(`/tracks/${id}`);
  revalidatePath('/admin');
  return NextResponse.json({ success: true, version: added.version, sendError });
}
