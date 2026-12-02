import type { createAdminClient } from '@/lib/supabase/admin';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * This week's picks for a house: tracks the Sonant team sent it, waiting to go
 * out in the next weekly note. Stored per catalog partner in storage.
 */
export type Pick = { submissionId: string; line: string; at: string };

const BUCKET = 'community-tracks';
const key = (partnerId: string) => `_meta/house-picks/${partnerId}.json`;

export async function readPicks(admin: AdminClient, partnerId: string): Promise<Pick[]> {
  const { data, error } = await freshDownload(BUCKET, key(partnerId));
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text()) as unknown;
    return Array.isArray(parsed) ? (parsed as Pick[]) : [];
  } catch {
    return [];
  }
}

async function writePicks(admin: AdminClient, partnerId: string, picks: Pick[]) {
  const { error } = await admin.storage.from(BUCKET).upload(key(partnerId), JSON.stringify(picks), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
}

export async function addPick(admin: AdminClient, partnerId: string, pick: Omit<Pick, 'at'>) {
  const picks = await readPicks(admin, partnerId);
  if (picks.some((p) => p.submissionId === pick.submissionId)) return;
  await writePicks(admin, partnerId, [...picks, { ...pick, at: new Date().toISOString() }]);
}

export async function clearPicks(admin: AdminClient, partnerId: string) {
  await writePicks(admin, partnerId, []);
}
