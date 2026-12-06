import { createAdminClient } from '@/lib/supabase/admin';
import { loadReviewItems } from '@/lib/review-items';
import CatalogList from './CatalogList';

/** Every track a house accepted on a library brief, to find again later. */
export default async function CatalogView({ partnerId = null }: { partnerId?: string | null }) {
  const items = (await loadReviewItems(createAdminClient(), { partnerId })).filter(
    (i) => i.status === 'accepted' && !i.isClient && i.delivery !== 'disco',
  );
  return <CatalogList items={items} showHouse={!partnerId} />;
}
