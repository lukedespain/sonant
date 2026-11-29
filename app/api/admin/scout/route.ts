import { NextResponse, after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { readLibrary, sendLibraryTrack } from '@/lib/tracks';
import { houseForBrief } from '@/lib/houses';
import { sendScoutedTrackEmail } from '@/lib/email';
import { siteUrl } from '@/lib/site-url';

/**
 * The Sonant team sends a composer's opted-in track to a catalog request.
 * It goes in as already shortlisted for the house, and the composer is told.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { userId?: unknown; trackId?: unknown; briefId?: unknown };
  const userId = typeof body.userId === 'string' ? body.userId : '';
  const trackId = typeof body.trackId === 'string' ? body.trackId : '';
  const briefId = typeof body.briefId === 'string' ? body.briefId : '';
  if (!userId || !trackId || !briefId) return NextResponse.json({ error: 'Pick a request first.' }, { status: 400 });

  const admin = createAdminClient();
  const track = (await readLibrary(admin, userId)).find((t) => t.id === trackId);
  if (!track?.scout) return NextResponse.json({ error: 'The composer has not opted this track in.' }, { status: 403 });

  const result = await sendLibraryTrack(admin, { userId, trackId, briefId, status: 'sent_to_catalog' });
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });

  const [{ data: composer }, { data: brief }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from('briefs').select('generated_content').eq('id', briefId).maybeSingle(),
  ]);
  const to = composer.user?.email;
  if (to) {
    const send = () =>
      sendScoutedTrackEmail({
        to,
        trackTitle: track.title,
        houseName: houseForBrief(brief?.generated_content).name,
        requestTitle: result.briefTitle,
        trackUrl: `${siteUrl()}/tracks/${trackId}`,
      });
    try {
      after(send);
    } catch {
      void send();
    }
  }

  revalidatePath('/admin');
  return NextResponse.json({ success: true, submissionId: result.submissionId });
}
