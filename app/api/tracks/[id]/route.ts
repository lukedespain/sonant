import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { temporaryLinkProblem } from '@/lib/files-link';
import { checkWrittenTo, cleanTrackDetails, readLibrary, writeLibrary, type LibraryTrack } from '@/lib/tracks';
import { readHandoffs } from '@/lib/handoff';
import { catalogPartnerById } from '@/lib/partners';
import { composerChangedFiles, managedBy } from '@/lib/signed-files';
import { cleanFileNote } from '@/lib/track-files';
import { versionsOf } from '@/lib/track-versions';

/** What a house runs once a track is signed to it on exclusive terms. */
const HOUSE_FIELDS = ['title', 'genres', 'moods', 'vocals', 'notes', 'bpm', 'key'];

async function owner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Change a track's details. Only the fields sent are changed. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await owner();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const clean = cleanTrackDetails(body);

  const admin = createAdminClient();
  const library = await readLibrary(admin, user.id);
  const track = library.find((t) => t.id === id);
  if (!track) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });

  const { data: fresh } = await admin.auth.admin.getUserById(user.id);
  const handoffs = readHandoffs(fresh?.user?.app_metadata);
  const sentIds = track.sent.map((s) => s.submissionId);
  const signed = sentIds.filter((sid) => handoffs[sid]?.agreedAt);
  if (HOUSE_FIELDS.some((f) => f in body)) {
    const house = await managedBy(admin, handoffs, sentIds);
    if (house) return NextResponse.json({ error: `${house} manages this track now. Ask them if something needs changing.` }, { status: 403 });
  }
  const changesFiles = 'stemsUrl' in body || 'noStems' in body;
  if (changesFiles && !clean.stemsUrl && signed.some((sid) => handoffs[sid].stemsUrl)) {
    return NextResponse.json({ error: 'The house is using these files. Paste a new link to replace them.' }, { status: 400 });
  }

  const next: LibraryTrack = { ...track };
  if ('title' in body) {
    if (!clean.title) return NextResponse.json({ error: 'Give the track a title.' }, { status: 400 });
    next.title = clean.title;
  }
  if ('genres' in body) next.genres = clean.genres;
  if ('moods' in body) next.moods = clean.moods;
  if ('vocals' in body) next.vocals = clean.vocals;
  if ('notes' in body) next.notes = clean.notes;
  if ('bpm' in body) next.bpm = clean.bpm;
  if ('key' in body) next.key = clean.key;
  if ('scout' in body) next.scout = clean.scout;
  if ('rights' in body) next.rights = clean.rights;
  if ('stemsUrl' in body) {
    if (typeof body.stemsUrl === 'string' && body.stemsUrl.trim() && !clean.stemsUrl) {
      return NextResponse.json({ error: 'Paste a full link, starting with https://' }, { status: 400 });
    }
    const linkProblem = temporaryLinkProblem(clean.stemsUrl);
    if (linkProblem) return NextResponse.json({ error: linkProblem }, { status: 400 });
    next.stemsUrl = clean.stemsUrl;
    if (clean.stemsUrl) next.noStems = false;
  }
  if ('noStems' in body) {
    next.noStems = clean.noStems;
    if (clean.noStems) next.stemsUrl = '';
  }
  if ('writtenTo' in body) {
    next.writtenTo = await checkWrittenTo(admin, clean.writtenTo);
    if (clean.writtenTo && !next.writtenTo) return NextResponse.json({ error: 'That brief link did not work.' }, { status: 400 });
  }

  await writeLibrary(admin, user.id, library.map((t) => (t.id === id ? next : t)));

  // Signed hand-offs keep their own copy of the stems, which the house reads. Keep it in step.
  if (changesFiles && signed.length) {
    const to = next.stemsUrl || '';
    const changes = signed
      .filter((sid) => to && to !== handoffs[sid].stemsUrl)
      .map((sid) => ({
        submissionId: sid,
        houseName: catalogPartnerById(handoffs[sid].catalogId)?.name ?? 'Sonant',
        from: handoffs[sid].stemsUrl ?? null,
        to,
      }));
    for (const sid of signed) handoffs[sid] = { ...handoffs[sid], stemsUrl: to || undefined, noStems: !!next.noStems };
    const { error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...fresh?.user?.app_metadata, handoffs } });
    if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
    if (changes.length) {
      const alert = await composerChangedFiles(admin, {
        userId: user.id,
        composerEmail: user.email ?? null,
        trackTitle: next.title,
        note: cleanFileNote(body.filesNote),
        changes,
      });
      after(alert);
    }
  }
  revalidatePath(`/tracks/${id}`);
  revalidatePath('/dashboard');
  revalidatePath('/admin');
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
  await admin.storage.from(SUBMISSION_BUCKET).remove(versionsOf(track).map((v) => v.storagePath));
  await writeLibrary(admin, user.id, library.filter((t) => t.id !== id));
  revalidatePath('/dashboard');
  return NextResponse.json({ success: true });
}
