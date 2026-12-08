import Link from 'next/link';
import { btn } from '@/components/ui';
import { IconLock } from '@/components/shell/icons';

/**
 * Client projects on a house page, for someone not invited to any. They are
 * paid client work under NDA, so nothing real is shown: only how many are
 * open, behind a lock, and how to get on the roster that unlocks them.
 */
export default function LockedCustomBriefs({
  houseName,
  openCount,
  state,
  signupHref,
}: {
  houseName: string;
  openCount: number;
  state: 'guest' | 'composer' | 'roster';
  signupHref: string;
}) {
  const headline =
    openCount > 0 ? `${openCount} paid client ${openCount === 1 ? 'brief' : 'briefs'} open right now` : 'Paid client briefs, for the roster';
  const body =
    state === 'roster'
      ? `You are on ${houseName}'s roster. When a client brief fits your sound, ${houseName} invites you and it shows here.`
      : `Real client jobs with a demo fee and a fee if your track wins. Get a track accepted on one of ${houseName}'s library requests and you join its roster. That is how you get invited.`;
  const placeholders = Math.min(Math.max(openCount, 2), 3);

  return (
    <div className="grid rounded-3xl border border-[var(--border-card)] bg-[var(--bg-card)] overflow-hidden">
      {/* Shapes only. No titles, clients, or fees reach the page. */}
      <ul aria-hidden="true" className="[grid-area:1/1] divide-y divide-[var(--border-base)] opacity-60 select-none">
        {Array.from({ length: placeholders }, (_, i) => (
          <li key={i} className="flex items-center gap-4 px-5 py-4">
            <span className="w-12 h-12 rounded-xl bg-[var(--bg-elevated)] shrink-0" />
            <span className="flex-1 flex flex-col gap-2">
              <span className="h-3 rounded-full bg-[var(--bg-elevated)]" style={{ width: `${[58, 44, 66][i]}%` }} />
              <span className="h-2.5 rounded-full bg-[var(--bg-elevated)]" style={{ width: `${[36, 50, 30][i]}%` }} />
            </span>
            <span className="h-6 w-14 rounded-full bg-[var(--bg-elevated)] shrink-0" />
          </li>
        ))}
      </ul>
      <div className="[grid-area:1/1] flex items-center justify-center px-5 py-8 bg-gradient-to-b from-[var(--bg-card)]/70 via-[var(--bg-card)]/90 to-[var(--bg-card)]/70 backdrop-blur-[2px]">
        <div className="max-w-md text-center">
          <span className="mx-auto mb-4 w-11 h-11 rounded-full bg-[var(--signal-soft)] text-[var(--signal)] flex items-center justify-center">
            <IconLock size={17} />
          </span>
          <p className="text-[17px] md:text-[19px] font-semibold tracking-[-0.02em]">{headline}</p>
          <p className="mt-2 text-[14px] text-[var(--text-muted)] leading-relaxed">{body}</p>
          {state === 'guest' && (
            <Link href={signupHref} className={btn('primary', 'md', 'mt-5')}>
              Create an account
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
