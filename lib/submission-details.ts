import type { createAdminClient } from '@/lib/supabase/admin';
import type { Handoff } from '@/lib/handoff';
import { normalizeSound } from '@/lib/sound';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * What a composer says about a track they sent straight to a request (not
 * from My music): its sound, tempo, key, notes, and stems. Tracks in My music
 * keep the same fields on the track itself. Once the composer signs on, the
 * hand-off holds the stems, because that is what the house reads.
 */
export type SubmissionDetails = {
  genres?: string[];
  moods?: string[];
  vocals?: 'Instrumental' | 'Vocals';
  bpm?: number | null;
  key?: string;
  notes?: string;
  stemsUrl?: string;
  noStems?: boolean;
};
export type StemsState = 'link' | 'none' | 'missing';

const BUCKET = 'community-tracks';
const path = (submissionId: string) => `_meta/submission-details/${submissionId}.json`;

export async function readSubmissionDetails(admin: AdminClient, submissionId: string): Promise<SubmissionDetails | null> {
  const { data, error } = await freshDownload(BUCKET, path(submissionId));
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as SubmissionDetails;
  } catch {
    return null;
  }
}

export async function readSubmissionDetailsMany(admin: AdminClient, ids: string[]): Promise<Record<string, SubmissionDetails>> {
  const pairs = await Promise.all([...new Set(ids)].map(async (id) => [id, await readSubmissionDetails(admin, id)] as const));
  return Object.fromEntries(pairs.filter((p): p is readonly [string, SubmissionDetails] => !!p[1]));
}

export async function writeSubmissionDetails(admin: AdminClient, submissionId: string, details: SubmissionDetails) {
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(path(submissionId), JSON.stringify(details), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

/** Drop a submission's saved details, when the submission is deleted. */
export async function removeSubmissionDetails(admin: AdminClient, submissionId: string) {
  await admin.storage.from(BUCKET).remove([path(submissionId)]);
}

/** The stems that count: the signed hand-off first, then what the composer added before. */
export function stemsFor(handoff: Handoff | undefined, saved: SubmissionDetails | undefined) {
  if (handoff?.agreedAt) return { stemsUrl: handoff.stemsUrl, noStems: handoff.noStems };
  return { stemsUrl: saved?.stemsUrl, noStems: saved?.noStems };
}

export function stemsState(s: { stemsUrl?: string | null; noStems?: boolean | null }): StemsState {
  return s.stemsUrl ? 'link' : s.noStems ? 'none' : 'missing';
}

/** Tempo as a whole number of BPM, or null. */
export function cleanBpm(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  return Number.isFinite(n) && n >= 30 && n <= 300 ? Math.round(n) : null;
}

export function cleanKey(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
}

/** Tidies the sound fields a composer sends. Only the fields present are returned. */
export function cleanSoundFields(body: Record<string, unknown>): Partial<SubmissionDetails> {
  const out: Partial<SubmissionDetails> = {};
  if ('genres' in body || 'moods' in body) {
    const tags = normalizeSound({ genres: body.genres, moods: body.moods });
    if ('genres' in body) out.genres = tags.genres;
    if ('moods' in body) out.moods = tags.moods;
  }
  if ('vocals' in body) out.vocals = body.vocals === 'Vocals' ? 'Vocals' : 'Instrumental';
  if ('bpm' in body) out.bpm = cleanBpm(body.bpm);
  if ('key' in body) out.key = cleanKey(body.key);
  if ('notes' in body) out.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 600) : '';
  return out;
}
