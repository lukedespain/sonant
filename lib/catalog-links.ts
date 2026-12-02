import type { createAdminClient } from '@/lib/supabase/admin';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Where an accepted track lives in the house's own catalog: a public link the
 * house adds once it is up, so the composer can hear it there.
 */
export type CatalogLink = { url: string; at: string };

const BUCKET = 'community-tracks';
const key = (submissionId: string) => `_meta/catalog-links/${submissionId}.json`;

export async function readCatalogLink(admin: AdminClient, submissionId: string): Promise<CatalogLink | null> {
  const { data, error } = await freshDownload(BUCKET, key(submissionId));
  if (error || !data) return null;
  try {
    const parsed = JSON.parse(await data.text()) as CatalogLink;
    return parsed?.url ? parsed : null;
  } catch {
    return null;
  }
}

/** Links for many submissions at once, keyed by submission id. Missing ones are left out. */
export async function readCatalogLinks(admin: AdminClient, submissionIds: string[]): Promise<Record<string, CatalogLink>> {
  const pairs = await Promise.all([...new Set(submissionIds)].map(async (id) => [id, await readCatalogLink(admin, id)] as const));
  return Object.fromEntries(pairs.filter((p): p is readonly [string, CatalogLink] => !!p[1]));
}

export async function writeCatalogLink(admin: AdminClient, submissionId: string, url: string | null) {
  if (!url) {
    await admin.storage.from(BUCKET).remove([key(submissionId)]);
    return;
  }
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(key(submissionId), JSON.stringify({ url, at: new Date().toISOString() }), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

/** A web address a person pasted, made whole, or null if it is not one. */
export function cleanCatalogUrl(raw: unknown): string | null {
  let s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return u.hostname.includes('.') ? u.toString() : null;
  } catch {
    return null;
  }
}
