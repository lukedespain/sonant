import type { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

/** Which briefs a composer downloaded, by kind, with when they first did. Kept on app_metadata, so only the server writes it. */
export type BriefDownloads = { practice?: Record<string, string>; library?: Record<string, string> };

const KEEP = 200;

export function readBriefDownloads(appMetadata: unknown): BriefDownloads {
  const raw = (appMetadata as { briefDownloads?: unknown } | null)?.briefDownloads;
  return raw && typeof raw === 'object' ? (raw as BriefDownloads) : {};
}

/** Notes the first time a signed-in composer downloads a brief's PDF. Later downloads of the same brief change nothing. */
export async function recordBriefDownload(admin: AdminClient, userId: string, briefId: string, kind: 'practice' | 'library') {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return;
  const meta = data.user.app_metadata ?? {};
  const downloads = readBriefDownloads(meta);
  const seen = { ...(downloads[kind] ?? {}) };
  if (seen[briefId]) return;
  seen[briefId] = new Date().toISOString();
  // Keep the newest few hundred so the account record stays small.
  const trimmed = Object.fromEntries(Object.entries(seen).sort((a, b) => b[1].localeCompare(a[1])).slice(0, KEEP));
  const { error: saveError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...meta, briefDownloads: { ...downloads, [kind]: trimmed } },
  });
  if (saveError) console.error('recordBriefDownload failed', saveError);
}
