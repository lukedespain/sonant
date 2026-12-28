import type { createAdminClient } from '@/lib/supabase/admin';
import { sendFilesChangedAlert } from '@/lib/email';
import type { Handoff } from '@/lib/handoff';
import { catalogPartnerById } from '@/lib/partners';
import { addFileChange } from '@/lib/track-files';

type AdminClient = ReturnType<typeof createAdminClient>;

/** The house that runs a track's details now: it signed there on exclusive terms and is still accepted. */
export async function managedBy(admin: AdminClient, handoffs: Record<string, Handoff>, submissionIds: string[]): Promise<string | null> {
  const signed = submissionIds.filter((id) => handoffs[id]?.agreedAt && catalogPartnerById(handoffs[id].catalogId)?.exclusive);
  if (!signed.length) return null;
  const { data } = await admin.from('submissions').select('id').in('id', signed).eq('status', 'accepted').limit(1);
  const id = data?.[0]?.id as string | undefined;
  return id ? (catalogPartnerById(handoffs[id].catalogId)?.name ?? null) : null;
}

/**
 * A composer sent a new files link for a signed track. Keeps the old one on
 * record right away, and returns the email to Luke to send after the response.
 */
export async function composerChangedFiles(
  admin: AdminClient,
  params: {
    userId: string;
    composerEmail: string | null;
    trackTitle: string;
    note: string;
    changes: { submissionId: string; houseName: string; from: string | null; to: string }[];
  },
) {
  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', params.userId).maybeSingle();
  const name = (profile as { full_name?: string | null } | null)?.full_name?.trim() || params.composerEmail || 'The composer';
  const at = new Date().toISOString();
  for (const c of params.changes) {
    await addFileChange(admin, c.submissionId, { at, by: 'composer', name, from: c.from, to: c.to, note: params.note || undefined });
  }
  const first = params.changes[0];
  return () =>
    sendFilesChangedAlert({
      composerName: name,
      composerEmail: params.composerEmail,
      trackTitle: params.trackTitle,
      houseName: [...new Set(params.changes.map((c) => c.houseName))].join(', '),
      from: first.from,
      to: first.to,
      note: params.note,
    });
}
