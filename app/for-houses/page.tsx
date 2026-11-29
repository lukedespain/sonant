import type { Metadata } from 'next';
import { AppPage } from '@/components/ui';
import HouseInquiryForm from './HouseInquiryForm';

export const metadata: Metadata = {
  title: 'For music houses · Sonant',
  description: 'Post briefs to composers who practice writing to spec. Free to set up.',
};

const POINTS = [
  { title: 'Your own space', body: 'A page for your house with your briefs, at sonant.ac/yourname.' },
  { title: 'Composers who write to spec', body: 'Everyone here practices on briefs first, so submissions land closer to what you asked for.' },
  { title: 'Hear the best ones', body: 'Listen to every submission yourself, or let us pick the strongest and send them on.' },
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

      <h2 className="mt-12 mb-4 text-[20px] font-semibold tracking-[-0.02em]">Get in touch</h2>
      <HouseInquiryForm house={houseName} refCode={(ref ?? '').slice(0, 20)} />
    </AppPage>
  );
}
