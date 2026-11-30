import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canManageBrief } from '@/lib/house-staff';
import { classifyBrief } from '@/lib/brief-kind';
import { formFromBrief } from '@/lib/request-form';
import { houseForBrief } from '@/lib/houses';
import CatalogBriefsForm from '@/app/admin/CatalogBriefsForm';
import { AppHeader, AppPage } from '@/components/ui';
import { IconChevronLeft } from '@/components/shell/icons';

export const metadata: Metadata = { title: 'Edit request · Sonant' };

export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?as=house&redirect=/briefs/${id}/edit`);

  const { data } = await createAdminClient().from('briefs').select('id, user_id, brief_type, generated_content').eq('id', id).maybeSingle();
  const row = data as { id: string; user_id: string | null; brief_type: string | null; generated_content: Record<string, unknown> } | null;
  if (!row || classifyBrief(row) !== 'catalog') notFound();
  if (!canManageBrief(user, row.generated_content, 'catalog')) redirect(`/briefs/${id}`);

  const house = houseForBrief(row.generated_content, 'catalog');
  return (
    <AppPage width="narrow">
      <Link
        href={`/briefs/${id}`}
        className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 mb-4 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
      >
        <IconChevronLeft size={14} /> Back to the request
      </Link>
      <AppHeader
        eyebrow={house.name}
        title="Edit request"
        description="Change any answer and save. We rewrite the request page from your answers and keep its link, cover, and submissions."
      />
      <CatalogBriefsForm lockedHouse={house.partnerId} initial={formFromBrief(row.generated_content)} editId={id} />
    </AppPage>
  );
}
