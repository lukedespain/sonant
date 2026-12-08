import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { sendProjectUploadEmail } from '@/lib/email';
import { ndaBlocks } from '@/lib/nda';
import { isBriefClosed } from '@/lib/brief-status';
import { houseForBrief } from '@/lib/houses';
import { addProjectVersionFromTrack, deleteProjectVersion } from '@/lib/tracks';
import { displayName, loadProjectContext } from '../_shared';

/**
 * Add a version to a client project from a track in My music: the cut the
 * composer just uploaded through /api/submissions/upload-url, or the track as it is.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadProjectContext(id);
  if (!ctx.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!ctx.project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  if (!ctx.invited) return NextResponse.json({ error: 'This project is not open to you.' }, { status: 403 });
  if (await ndaBlocks(ctx.admin, ctx.user.id, id, ctx.content)) {
    return NextResponse.json({ error: 'Sign the NDA on the project page first.' }, { status: 403 });
  }
  if (isBriefClosed(ctx.content)) return NextResponse.json({ error: 'This project is closed.' }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const trackId = typeof body.trackId === 'string' ? body.trackId : '';
  if (!trackId) return NextResponse.json({ error: 'Pick a track first.' }, { status: 400 });
  const cut =
    typeof body.submissionId === 'string' && typeof body.storagePath === 'string'
      ? { submissionId: body.submissionId, storagePath: body.storagePath }
      : undefined;

  const result = await addProjectVersionFromTrack(ctx.admin, {
    userId: ctx.user.id,
    trackId,
    projectId: id,
    houseSlug: houseForBrief(ctx.content, 'client').slug,
    laybackUrl: typeof body.laybackUrl === 'string' ? body.laybackUrl.slice(0, 500) : '',
    cut,
  });
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });

  const userId = ctx.user.id;
  after(async () => {
    const me = await displayName(ctx.admin, userId);
    await sendProjectUploadEmail({
      composerName: me.name,
      projectName: ctx.name,
      projectUrl: `${ctx.url}?composer=${userId}`,
      trackName: `${result.fileName.replace(/\.[^/.]+$/, '')} (from ${result.track.title})`,
    });
  });

  revalidatePath(`/projects/${id}`);
  revalidatePath('/dashboard');
  revalidatePath(`/tracks/${trackId}`);
  return NextResponse.json({ success: true, submissionId: result.submissionId });
}

/** A composer deletes their own demo, as long as the house has not sent it to the client yet. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadProjectContext(id);
  if (!ctx.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!ctx.project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const submissionId = typeof body.submissionId === 'string' ? body.submissionId : '';
  if (!submissionId) return NextResponse.json({ error: 'Pick a demo.' }, { status: 400 });

  const result = await deleteProjectVersion(ctx.admin, { userId: ctx.user.id, projectId: id, submissionId });
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status });

  revalidatePath(`/projects/${id}`);
  revalidatePath('/dashboard');
  return NextResponse.json({ success: true });
}
