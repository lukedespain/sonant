import type { createAdminClient } from '@/lib/supabase/admin';
import type { Handoff } from '@/lib/handoff';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Stems for a track sent straight to a request (not from My music). Before
 * sign-on they live here; once the composer signs on, the hand-off holds them,
 * because that is what the house reads.
 */
export type SubmissionStems = { stemsUrl?: string; noStems?: boolean };
export type StemsState = 'link' | 'none' | 'missing';

const BUCKET = 'community-tracks';
const key = (submissionId: string) => `_meta/submission-stems/${submissionId}.json`;

export async function readSubmissionStems(admin: AdminClient, submissionId: string): Promise<SubmissionStems | null> {
  const { data, error } = await admin.storage.from(BUCKET).download(key(submissionId));
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as SubmissionStems;
  } catch {
    return null;
  }
}

export async function readSubmissionStemsMany(admin: AdminClient, ids: string[]): Promise<Record<string, SubmissionStems>> {
  const pairs = await Promise.all([...new Set(ids)].map(async (id) => [id, await readSubmissionStems(admin, id)] as const));
  return Object.fromEntries(pairs.filter((p): p is readonly [string, SubmissionStems] => !!p[1]));
}

export async function writeSubmissionStems(admin: AdminClient, submissionId: string, stems: SubmissionStems) {
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(key(submissionId), JSON.stringify(stems), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw new Error(error.message);
}

/** The stems that count: the signed hand-off first, then what the composer added before. */
export function stemsFor(handoff: Handoff | undefined, saved: SubmissionStems | undefined): SubmissionStems {
  if (handoff?.agreedAt) return { stemsUrl: handoff.stemsUrl, noStems: handoff.noStems };
  return saved ?? {};
}

export function stemsState(s: SubmissionStems): StemsState {
  return s.stemsUrl ? 'link' : s.noStems ? 'none' : 'missing';
}
