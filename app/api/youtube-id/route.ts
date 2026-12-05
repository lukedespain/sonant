import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { cachedYouTubeId, youtubeIdFor } from '@/lib/youtube-lookup';

/**
 * The YouTube video for a reference track, so it can play on the request page.
 * Anyone gets a search we already looked up; only signed-in people start a new one.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 160);
  if (!q) return NextResponse.json({ id: null }, { status: 400 });

  const admin = createAdminClient();
  const hit = await cachedYouTubeId(admin, q);
  if (hit) return NextResponse.json({ id: hit });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ id: null }, { status: 401 });

  return NextResponse.json({ id: await youtubeIdFor(admin, q) });
}
