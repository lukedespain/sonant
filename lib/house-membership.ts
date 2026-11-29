import type { createAdminClient } from '@/lib/supabase/admin';
import { houseForBrief, readMemberships } from '@/lib/houses';
import { catalogPartnerFromBrief } from '@/lib/partners';

type AdminClient = ReturnType<typeof createAdminClient>;

/** Submitting to an open house adds it to the composer's Houses, if it is not there yet. */
export async function joinHouseForBrief(admin: AdminClient, userId: string, briefContent: unknown) {
  // Only briefs that name a house's catalog. Practice briefs belong to no house.
  if (!catalogPartnerFromBrief(briefContent)) return;
  const house = houseForBrief(briefContent);
  if (house.join !== 'open') return;
  try {
    const { data } = await admin.auth.admin.getUserById(userId);
    const meta = (data.user?.app_metadata ?? {}) as Record<string, unknown>;
    const houses = readMemberships(meta);
    if (houses[house.slug]) return;
    await admin.auth.admin.updateUserById(userId, {
      app_metadata: { ...meta, houses: { ...houses, [house.slug]: { status: 'joined', at: new Date().toISOString() } } },
    });
  } catch (error) {
    console.error('Auto-join house failed', error);
  }
}
