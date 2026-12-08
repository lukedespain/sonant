import Link from 'next/link';
import { IconBriefcase, IconBriefs, IconChevronRight } from '@/components/shell/icons';

const CHOICES = [
  {
    href: '/admin?tab=briefs&new=1',
    icon: IconBriefs,
    title: 'Library request',
    body: 'What your catalog wants more of. Every composer on Sonant sees it and can write to it.',
  },
  {
    href: '/admin?tab=projects',
    icon: IconBriefcase,
    title: 'Client project',
    body: 'A paid job for a client. Private, sent only to the composers you invite.',
  },
];

/** The first step of writing a brief: which kind. */
export default function NewBriefChooser() {
  return (
    <div className="grid sm:grid-cols-2 gap-3 max-w-3xl">
      {CHOICES.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          className="group flex flex-col gap-4 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5 md:p-6 transition-colors hover:border-[var(--border-hover)]"
        >
          <span className="w-10 h-10 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)]">
            <c.icon size={17} />
          </span>
          <span>
            <span className="flex items-center gap-1.5 text-[17px] font-semibold tracking-[-0.02em]">
              {c.title}
              <IconChevronRight size={14} className="text-[var(--text-dim)] transition-transform group-hover:translate-x-0.5" />
            </span>
            <span className="mt-1.5 block text-[14px] text-[var(--text-muted)] leading-relaxed">{c.body}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
