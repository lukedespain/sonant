import type { Metadata } from 'next';
import Link from 'next/link';
import { AppPage } from '@/components/ui';
import HouseInquiryForm from './HouseInquiryForm';
import { IconCheck } from '@/components/shell/icons';

export const metadata: Metadata = {
  title: 'For music houses · Sonant',
  description: 'Post briefs to composers who practice writing to spec. Free during the beta.',
};

const POINTS = [
  { title: 'Your own space', body: 'A page for your house with your briefs, at sonant.ac/yourname.' },
  { title: 'Composers who write to spec', body: 'Everyone here practices on briefs first, so submissions land closer to what you asked for.' },
  { title: 'Hear the best ones', body: 'Listen to every submission yourself, or let us pick the strongest and send them on.' },
];

/** Everything a house gets during the beta. Houses go on the partner plan in lib/houses.ts. */
const INCLUDED = [
  'Unlimited library briefs',
  'Private client projects for composers you invite, with an NDA if you want one',
  'Your own house page and roster',
  'Listen to every submission yourself, or let us send you the strongest',
  'Delivery to DISCO, Drive, or email',
];

export default async function ForHousesPage({
  searchParams,
}: {
  searchParams: Promise<{ house?: string; ref?: string }>;
}) {
  const { house, ref } = await searchParams;
  const houseName = (house ?? '').slice(0, 120);

  return (
    <AppPage width="narrow">
      <p className="text-[13px] font-medium text-[var(--signal)]">For music houses and libraries</p>
      <h1 className="mt-3 text-[34px] md:text-[44px] font-semibold tracking-[-0.035em] leading-[1.05] text-balance">
        {houseName ? `Composers want to write for ${houseName}` : 'Get music written to your briefs'}
      </h1>
      <p className="mt-4 text-[16px] text-[var(--text-muted)] leading-relaxed">
        Sonant is where composers practice writing to spec and send their best work to music houses. Post your briefs and
        hear from composers who already write that way. It is free during the beta.
      </p>

      <ul className="mt-8 grid sm:grid-cols-3 gap-3">
        {POINTS.map((p) => (
          <li key={p.title} className="rounded-2xl border border-[var(--border-card)] px-4 py-4">
            <p className="text-[14px] font-medium">{p.title}</p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">{p.body}</p>
          </li>
        ))}
      </ul>

      <section className="mt-12 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-6 md:px-6">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Free during the beta</h2>
        <p className="mt-1 text-[14px] text-[var(--text-muted)] leading-relaxed">
          No fees, no contract, and no cut of your sync royalties. We are bringing on a few houses by hand and building around what they need.
        </p>
        <ul className="mt-5 space-y-2.5 border-t border-[var(--border-base)] pt-5">
          {INCLUDED.map((f) => (
            <li key={f} className="flex gap-2.5 text-[14px] leading-snug">
              <span className="mt-[3px] shrink-0 text-[var(--text-secondary)]">
                <IconCheck size={12} />
              </span>
              {f}
            </li>
          ))}
        </ul>
      </section>

      <h2 id="contact" className="mt-12 mb-4 text-[20px] font-semibold tracking-[-0.02em]">Get in touch</h2>
      <HouseInquiryForm house={houseName} refCode={(ref ?? '').slice(0, 20)} />
      <p className="mt-6 text-[14px] text-[var(--text-muted)]">
        Already on Sonant?{' '}
        <Link href="/login?as=house" prefetch={false} className="text-[var(--text-primary)] hover:text-[var(--signal)] transition-colors">
          Sign in to your house
        </Link>
      </p>
    </AppPage>
  );
}
