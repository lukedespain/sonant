import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET, toStorageStem } from '@/lib/audio-upload';
import { readHandoffs, validateStemsUrl } from '@/lib/handoff';
import { writeSubmissionStems } from '@/lib/submission-stems';

/**
 * A composer edits a track they sent straight to a request: its title (the
 * file name everyone sees and downloads) and its stems.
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

  const body = (await req.json().catch(() => ({}))) as { title?: unknown; stemsUrl?: unknown; noStems?: unknown };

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
    const { data: fresh } = await admin.auth.admin.getUserById(user.id);
    const handoffs = readHandoffs(fresh?.user?.app_metadata);
    if (handoffs[id]?.agreedAt) {
      // Signed on: the hand-off is what the house reads, so change it there.
      handoffs[id] = { ...handoffs[id], stemsUrl: stemsUrl || undefined, noStems };
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...fresh?.user?.app_metadata, handoffs },
      });
      if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
    } else {
      await writeSubmissionStems(admin, id, { stemsUrl: stemsUrl || undefined, noStems });
    }
  }

  revalidatePath('/dashboard');
  revalidatePath('/admin');
  return NextResponse.json({ success: true });
}
