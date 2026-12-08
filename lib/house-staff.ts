import { isSiteAdmin } from '@/lib/admin';
import { HOUSES, houseForBrief, type House } from '@/lib/houses';
import { classifyBrief } from '@/lib/brief-kind';
import { readHandoffs } from '@/lib/handoff';
import type { createAdminClient } from '@/lib/supabase/admin';

type UserLike = { id: string; email?: string | null; email_confirmed_at?: string | null } | null | undefined;

/**
 * The house a signed-in person runs, if they are on its staff list. Only a
 * confirmed email counts, so nobody can claim a house address by signing up
 * with it and never opening the link.
 */
export function staffHouseFor(user: UserLike): House | null {
  if (!user?.email || !user.email_confirmed_at) return null;
  const email = user.email.toLowerCase();
  return HOUSES.find((h) => h.staff.some((s) => s.toLowerCase() === email)) ?? null;
}

/** Sonant admins manage everything. House staff manage their own house's requests and client projects. */
export function canManageBrief(user: UserLike, briefContent: unknown, kind: 'catalog' | 'client' | 'community'): boolean {
  if (isSiteAdmin(user)) return true;
  const house = staffHouseFor(user);
  if (!house || kind === 'community') return false;
  return houseForBrief(briefContent, kind).slug === house.slug;
}

type AdminClient = ReturnType<typeof createAdminClient>;

/** Whether this person may act on one submission: Sonant admins always, house staff for their own house. */
export async function canManageSubmission(admin: AdminClient, user: UserLike, submissionId: string): Promise<boolean> {
  if (isSiteAdmin(user)) return true;
  const house = staffHouseFor(user);
  if (!house || !submissionId) return false;
  const { data: sub } = await admin.from('submissions').select('brief_id, user_id').eq('id', submissionId).maybeSingle();
  const row = sub as { brief_id?: string; user_id?: string } | null;
  if (!row?.brief_id) return false;
  const { data: b } = await admin.from('briefs').select('user_id, brief_type, generated_content').eq('id', row.brief_id).maybeSingle();
  const brief = b as { user_id: string | null; brief_type: string | null; generated_content: unknown } | null;
  if (brief && canManageBrief(user, brief.generated_content, classifyBrief(brief))) return true;
  // A track Sonant scouted to this house sits on a Sonant brief, but the house accepted it and it signs with them.
  if (!house.partnerId || !row.user_id) return false;
  const owner = (await admin.auth.admin.getUserById(row.user_id)).data?.user;
  return readHandoffs(owner?.app_metadata)[submissionId]?.catalogId === house.partnerId;
}
