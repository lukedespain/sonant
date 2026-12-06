import { createAdminClient } from '@/lib/supabase/admin';
import { loadReviewItems } from '@/lib/review-items';
import CatalogList from './CatalogList';

/** Every track in a house's catalog: accepted by the house and signed by the composer. */
export default async function CatalogView({ partnerId = null }: { partnerId?: string | null }) {
  const items = (await loadReviewItems(createAdminClient(), { partnerId })).filter(
    // In the catalog means agreed on both ends: the house accepted it and the composer signed.
    (i) => i.status === 'accepted' && !i.isClient && i.delivery !== 'disco' && !(i.handoff && !i.handoff.agreedAt),
  );
  return <CatalogList items={items} showHouse={!partnerId} />;
}
