/**
 * Reads a stored JSON file without going through the storage CDN cache.
 *
 * Supabase serves storage reads through a CDN that keeps the old copy for a
 * few seconds after an upload. Our JSON stores are read, changed, and written
 * back, so a stale read loses data and makes a just-saved track look missing.
 * A unique query string skips the cached copy.
 */
export async function freshDownload(bucket: string, key: string): Promise<{ data: Blob | null; error: Error | null }> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const token = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const path = key.split('/').map(encodeURIComponent).join('/');
  try {
    const res = await fetch(`${base}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${path}?fresh=${Date.now()}${Math.random().toString(36).slice(2, 8)}`, {
      headers: { Authorization: `Bearer ${token}`, apikey: token, 'Cache-Control': 'no-cache' },
      cache: 'no-store',
    });
    if (!res.ok) return { data: null, error: new Error(`Storage read failed: ${res.status}`) };
    return { data: await res.blob(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e : new Error('Storage read failed') };
  }
}
