import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { setOpenCatalog } from '@/lib/open-catalog';

/** Turn a house's open catalog on or off. Sonant admins only. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { partnerId?: unknown; open?: unknown };
  if (typeof body.partnerId !== 'string' || typeof body.open !== 'boolean') {
    return NextResponse.json({ error: 'Pick a house.' }, { status: 400 });
  }
  const result = await setOpenCatalog(createAdminClient(), body.partnerId, body.open);
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });
  revalidatePath('/admin');
  return NextResponse.json({ success: true });
}
