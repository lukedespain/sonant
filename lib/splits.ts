import type { createAdminClient } from '@/lib/supabase/admin';
import type { RightsInfo } from '@/lib/handoff';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Who wrote a signed track and how the writer share splits, plus its codes.
 * Asked when a composer signs a track over to a house, not at upload: most
 * uploads never get that far. Co-writers confirm their share by email.
 *
 * One JSON file per submission in the private bucket: it holds contact details.
 */
const BUCKET = 'private';
const key = (submissionId: string) => `splits/${submissionId}.json`;

export const MAX_COWRITERS = 9;

export type WriterStatus = 'self' | 'pending' | 'confirmed' | 'disputed';

export type Writer = {
  id: string;
  name: string;
  /** Writer share as a percentage, up to two decimals. All writers add to 100. */
  share: number;
  pro: string;
  ipi: string;
  publisherName?: string;
  publisherIpi?: string;
  /** The composer who signed the track on. */
  you: boolean;
  email: string | null;
  status: WriterStatus;
  /** Lets a co-writer confirm from the email without an account. */
  token?: string;
  answeredAt?: string;
  note?: string;
};

export type Splits = {
  submissionId: string;
  composerId: string;
  trackTitle: string;
  houseName: string;
  isrc: string;
  iswc: string;
  savedAt: string;
  writers: Writer[];
};

/** A co-writer as the sign-on form sends it. */
export type CowriterInput = { name: string; email: string; share: number; pro: string; ipi: string };

/** Co-writers a composer has listed before, offered again next time. */
export type SavedCollaborator = { name: string; email: string; pro: string; ipi: string };

export async function readSplits(admin: AdminClient, submissionId: string): Promise<Splits | null> {
  const { data, error } = await freshDownload(BUCKET, key(submissionId));
  if (error || !data) return null;
  try {
    const parsed = JSON.parse(await data.text()) as Splits;
    return parsed && Array.isArray(parsed.writers) ? parsed : null;
  } catch {
    return null;
  }
}

export async function readSplitsMany(admin: AdminClient, ids: string[]): Promise<Map<string, Splits>> {
  const out = new Map<string, Splits>();
  await Promise.all(
    ids.map(async (id) => {
      const s = await readSplits(admin, id);
      if (s) out.set(id, s);
    }),
  );
  return out;
}

export async function writeSplits(admin: AdminClient, splits: Splits) {
  const { error } = await admin.storage.from(BUCKET).upload(key(splits.submissionId), JSON.stringify(splits), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
}

/* ---------------- Cleaning what the form sends ---------------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IPI = /^\d{9,11}$/;

const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const round2 = (n: number) => Math.round(n * 100) / 100;

/** ISRC: two letters, three letters or digits, two digits, five digits. Stored without dashes. */
export function cleanIsrc(raw: unknown): string | null {
  const v = text(raw, 20).toUpperCase().replace(/[-\s]/g, '');
  if (!v) return '';
  return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(v) ? v : null;
}

/** ISWC: T plus ten digits. Stored as T-123.456.789-0. */
export function cleanIswc(raw: unknown): string | null {
  const v = text(raw, 20).toUpperCase().replace(/[-.\s]/g, '');
  if (!v) return '';
  const m = /^T(\d{3})(\d{3})(\d{3})(\d)$/.exec(v);
  return m ? `T-${m[1]}.${m[2]}.${m[3]}-${m[4]}` : null;
}

export function formatIsrc(v: string) {
  return v.length === 12 ? `${v.slice(0, 2)}-${v.slice(2, 5)}-${v.slice(5, 7)}-${v.slice(7)}` : v;
}

/**
 * Checks the sign-on form's splits. Returns an error to show, or the clean
 * co-writers, codes, and the composer's own share.
 */
export function cleanSplitsInput(
  input: unknown,
  composerEmail: string | null | undefined,
): { error: string } | { cowriters: CowriterInput[]; yourShare: number; isrc: string; iswc: string } {
  const raw = (input ?? {}) as { cowriters?: unknown; isrc?: unknown; iswc?: unknown };
  const list = Array.isArray(raw.cowriters) ? raw.cowriters : [];
  if (list.length > MAX_COWRITERS) return { error: `List up to ${MAX_COWRITERS} co-writers.` };
  const cowriters: CowriterInput[] = [];
  const seen = new Set<string>([composerEmail?.toLowerCase() ?? '']);
  for (const item of list) {
    const c = (item ?? {}) as Record<string, unknown>;
    const name = text(c.name);
    const email = text(c.email, 200).toLowerCase();
    const share = round2(Number(c.share));
    const pro = text(c.pro, 40);
    const ipi = text(c.ipi, 20).replace(/\s/g, '');
    if (!name) return { error: 'Add each co-writer’s name.' };
    if (!EMAIL.test(email)) return { error: `Add an email for ${name}, so they can confirm their share.` };
    if (email === composerEmail?.toLowerCase()) return { error: `${name} has your email. Each co-writer needs their own.` };
    if (seen.has(email)) return { error: `${email} is listed twice. Each writer needs their own email.` };
    seen.add(email);
    if (!Number.isFinite(share) || share <= 0 || share >= 100) return { error: `Give ${name} a share between 0 and 100%.` };
    if (ipi && !IPI.test(ipi)) return { error: `${name}’s IPI should be 9 to 11 digits, or leave it blank.` };
    cowriters.push({ name, email, share, pro, ipi });
  }
  const yourShare = round2(100 - cowriters.reduce((n, c) => n + c.share, 0));
  if (yourShare <= 0) return { error: 'Co-writer shares add up to 100% or more. Leave some for yourself.' };
  const isrc = cleanIsrc(raw.isrc);
  if (isrc === null) return { error: 'That ISRC does not look right. It is 12 characters, like US-ABC-26-00001.' };
  const iswc = cleanIswc(raw.iswc);
  if (iswc === null) return { error: 'That ISWC does not look right. It looks like T-123.456.789-0.' };
  return { cowriters, yourShare, isrc, iswc };
}

export function buildSplits(params: {
  submissionId: string;
  composerId: string;
  composerEmail: string | null;
  trackTitle: string;
  houseName: string;
  rights: RightsInfo;
  yourShare: number;
  cowriters: CowriterInput[];
  isrc: string;
  iswc: string;
}): Splits {
  const r = params.rights;
  const you: Writer = {
    id: 'you',
    name: r.legalName,
    share: params.yourShare,
    pro: r.pro,
    ipi: r.composerIpi,
    publisherName: r.publisherName || undefined,
    publisherIpi: r.publisherIpi || undefined,
    you: true,
    email: params.composerEmail,
    status: 'self',
  };
  return {
    submissionId: params.submissionId,
    composerId: params.composerId,
    trackTitle: params.trackTitle,
    houseName: params.houseName,
    isrc: params.isrc,
    iswc: params.iswc,
    savedAt: new Date().toISOString(),
    writers: [
      you,
      ...params.cowriters.map((c, i) => ({
        id: `w${i + 1}`,
        name: c.name,
        share: c.share,
        pro: c.pro,
        ipi: c.ipi,
        you: false,
        email: c.email,
        status: 'pending' as const,
        token: crypto.randomUUID().replace(/-/g, ''),
      })),
    ],
  };
}

/** Merges this sign-on's co-writers into the composer's saved list, newest first. */
export function mergeCollaborators(saved: unknown, cowriters: CowriterInput[]): SavedCollaborator[] {
  const prior = Array.isArray(saved) ? (saved as SavedCollaborator[]).filter((c) => c && typeof c.email === 'string') : [];
  const fresh = cowriters.map(({ name, email, pro, ipi }) => ({ name, email, pro, ipi }));
  const emails = new Set(fresh.map((c) => c.email));
  return [...fresh, ...prior.filter((c) => !emails.has(c.email))].slice(0, 20);
}

export function readCollaborators(userMetadata: unknown): SavedCollaborator[] {
  const raw = (userMetadata as { collaborators?: unknown } | null)?.collaborators;
  return Array.isArray(raw) ? (raw as SavedCollaborator[]).filter((c) => c && typeof c.email === 'string' && typeof c.name === 'string') : [];
}

/** What the house and the composer see: everything except the confirm links. */
export type SplitsSummary = {
  isrc: string;
  iswc: string;
  writers: Pick<Writer, 'name' | 'share' | 'pro' | 'ipi' | 'publisherName' | 'publisherIpi' | 'you' | 'status' | 'note'>[];
};

export function summarizeSplits(s: Splits | null | undefined): SplitsSummary | null {
  if (!s) return null;
  return {
    isrc: s.isrc,
    iswc: s.iswc,
    writers: s.writers.map(({ name, share, pro, ipi, publisherName, publisherIpi, you, status, note }) => ({
      name,
      share,
      pro,
      ipi,
      publisherName,
      publisherIpi,
      you,
      status,
      note,
    })),
  };
}

export const STATUS_LABEL: Record<WriterStatus, string> = {
  self: 'Signed on',
  pending: 'Waiting to confirm',
  confirmed: 'Confirmed',
  disputed: 'Says it is wrong',
};
