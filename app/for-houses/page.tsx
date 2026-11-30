import type { Metadata } from 'next';
import Link from 'next/link';
import { AppPage } from '@/components/ui';
import HouseInquiryForm from './HouseInquiryForm';
import { IconCheck } from '@/components/shell/icons';

export const metadata: Metadata = {
  title: 'For music houses · Sonant',
  description: 'Post briefs to composers who practice writing to spec. Free to set up.',
};

const POINTS = [
  { title: 'Your own space', body: 'A page for your house with your briefs, at sonant.ac/yourname.' },
  { title: 'Composers who write to spec', body: 'Everyone here practices on briefs first, so submissions land closer to what you asked for.' },
  { title: 'Hear the best ones', body: 'Listen to every submission yourself, or let us pick the strongest and send them on.' },
];

/** Prices are a first guess. The limits the site enforces live in PLANS in lib/houses.ts. */
const PRICING = [
  {
    name: 'Free',
    price: '$0',
    per: '',
    line: 'Try it with a few requests.',
    features: ['3 open catalog requests', 'Your own house page', 'Listen to every submission yourself'],
    featured: false,
  },
  {
    name: 'Studio',
    price: '$79',
    per: '/month',
    line: 'For houses posting every week.',
    features: [
      'Unlimited catalog requests',
      'Private client projects for invited composers',
      'Listed on the houses page',
      'Delivery to DISCO, Drive, or email',
    ],
    featured: false,
  },
  {
    name: 'Curated',
    price: '$499',
    per: '/month',
    line: 'We listen first and send you the best.',
    features: [
      'Everything in Studio',
      'We screen up to 200 tracks a month',
      'Written notes on how each track fits the brief',
      'The Sonant check on your house',
      '$2 for each extra track we screen',
    ],
    featured: true,
  },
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
        hear from composers who already write that way. It is free to set up.
      </p>

      <ul className="mt-8 grid sm:grid-cols-3 gap-3">
        {POINTS.map((p) => (
          <li key={p.title} className="rounded-2xl border border-[var(--border-card)] px-4 py-4">
            <p className="text-[14px] font-medium">{p.title}</p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">{p.body}</p>
          </li>
        ))}
      </ul>

      <h2 className="mt-12 text-[20px] font-semibold tracking-[-0.02em]">Pricing</h2>
      <p className="mt-1 text-[14px] text-[var(--text-muted)]">Start free. Move up when you are posting more than you can listen to.</p>
      <ul className="mt-4 grid sm:grid-cols-3 gap-3">
        {PRICING.map((plan) => (
          <li
            key={plan.name}
            className={`flex flex-col rounded-2xl border px-4 py-5 ${
              plan.featured ? 'border-[var(--signal)] bg-[var(--bg-card)]' : 'border-[var(--border-card)]'
            }`}
          >
            <p className="text-[14px] font-medium">{plan.name}</p>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold tracking-[-0.03em] tabular-nums">{plan.price}</span>
              {plan.per && <span className="text-[13px] text-[var(--text-dim)]">{plan.per}</span>}
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">{plan.line}</p>
            <ul className="mt-4 space-y-2 border-t border-[var(--border-base)] pt-4">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2 text-[13px] leading-snug">
                  <span className="mt-[2px] shrink-0 text-[var(--signal)]">
                    <IconCheck size={12} />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-[var(--text-muted)] leading-relaxed">
        On client projects we help you win, Sonant takes 10% of the project fee. We never take a cut of sync royalties.
        Pay yearly and get two months free.
      </p>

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
