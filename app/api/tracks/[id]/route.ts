import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { cleanTrackDetails, readLibrary, writeLibrary } from '@/lib/tracks';

async function owner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Edit a track's title, tags, or notes. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await owner();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const details = cleanTrackDetails((await req.json().catch(() => ({}))) as Record<string, unknown>);
  if (!details.title) return NextResponse.json({ error: 'Give the track a title.' }, { status: 400 });

  const admin = createAdminClient();
  const library = await readLibrary(admin, user.id);
  if (!library.some((t) => t.id === id)) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });
  await writeLibrary(admin, user.id, library.map((t) => (t.id === id ? { ...t, ...details } : t)));
  revalidatePath(`/tracks/${id}`);
  revalidatePath('/dashboard');
  return NextResponse.json({ success: true });
}

/** Remove a track from My music. Anything already submitted keeps its own copy. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await owner();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const admin = createAdminClient();
  const library = await readLibrary(admin, user.id);
  const track = library.find((t) => t.id === id);
  if (!track) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });
  await admin.storage.from(SUBMISSION_BUCKET).remove([track.storagePath]);
  await writeLibrary(admin, user.id, library.filter((t) => t.id !== id));
  revalidatePath('/dashboard');
  return NextResponse.json({ success: true });
}
