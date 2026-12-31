import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canManageSubmission, staffHouseFor } from '@/lib/house-staff';
import { isSiteAdmin } from '@/lib/admin';
import { addFileChange, cleanFileNote } from '@/lib/track-files';
import { SUBMISSION_BUCKET, toStorageStem } from '@/lib/audio-upload';
import { readHandoffs, validateStemsUrl } from '@/lib/handoff';
import { cleanSoundFields, readSubmissionDetails, writeSubmissionDetails } from '@/lib/submission-details';
import { readLibrary, writeLibrary, TITLE_MAX } from '@/lib/tracks';
import { tagProblem, withTrackTags } from '@/lib/track-tags';
import { readSplits, writeSplits } from '@/lib/splits';

/**
 * A house edits an accepted track's DNA: title, sound, tempo, key, notes,
 * and stems. Once a house accepts a track it runs these, so the change goes
 * to the track itself and the composer sees the same thing in My music.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const admin = createAdminClient();
  if (!(await canManageSubmission(admin, user, id))) return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
  const { data: sub } = await admin.from('submissions').select('id, user_id, status').eq('id', id).maybeSingle();
  if (!sub) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });
  if (sub.status !== 'accepted') return NextResponse.json({ error: 'Accept the track before changing its details.' }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const sound = cleanSoundFields(body);

  let title: string | null = null;
  if ('title' in body) {
    title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) : '';
    if (!title) return NextResponse.json({ error: 'Give the track a title.' }, { status: 400 });
  }

  let stems: { stemsUrl: string; noStems: boolean } | null = null;
  if ('stemsUrl' in body || 'noStems' in body) {
    const noStems = body.noStems === true;
    const stemsUrl = noStems ? '' : typeof body.stemsUrl === 'string' ? body.stemsUrl.trim().slice(0, 500) : '';
    if (stemsUrl) {
      const problem = validateStemsUrl(stemsUrl);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
    stems = { stemsUrl, noStems };
  }

  const library = await readLibrary(admin, sub.user_id);
  const track = library.find((t) => t.sent.some((s) => s.submissionId === id));
  const { data: fresh } = await admin.auth.admin.getUserById(sub.user_id);
  if (!fresh?.user) return NextResponse.json({ error: 'Composer not found.' }, { status: 404 });
  let appMetadata = fresh.user.app_metadata ?? {};

  if (track) {
    // A track from My music: change it there, so every send of it agrees.
    const next = { ...track, ...sound };
    if (title && title !== track.title) {
      next.title = title;
      // Rename the audio too, so the file a house downloads carries the new name.
      const oldName = track.storagePath.split('/').pop() ?? '';
      const ext = oldName.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
      const newName = `${toStorageStem(title)}${ext}`;
      if (oldName && newName !== oldName) {
        const newPath = `${track.storagePath.slice(0, -oldName.length)}${newName}`;
        const { error } = await admin.storage.from(SUBMISSION_BUCKET).move(track.storagePath, newPath);
        if (error) return NextResponse.json({ error: 'Could not rename the track. Try another title.' }, { status: 500 });
        next.storagePath = newPath;
        if (next.versions) next.versions = next.versions.map((v) => (v.storagePath === track.storagePath ? { ...v, storagePath: newPath } : v));
        // Each send keeps its own copy. Rename the ones that are still this file, not a later edit.
        for (const s of track.sent) {
          const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(s.submissionId, { limit: 20 });
          if ((objects ?? []).some((o) => o.name === oldName)) {
            const { error: moveError } = await admin.storage.from(SUBMISSION_BUCKET).move(`${s.submissionId}/${oldName}`, `${s.submissionId}/${newName}`);
            if (moveError) console.error('Could not rename a sent copy:', s.submissionId, moveError);
          }
        }
      }
    }
    if (stems) {
      next.stemsUrl = stems.stemsUrl;
      next.noStems = stems.noStems;
    }
    await writeLibrary(admin, sub.user_id, library.map((t) => (t.id === track.id ? next : t)));
    // Some sends also keep their own copy, which My music can read. Keep it the same.
    const own = await readSubmissionDetails(admin, id);
    if (own) {
      const copy = { ...own, ...sound };
      if (stems) {
        copy.stemsUrl = stems.stemsUrl || undefined;
        copy.noStems = stems.noStems;
      }
      await writeSubmissionDetails(admin, id, copy).catch(() => {});
    }
  } else {
    const saved = (await readSubmissionDetails(admin, id)) ?? {};
    const next = { ...saved, ...sound };
    if (stems) {
      next.stemsUrl = stems.stemsUrl || undefined;
      next.noStems = stems.noStems;
    }
    if (title) {
      // A track sent straight to a request is named by its file.
      const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(id, { limit: 20 });
      const file = (objects ?? []).find((o) => o.name && !o.name.endsWith('/'));
      if (file) {
        const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
        const name = `${toStorageStem(title)}${ext}`;
        if (name !== file.name) {
          const { error } = await admin.storage.from(SUBMISSION_BUCKET).move(`${id}/${file.name}`, `${id}/${name}`);
          if (error) return NextResponse.json({ error: 'Could not rename the track. Try another title.' }, { status: 500 });
        }
      }
    }
    try {
      await writeSubmissionDetails(admin, id, next);
    } catch {
      return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
    }
  }

  // A signed track's split sheet keeps its own copy of the title, which co-writers see.
  if (title) {
    for (const sid of track ? track.sent.map((s) => s.submissionId) : [id]) {
      const splits = await readSplits(admin, sid);
      if (splits && splits.trackTitle !== title) await writeSplits(admin, { ...splits, trackTitle: title }).catch(() => {});
    }
  }

  // The signed hand-off keeps its own copy of the stems; the house tags drive the roster.
  const handoffs = readHandoffs(appMetadata);
  const signedIds = (track ? track.sent.map((s) => s.submissionId) : [id]).filter((sid) => handoffs[sid]?.agreedAt);
  const before = new Map(signedIds.map((sid) => [sid, handoffs[sid].stemsUrl ?? null]));
  if (stems && signedIds.length) {
    for (const sid of signedIds) handoffs[sid] = { ...handoffs[sid], stemsUrl: stems.stemsUrl || undefined, noStems: stems.noStems };
    appMetadata = { ...appMetadata, handoffs };
  }
  const tags = { genres: sound.genres ?? [], moods: sound.moods ?? [] };
  if (sound.genres && sound.moods && !tagProblem(tags)) appMetadata = withTrackTags(appMetadata, id, tags);
  if (appMetadata !== fresh.user.app_metadata) {
    const { error } = await admin.auth.admin.updateUserById(sub.user_id, { app_metadata: appMetadata });
    if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }

  // Keep the earlier files on the track's record.
  if (stems) {
    const name = isSiteAdmin(user) ? 'Sonant' : (staffHouseFor(user)?.name ?? 'The house');
    const to = stems.stemsUrl || null;
    for (const [sid, from] of before) {
      if (from === to) continue;
      await addFileChange(admin, sid, { at: new Date().toISOString(), by: 'house', name, from, to, note: cleanFileNote(body.filesNote) || undefined });
    }
  }

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/music');
  return NextResponse.json({ success: true });
}
