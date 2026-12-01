import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canManageSubmission } from '@/lib/house-staff';
import { cleanCatalogUrl, readCatalogLink, writeCatalogLink } from '@/lib/catalog-links';
import { addNotification } from '@/lib/notifications';
import { sendCatalogLinkEmail } from '@/lib/email';
import { houseForBrief } from '@/lib/houses';
import { submissionFileName } from '@/lib/submission-files';
import { siteUrl } from '@/lib/site-url';

/**
 * The house adds (or clears) the public link to an accepted track in its own
 * catalog. The first time, the composer gets an alert and an email.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const admin = createAdminClient();
  if (!(await canManageSubmission(admin, user, id))) return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { url?: unknown };
  const clearing = typeof body.url === 'string' && !body.url.trim();
  const url = cleanCatalogUrl(body.url);
  if (!url && !clearing) return NextResponse.json({ error: 'That does not look like a web address.' }, { status: 400 });

  const { data: sub } = await admin.from('submissions').select('id, user_id, brief_id, status').eq('id', id).maybeSingle();
  const row = sub as { id: string; user_id: string; brief_id: string; status: string } | null;
  if (!row) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  if (row.status !== 'accepted') return NextResponse.json({ error: 'Add a catalog link once the track is accepted.' }, { status: 400 });

  const before = await readCatalogLink(admin, id);
  try {
    await writeCatalogLink(admin, id, url);
  } catch (error) {
    console.error('Catalog link save failed', error);
    return NextResponse.json({ error: 'Could not save the link.' }, { status: 500 });
  }

  // Tell the composer the first time it goes up, not on every edit.
  if (url && !before) {
    const [{ data: brief }, { data: owner }, fileName] = await Promise.all([
      admin.from('briefs').select('generated_content').eq('id', row.brief_id).maybeSingle(),
      admin.auth.admin.getUserById(row.user_id),
      submissionFileName(admin, id),
    ]);
    const house = houseForBrief((brief as { generated_content?: unknown } | null)?.generated_content, 'catalog').name;
    const trackTitle = fileName ? fileName.replace(/\.[^/.]+$/, '') : 'Your track';
    try {
      await addNotification(admin, row.user_id, {
        type: 'catalog_link',
        title: `${trackTitle} is in the ${house} catalog`,
        body: 'Hear it where brands and agencies will.',
        href: `/dashboard#submission-${id}`,
      });
      if (owner.user?.email) {
        await sendCatalogLinkEmail({ to: owner.user.email, trackTitle, houseName: house, catalogUrl: url, trackUrl: `${siteUrl()}/dashboard#submission-${id}` });
      }
    } catch (error) {
      console.error('Catalog link alert failed', error);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  return NextResponse.json({ success: true, url });
}
