import type { createAdminClient } from '@/lib/supabase/admin';
import { houseBySlug, houseForBrief, type House } from '@/lib/houses';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * NDAs on client projects. A house picks one NDA for all its client projects:
 * the standard one below, its own PDF, or none. A single project can carry the
 * client's own NDA instead. Composers sign once per house (or once per project
 * when the project has its own) before the brief opens.
 *
 * Everything lives in the private `agreements` bucket, never in the public one.
 */
export const AGREEMENTS_BUCKET = 'agreements';
export const MAX_NDA_BYTES = 10 * 1024 * 1024;

/** Bump when the standard wording changes, so composers sign the new version. */
export const STANDARD_NDA_VERSION = 'standard-2026-12';

export type HouseNdaSetting = {
  mode: 'standard' | 'custom' | 'off';
  /** The house's own PDF, when mode is custom. A new upload gets a new path. */
  path?: string;
  fileName?: string;
  updatedAt: string;
};

/** A client's own NDA for one project, on the brief's generated_content. */
export type ProjectNda = { path: string; fileName: string; uploadedAt: string };

/** The NDA a composer has to sign to open one project. */
export type NdaDoc = {
  scope: 'house' | 'project';
  /** House slug or project id: where the signature is filed. */
  key: string;
  /** What exactly gets signed. A signature only counts for this version. */
  version: string;
  kind: 'standard' | 'file';
  path?: string;
  fileName?: string;
  houseName: string;
};

export type NdaSignature = {
  name: string;
  signedAt: string;
  version: string;
  fileName?: string;
  ip?: string | null;
  userAgent?: string | null;
};

export type SignatureBook = { houses: Record<string, NdaSignature>; projects: Record<string, NdaSignature> };

const houseKey = (slug: string) => `houses/${slug}/setting.json`;
const signaturesKey = (userId: string) => `signatures/${userId}.json`;

async function readJson<T>(admin: AdminClient, path: string): Promise<T | null> {
  const { data, error } = await freshDownload(AGREEMENTS_BUCKET, path);
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as T;
  } catch {
    return null;
  }
}

async function writeJson(admin: AdminClient, path: string, value: unknown) {
  const { error } = await admin.storage.from(AGREEMENTS_BUCKET).upload(path, JSON.stringify(value), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
}

/* ---------------- House setting ---------------- */

/** Houses start on the standard NDA until they change it. */
export async function readHouseNda(admin: AdminClient, slug: string): Promise<HouseNdaSetting> {
  const saved = await readJson<HouseNdaSetting>(admin, houseKey(slug));
  if (saved && (saved.mode === 'standard' || saved.mode === 'off' || (saved.mode === 'custom' && saved.path))) return saved;
  return { mode: 'standard', updatedAt: '' };
}

export async function writeHouseNda(admin: AdminClient, slug: string, setting: HouseNdaSetting) {
  await writeJson(admin, houseKey(slug), setting);
}

export function houseNdaPrefix(slug: string) {
  return `houses/${slug}/files/`;
}

export function projectNdaPrefix(projectId: string) {
  return `projects/${projectId}/`;
}

/** A storage name for an uploaded PDF that keeps the original name readable. */
export function ndaFilePath(prefix: string, fileName: string) {
  const stem = fileName
    .replace(/\.pdf$/i, '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'nda';
  return `${prefix}${Date.now()}-${stem}.pdf`;
}

export function readProjectNda(content: unknown): ProjectNda | null {
  const raw = (content as { nda?: unknown } | null)?.nda as Partial<ProjectNda> | null | undefined;
  if (!raw || typeof raw.path !== 'string' || !raw.path) return null;
  return { path: raw.path, fileName: typeof raw.fileName === 'string' ? raw.fileName : 'NDA.pdf', uploadedAt: String(raw.uploadedAt ?? '') };
}

/* ---------------- What a project needs ---------------- */

export async function requiredNda(admin: AdminClient, projectId: string, content: unknown): Promise<NdaDoc | null> {
  return requiredNdaFor(admin, projectId, houseForBrief(content, 'client'), readProjectNda(content));
}

export async function requiredNdaFor(admin: AdminClient, projectId: string, house: House, own: ProjectNda | null): Promise<NdaDoc | null> {
  if (own) {
    return { scope: 'project', key: projectId, version: own.path, kind: 'file', path: own.path, fileName: own.fileName, houseName: house.name };
  }
  return houseNdaDoc(house, await readHouseNda(admin, house.slug));
}

export function houseNdaDoc(house: House, setting: HouseNdaSetting): NdaDoc | null {
  if (setting.mode === 'off') return null;
  if (setting.mode === 'custom' && setting.path) {
    return { scope: 'house', key: house.slug, version: setting.path, kind: 'file', path: setting.path, fileName: setting.fileName, houseName: house.name };
  }
  return { scope: 'house', key: house.slug, version: STANDARD_NDA_VERSION, kind: 'standard', houseName: house.name };
}

/* ---------------- Signatures ---------------- */

export async function readSignatures(admin: AdminClient, userId: string): Promise<SignatureBook> {
  const saved = await readJson<Partial<SignatureBook>>(admin, signaturesKey(userId));
  return {
    houses: saved?.houses && typeof saved.houses === 'object' ? saved.houses : {},
    projects: saved?.projects && typeof saved.projects === 'object' ? saved.projects : {},
  };
}

export function signatureFor(book: SignatureBook, doc: NdaDoc): NdaSignature | null {
  const sig = doc.scope === 'house' ? book.houses[doc.key] : book.projects[doc.key];
  return sig && sig.version === doc.version ? sig : null;
}

export async function recordSignature(admin: AdminClient, userId: string, doc: NdaDoc, sig: NdaSignature) {
  const book = await readSignatures(admin, userId);
  if (doc.scope === 'house') book.houses[doc.key] = sig;
  else book.projects[doc.key] = sig;
  await writeJson(admin, signaturesKey(userId), book);
}

/** Whether a composer still has to sign before seeing or working on this project. */
export async function ndaBlocks(admin: AdminClient, userId: string, projectId: string, content: unknown): Promise<boolean> {
  const doc = await requiredNda(admin, projectId, content);
  if (!doc) return false;
  return !signatureFor(await readSignatures(admin, userId), doc);
}

/**
 * For a composer's list of projects: blanks the client name on any they have
 * not signed for yet, and returns those project ids.
 */
export async function hideUnsignedClients(
  admin: AdminClient,
  userId: string,
  projects: { id: string; houseSlug: string; nda: ProjectNda | null; client: string }[],
): Promise<Set<string>> {
  const book = await readSignatures(admin, userId);
  const unsigned = new Set<string>();
  await Promise.all(
    projects.map(async (p) => {
      const house = houseBySlug(p.houseSlug);
      const doc = house ? await requiredNdaFor(admin, p.id, house, p.nda) : null;
      if (doc && !signatureFor(book, doc)) {
        unsigned.add(p.id);
        p.client = '';
      }
    }),
  );
  return unsigned;
}

/** A short-lived link to read an uploaded NDA. */
export async function ndaFileUrl(admin: AdminClient, path: string) {
  const { data } = await admin.storage.from(AGREEMENTS_BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Checks an NDA upload before handing out an upload link. Returns an error to show, or null. */
export function ndaUploadError(fileName: unknown, fileSize: unknown): string | null {
  if (typeof fileName !== 'string' || !/\.pdf$/i.test(fileName)) return 'Upload the NDA as a PDF.';
  if (typeof fileSize !== 'number' || fileSize <= 0) return 'That file is empty.';
  if (fileSize > MAX_NDA_BYTES) return 'That PDF is over 10 MB. Export a smaller one.';
  return null;
}

/** Makes sure a path the browser sends back is one we handed out, and the file is there. */
export async function ndaFileExists(admin: AdminClient, path: unknown, prefix: string): Promise<boolean> {
  if (typeof path !== 'string' || !path.startsWith(prefix) || path.includes('..')) return false;
  const slash = path.lastIndexOf('/');
  const { data } = await admin.storage.from(AGREEMENTS_BUCKET).list(path.slice(0, slash), { search: path.slice(slash + 1) });
  return !!data?.some((f) => f.name === path.slice(slash + 1));
}

/** Who signed, as the request shows it, kept with the signature. */
export function signerTrace(req: Request) {
  const h = req.headers;
  const ip = h.get('x-nf-client-connection-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  return { ip, userAgent: h.get('user-agent')?.slice(0, 300) ?? null };
}

/* ---------------- The standard NDA ---------------- */

/**
 * Plain-English one-way NDA between a house and a composer. Sonant provides the
 * wording but is not a party. Have a lawyer read it before relying on it.
 */
export function standardNda(houseName: string): { title: string; sections: { heading: string; body: string }[] } {
  return {
    title: `Confidentiality agreement with ${houseName}`,
    sections: [
      {
        heading: 'Who this is between',
        body: `This agreement is between ${houseName} (the house) and you, the composer signing below. Sonant hosts it but is not a party to it.`,
      },
      {
        heading: 'What is confidential',
        body: 'Everything the house shares with you about a client project: the client and brand names, the brief, scripts, picture, reference tracks, deadlines, fees, feedback, and anything else not already public. This covers every client project the house invites you to on Sonant.',
      },
      {
        heading: 'What you agree to',
        body: 'Use confidential information only to work on the project. Do not share it, post it, or talk about it publicly, including on social media and in portfolios, until the work is publicly released and the house says you may. If a collaborator needs to see it, make sure they keep it confidential too; you are responsible for them.',
      },
      {
        heading: 'What it does not cover',
        body: 'Information that is already public through no fault of yours, that you knew before the house shared it, that you get from someone else who is free to share it, or that a court or law requires you to disclose (tell the house first if you are allowed to).',
      },
      {
        heading: 'Your music stays yours',
        body: 'This agreement does not give the house any rights in your music. Rights in anything you write are set by the project terms or a separate agreement, not by this one.',
      },
      {
        heading: 'When the project ends',
        body: 'Delete or return the house’s confidential material when the house asks. Your duty to keep things confidential lasts for two years after you last receive confidential information, or longer for anything the house tells you is a trade secret.',
      },
      {
        heading: 'Signing',
        body: 'Typing your name below and agreeing is your electronic signature, with the same effect as signing on paper. Sonant keeps a record of the name, date, and time, and you can read this agreement again from any project.',
      },
    ],
  };
}
