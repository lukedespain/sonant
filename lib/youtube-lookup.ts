import { createHash } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

const BUCKET = 'community-tracks';
const key = (q: string) => `_meta/youtube/${createHash('sha1').update(q.toLowerCase()).digest('hex')}.json`;

/** The first video for a search, from the YouTube Data API when a key is set, else the results page. */
async function lookup(q: string): Promise<string | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey) {
    const url = `https://www.googleapis.com/youtube/v3/search?part=id&type=video&maxResults=1&q=${encodeURIComponent(q)}&key=${apiKey}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as { items?: { id?: { videoId?: string } }[] };
      return json.items?.[0]?.id?.videoId ?? null;
    }
  }
  const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en`, {
    headers: { 'accept-language': 'en-US,en;q=0.9', 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const html = await res.text();
  return /"videoRenderer":\{"videoId":"([\w-]{11})"/.exec(html)?.[1] ?? /"videoId":"([\w-]{11})"/.exec(html)?.[1] ?? null;
}

type Admin = ReturnType<typeof createAdminClient>;

/** A search we already looked up, or null. */
export async function cachedYouTubeId(admin: Admin, q: string): Promise<string | null> {
  const cached = await admin.storage.from(BUCKET).download(key(q));
  if (!cached.data) return null;
  try {
    return (JSON.parse(await cached.data.text()) as { id: string | null }).id ?? null;
  } catch {
    return null;
  }
}

/** The YouTube video for a search: from the cache, else looked up once and remembered. */
export async function youtubeIdFor(admin: Admin, q: string): Promise<string | null> {
  const hit = await cachedYouTubeId(admin, q);
  if (hit) return hit;
  let id: string | null = null;
  try {
    id = await lookup(q);
  } catch (error) {
    console.error('YouTube lookup failed', error);
  }
  if (id) {
    await admin.storage
      .from(BUCKET)
      .upload(key(q), JSON.stringify({ id, q, at: new Date().toISOString() }), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  }
  return id;
}
