import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { houseBySlug } from '@/lib/houses';
import {
  AGREEMENTS_BUCKET,
  houseNdaPrefix,
  ndaFileExists,
  ndaFilePath,
  ndaUploadError,
  writeHouseNda,
} from '@/lib/nda';

/**
 * The NDA a house asks composers to sign before its client projects open.
 * { action: 'upload-url', fileName, fileSize } then { action: 'save', mode, path?, fileName? }.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const house = houseBySlug(slug);
  if (!house || house.join === 'everyone') return NextResponse.json({ error: 'House not found.' }, { status: 404 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user) && staffHouseFor(user)?.slug !== house.slug) {
    return NextResponse.json({ error: 'Only the team at this house can change this.' }, { status: 403 });
  }

  const admin = createAdminClient();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const prefix = houseNdaPrefix(house.slug);

  if (body.action === 'upload-url') {
    const problem = ndaUploadError(body.fileName, body.fileSize);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    const path = ndaFilePath(prefix, body.fileName as string);
    const { data, error } = await admin.storage.from(AGREEMENTS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: 'Could not start the upload.' }, { status: 500 });
    return NextResponse.json({ path, signedUrl: data.signedUrl });
  }

  if (body.action === 'save') {
    const mode = body.mode;
    const updatedAt = new Date().toISOString();
    if (mode === 'standard' || mode === 'off') {
      await writeHouseNda(admin, house.slug, { mode, updatedAt });
    } else if (mode === 'custom') {
      if (!(await ndaFileExists(admin, body.path, prefix))) return NextResponse.json({ error: 'That upload did not finish. Try again.' }, { status: 400 });
      const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 120) : 'NDA.pdf';
      await writeHouseNda(admin, house.slug, { mode, path: body.path as string, fileName, updatedAt });
    } else {
      return NextResponse.json({ error: 'Pick an option.' }, { status: 400 });
    }
    revalidatePath('/projects', 'layout');
    revalidatePath('/admin');
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
