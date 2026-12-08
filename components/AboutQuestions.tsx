import type { ReactNode } from 'react';
import Link from 'next/link';

const link = 'underline underline-offset-4 hover:opacity-70';

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: 'What is Sonant?',
    a: 'A way for composers to practice writing to spec, and a direct line to real sync work: library requests from music libraries, and client projects from music supervisors for ads, film, and TV.',
  },
  {
    q: 'What is a house?',
    a: 'A music house or library with briefs on Sonant. It posts library requests for what it wants more of, and client projects: custom songs and compositions for real paid jobs. Each one sets its own terms, shown before you submit.',
  },
  {
    q: 'What is Practice for?',
    a: 'Reps. Generate one for any brand, film, or game scene and write to it. Practice tracks are not reviewed, and they stay yours to keep, release, or pitch.',
  },
  {
    q: 'What happens after I submit to a house?',
    a: 'Your track goes privately to that house. Follow it in My music. If it is accepted, we email you with the next steps.',
  },
  {
    q: 'How do I get invited to client projects?',
    a: 'Get a track accepted on a library request. You join that house’s roster, tagged for what the track nails, and it invites you when a client needs that sound. A house can also invite composers it already works with.',
  },
  {
    q: 'Can I use AI?',
    a: 'Each house sets its own rule, shown on its requests. Sonant is built for human-made music, and Thought Collective takes human-made tracks only.',
  },
  {
    q: 'Does it cost anything?',
    a: 'No. Joining, practicing, and submitting are free.',
  },
  {
    q: 'The house I want is not here.',
    a: (
      <>
        <Link href="/houses" className={link}>
          Request it on Find houses
        </Link>
        . We count every request and take the list to them.
      </>
    ),
  },
];

export default function AboutQuestions() {
  return (
    <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)] overflow-hidden">
      {QUESTIONS.map((item) => (
        <details key={item.q} className="group">
          <summary className="flex items-center justify-between gap-6 px-5 md:px-6 py-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-[var(--bg-card-hover)] transition-colors">
            <span className="text-[15px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] group-open:text-[var(--text-primary)] transition-colors">
              {item.q}
            </span>
            <span
              className="shrink-0 w-6 h-6 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-dim)] group-open:rotate-45 group-open:text-[var(--text-primary)] transition-transform text-[15px] leading-none"
              aria-hidden="true"
            >
              +
            </span>
          </summary>
          <p className="px-5 md:px-6 pb-5 -mt-1 pr-14 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-3xl">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
