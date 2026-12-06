import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { canManageSubmission, staffHouseFor } from '@/lib/house-staff';
import { loadReviewItems } from '@/lib/review-items';

/** Everything the track panel shows for one submitted track. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const siteAdmin = isSiteAdmin(user);
  const staffHouse = siteAdmin ? null : staffHouseFor(user);
  if (!siteAdmin && !staffHouse) return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });

  const admin = createAdminClient();
  if (!(await canManageSubmission(admin, user, id))) return NextResponse.json({ error: 'Not authorized.' }, { status: 403 });
  const [item] = await loadReviewItems(admin, { ids: [id], partnerId: staffHouse?.partnerId ?? null });
  if (!item) return NextResponse.json({ error: 'Track not found.' }, { status: 404 });
  return NextResponse.json({ item });
}
