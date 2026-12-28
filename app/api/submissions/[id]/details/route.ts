import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET, toStorageStem } from '@/lib/audio-upload';
import { readHandoffs, validateStemsUrl } from '@/lib/handoff';
import { catalogPartnerById } from '@/lib/partners';
import { composerChangedFiles, managedBy } from '@/lib/signed-files';
import { submissionFileName } from '@/lib/submission-files';
import { cleanFileNote } from '@/lib/track-files';
import { cleanSoundFields, readSubmissionDetails, writeSubmissionDetails } from '@/lib/submission-details';

/**
 * A composer edits a track they sent straight to a request: its title (the
 * file name everyone sees and downloads), its sound, and its stems. Once it
 * is signed to an exclusive house, only the files link can still change.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const admin = createAdminClient();
  const { data: sub } = await admin.from('submissions').select('id, user_id').eq('id', id).maybeSingle();
  if (!sub || sub.user_id !== user.id) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { data: fresh } = await admin.auth.admin.getUserById(user.id);
  const handoffs = readHandoffs(fresh?.user?.app_metadata);
  const sound = cleanSoundFields(body);
  if ('title' in body || Object.keys(sound).length > 0) {
    const house = await managedBy(admin, handoffs, [id]);
    if (house) return NextResponse.json({ error: `${house} manages this track now. Ask them if something needs changing.` }, { status: 403 });
  }

  const saved = (await readSubmissionDetails(admin, id)) ?? {};
  const nextDetails = { ...saved, ...sound };

  if ('title' in body) {
    const raw = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : '';
    if (!raw) return NextResponse.json({ error: 'Give the track a title.' }, { status: 400 });
    const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(id, { limit: 20 });
    const file = (objects ?? []).find((o) => o.name && !o.name.endsWith('/'));
    if (!file) return NextResponse.json({ error: 'This track has no file on Sonant to rename.' }, { status: 400 });
    const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
    const next = `${toStorageStem(raw)}${ext}`;
    if (next !== file.name) {
      const { error } = await admin.storage.from(SUBMISSION_BUCKET).move(`${id}/${file.name}`, `${id}/${next}`);
      if (error) return NextResponse.json({ error: 'Could not rename the track. Try another title.' }, { status: 500 });
    }
  }

  if ('stemsUrl' in body || 'noStems' in body) {
    const noStems = body.noStems === true;
    const stemsUrl = noStems ? '' : typeof body.stemsUrl === 'string' ? body.stemsUrl.trim().slice(0, 500) : '';
    if (stemsUrl) {
      const problem = validateStemsUrl(stemsUrl);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
    if (handoffs[id]?.agreedAt) {
      // Signed on: the hand-off is what the house reads, so change it there.
      const before = handoffs[id].stemsUrl ?? null;
      if (before && !stemsUrl) {
        return NextResponse.json({ error: 'The house is using these files. Paste a new link to replace them.' }, { status: 400 });
      }
      handoffs[id] = { ...handoffs[id], stemsUrl: stemsUrl || undefined, noStems };
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...fresh?.user?.app_metadata, handoffs },
      });
      if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
      if (stemsUrl && stemsUrl !== before) {
        const houseName = catalogPartnerById(handoffs[id].catalogId)?.name ?? 'Sonant';
        const trackTitle = (await submissionFileName(admin, id))?.replace(/\.[^/.]+$/, '') || 'Untitled track';
        const alert = await composerChangedFiles(admin, {
          userId: user.id,
          composerEmail: user.email ?? null,
          trackTitle,
          note: cleanFileNote(body.filesNote),
          changes: [{ submissionId: id, houseName, from: before, to: stemsUrl }],
        });
        after(alert);
      }
    } else {
      nextDetails.stemsUrl = stemsUrl || undefined;
      nextDetails.noStems = noStems;
    }
  }

  try {
    await writeSubmissionDetails(admin, id, nextDetails);
  } catch {
    return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }

  revalidatePath('/dashboard');
  revalidatePath('/admin');
  return NextResponse.json({ success: true });
}
