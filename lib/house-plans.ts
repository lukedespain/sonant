import type { createAdminClient } from '@/lib/supabase/admin';
import { ADMIN_USER_ID } from '@/lib/admin-ids';
import { PLANS, houseForPartner } from '@/lib/houses';
import { catalogPartnerById } from '@/lib/partners';
import { isOpenCatalog } from '@/lib/open-catalog';

type AdminClient = ReturnType<typeof createAdminClient>;

/** Why a house cannot take another request or paid brief on its plan, or null when it can. */
export async function planBlocks(admin: AdminClient, catalogId: string, kind: 'catalog' | 'client'): Promise<string | null> {
  const partner = catalogPartnerById(catalogId);
  if (!partner) return 'Pick a house.';
  const house = houseForPartner(partner);
  const plan = PLANS[house.plan];
  if (kind === 'client') {
    return plan.paidBriefs ? null : `${house.name} is on the ${plan.label} plan, which does not include client projects.`;
  }
  if (plan.maxRequests === null) return null;
  const { data } = await admin
    .from('briefs')
    .select('generated_content')
    .eq('user_id', ADMIN_USER_ID)
    .eq('brief_type', 'catalog');
  const count = (data ?? []).filter(
    (r) => (r.generated_content as { catalogId?: string } | null)?.catalogId === partner.id && !isOpenCatalog(r.generated_content),
  ).length;
  return count >= plan.maxRequests
    ? `${house.name} is on the ${plan.label} plan, which allows ${plan.maxRequests} requests. Move one to practice or upgrade the house.`
    : null;
}
