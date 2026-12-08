import type { createAdminClient } from '@/lib/supabase/admin';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Where a client project version came from: a track in My music, and the
 * picture link the composer laid it back to. Private, because projects are
 * under NDA.
 */
export type VersionSource = {
  trackId: string;
  trackTitle: string;
  /** The track's signed send, which holds its ISRC, ISWC, and writers. */
  signedSubmissionId: string | null;
  laybackUrl: string | null;
};

const BUCKET = 'private';
const key = (submissionId: string) => `version-sources/${submissionId}.json`;

export async function readVersionSource(admin: AdminClient, submissionId: string): Promise<VersionSource | null> {
  const { data, error } = await freshDownload(BUCKET, key(submissionId));
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as VersionSource;
  } catch {
    return null;
  }
}

export async function writeVersionSource(admin: AdminClient, submissionId: string, source: VersionSource) {
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(key(submissionId), JSON.stringify(source), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

/** Forget where a version came from, when the version is deleted. */
export async function removeVersionSource(admin: AdminClient, submissionId: string) {
  await admin.storage.from(BUCKET).remove([key(submissionId)]);
}
