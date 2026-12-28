import type { createAdminClient } from '@/lib/supabase/admin';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Every change to a signed track's files link (stems, cutdowns, final mix)
 * after sign-on. The hand-off holds the link in use now. This keeps the
 * earlier ones, so the house can see what changed, when, and who changed it.
 *
 * One JSON file per submission in the private bucket, next to its splits.
 */
export type FileChange = {
  at: string;
  /** Who made the change: the composer, or the house running the track. */
  by: 'composer' | 'house';
  name: string;
  from: string | null;
  to: string | null;
  note?: string;
};

export const FILE_NOTE_MAX = 300;

const BUCKET = 'private';
const key = (submissionId: string) => `track-files/${submissionId}.json`;

export function cleanFileNote(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, FILE_NOTE_MAX) : '';
}

export async function readFileChanges(submissionId: string): Promise<FileChange[]> {
  const { data, error } = await freshDownload(BUCKET, key(submissionId));
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text()) as unknown;
    return Array.isArray(parsed) ? (parsed as FileChange[]) : [];
  } catch {
    return [];
  }
}

export async function readFileChangesMany(submissionIds: string[]): Promise<Map<string, FileChange[]>> {
  const pairs = await Promise.all([...new Set(submissionIds)].map(async (id) => [id, await readFileChanges(id)] as const));
  return new Map(pairs.filter(([, changes]) => changes.length > 0));
}

/** Adds one change to a track's record. A failure is logged, not thrown: the new link is already saved. */
export async function addFileChange(admin: AdminClient, submissionId: string, change: FileChange) {
  const changes = [...(await readFileChanges(submissionId)), change];
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(key(submissionId), JSON.stringify(changes), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) console.error('Could not record the file change:', submissionId, error);
}
