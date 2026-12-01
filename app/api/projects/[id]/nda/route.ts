import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  AGREEMENTS_BUCKET,
  ndaFileExists,
  ndaFilePath,
  ndaUploadError,
  projectNdaPrefix,
  readSignatures,
  recordSignature,
  requiredNda,
  signatureFor,
  signerTrace,
} from '@/lib/nda';
import { loadProjectContext } from '../_shared';

/**
 * NDAs on one client project.
 * Composers: { action: 'sign', name, agree }.
 * The house: { action: 'upload-url' | 'attach' | 'remove' } to use the client's own NDA for this project.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadProjectContext(id);
  if (!ctx.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!ctx.project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = body.action;

  if (action === 'sign') {
    if (!ctx.invited) return NextResponse.json({ error: 'This project is not open to you.' }, { status: 403 });
    const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (name.length < 3 || !name.includes(' ')) return NextResponse.json({ error: 'Type your full name: first and last.' }, { status: 400 });
    if (body.agree !== true) return NextResponse.json({ error: 'Tick the box to agree.' }, { status: 400 });
    const doc = await requiredNda(ctx.admin, id, ctx.content);
    if (!doc) return NextResponse.json({ ok: true });
    if (signatureFor(await readSignatures(ctx.admin, ctx.user.id), doc)) return NextResponse.json({ ok: true });
    await recordSignature(ctx.admin, ctx.user.id, doc, {
      name,
      signedAt: new Date().toISOString(),
      version: doc.version,
      fileName: doc.fileName,
      ...signerTrace(req),
    });
    revalidatePath(`/projects/${id}`);
    revalidatePath('/projects');
    return NextResponse.json({ ok: true });
  }

  if (!ctx.isAdmin) return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
  const prefix = projectNdaPrefix(id);

  if (action === 'upload-url') {
    const problem = ndaUploadError(body.fileName, body.fileSize);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    const path = ndaFilePath(prefix, body.fileName as string);
    const { data, error } = await ctx.admin.storage.from(AGREEMENTS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: 'Could not start the upload.' }, { status: 500 });
    return NextResponse.json({ path, signedUrl: data.signedUrl });
  }

  if (action === 'attach' || action === 'remove') {
    let nda: Record<string, unknown> | null = null;
    if (action === 'attach') {
      if (!(await ndaFileExists(ctx.admin, body.path, prefix))) return NextResponse.json({ error: 'That upload did not finish. Try again.' }, { status: 400 });
      const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 120) : 'NDA.pdf';
      nda = { path: body.path as string, fileName, uploadedAt: new Date().toISOString() };
    }
    const { error } = await ctx.admin
      .from('briefs')
      .update({ generated_content: { ...ctx.content, nda } })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'Could not save that.' }, { status: 500 });
    revalidatePath(`/projects/${id}`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
