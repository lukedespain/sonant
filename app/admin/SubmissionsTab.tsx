import Link from 'next/link';
import QueueKeys from '@/components/QueueKeys';
import { EmptyState, SectionHeader } from '@/components/ui';
import { createAdminClient } from '@/lib/supabase/admin';
import AdminSubmissionCard from '@/components/AdminSubmissionCard';
import { loadReviewItems, type ReviewItem } from '@/lib/review-items';
import ManualSubmissionForm, { type ComposerOption } from './ManualSubmissionForm';

type Queue = 'catalog' | 'client';

export default async function SubmissionsTab({
  queue = 'catalog',
  partnerId = null,
}: {
  queue?: Queue;
  /** House staff: only submissions to their own house's requests. */
  partnerId?: string | null;
}) {
  const admin = createAdminClient();
  const scopedCards = await loadReviewItems(admin, { partnerId });
  const catalogCards = scopedCards.filter((row) => !row.isClient && !row.superseded);
  const clientCards = scopedCards.filter((row) => row.isClient);
  const visible = queue === 'client' ? clientCards : catalogCards;

  const { data: composerRows } =
    queue === 'catalog' && !partnerId
      ? await admin.from('profiles').select('full_name, email').not('email', 'is', null).order('full_name')
      : { data: [] };
  const composers: ComposerOption[] = (composerRows ?? []).map((p: { full_name: string | null; email: string }) => ({
    email: p.email,
    name: p.full_name ?? '',
  }));

  const stage = (row: ReviewItem) => {
    if (row.delivery === 'disco') return row.deliveryConfirmedAt ? 4 : 0;
    // Accepted, but the composer has not signed the house's terms yet.
    if (row.status === 'accepted' && row.handoff && !row.handoff.agreedAt) return 2;
    // Accepted and signed, but not up in the catalog yet: one step left for the house.
    if (row.status === 'accepted' && !row.isClient && !row.catalogLink) return 3;
    if (row.status === 'accepted' || row.status === 'not_accepted') return 4;
    return row.status === 'sent_to_catalog' ? 1 : 0;
  };
  const ordered = [...visible].sort((a, b) => stage(a) - stage(b));

  const clientPending = clientCards.filter((row) =>
    row.delivery === 'disco' ? !row.deliveryConfirmedAt : row.status !== 'accepted' && row.status !== 'not_accepted'
  ).length;

  const groups = [
    { stage: 0, title: 'To review', description: undefined },
    { stage: 1, title: 'Shortlisted', description: 'Your maybes. Accept or pass when you have decided.' },
    { stage: 2, title: 'Awaiting signature', description: 'Accepted. Waiting on the composer to sign your terms. They join your catalog once they do.' },
    { stage: 3, title: 'Add the catalog link', description: 'Accepted and signed. Paste the link once each one is up in your catalog.' },
    { stage: 4, title: 'Decided', description: undefined },
  ];

  const card = (row: ReviewItem) => <AdminSubmissionCard key={`${row.id}:${row.status}:${row.deliveryConfirmedAt ?? ''}`} item={row} />;

  return (
    <div>
      {clientPending > 0 && (
        <Link
          href="/projects"
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-5 py-3.5 text-[14px] hover:border-[var(--signal)] transition-colors"
        >
          <span>
            {clientPending} project {clientPending === 1 ? 'demo is' : 'demos are'} waiting for you
          </span>
          <span className="text-[var(--signal)]">Open client projects →</span>
        </Link>
      )}

      {queue === 'catalog' && !partnerId && <ManualSubmissionForm composers={composers} />}

      {ordered.length === 0 ? (
        <EmptyState
          title="Nothing to review" 
          body="New tracks land here the moment a composer submits."
        />
      ) : (
        <QueueKeys>
        <div className="flex flex-col gap-10">
          {groups.map((group) => {
            const rows = ordered.filter((row) => stage(row) === group.stage);
            if (rows.length === 0) return null;
            return (
              <section key={group.stage}>
                <SectionHeader title={group.title} count={rows.length} description={group.description} />
                <div className="flex flex-col gap-2">{rows.map(card)}</div>
              </section>
            );
          })}
        </div>
        </QueueKeys>
      )}
    </div>
  );
}
