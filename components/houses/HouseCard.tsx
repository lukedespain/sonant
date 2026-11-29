import Link from 'next/link';
import HouseMark from '@/components/HouseMark';
import HouseJoinButton from '@/components/houses/HouseJoinButton';
import { houseHref, replyText, type House } from '@/lib/houses';

/** A house on the Find houses page. Every card is the same height. */
export default function HouseCard({
  house,
  briefCount,
  status,
  signedIn,
}: {
  house: House;
  briefCount: number;
  status: 'joined' | 'pending' | null;
  signedIn: boolean;
}) {
  const reply = replyText(house.replyDays);
  return (
    <div className="relative flex flex-col h-full rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5 transition-colors hover:border-[var(--border-hover)]">
      <div className="flex items-start justify-between gap-3">
        <HouseMark house={house} size={44} />
        <div className="relative z-10">
          <HouseJoinButton slug={house.slug} join={house.join} status={status} signedIn={signedIn} />
        </div>
      </div>
      <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.02em]">
        <Link href={houseHref(house)} className="after:absolute after:inset-0 after:rounded-2xl">
          {house.name}
        </Link>
      </h3>
      <p className="mt-0.5 text-[12px] text-[var(--text-dim)]">{[house.where, house.focus].join(' · ')}</p>
      {/* Two lines of room for every blurb, so the cards line up. */}
      <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-[1.45] line-clamp-2 min-h-[2.9em]">{house.blurb}</p>
      <div className="mt-auto pt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-dim)]">
        <span className="tabular-nums">
          {briefCount} {house.join === 'everyone' ? (briefCount === 1 ? 'practice brief' : 'practice briefs') : briefCount === 1 ? 'request' : 'requests'}
        </span>
        {reply && (
          <>
            <span aria-hidden>·</span>
            <span>{reply}</span>
          </>
        )}
      </div>
    </div>
  );
}
