import SonantMark from '@/components/SonantMark';
import ThoughtCollectiveMark from '@/components/ThoughtCollectiveMark';
import type { House } from '@/lib/houses';

/** A house's logo on a soft tile, so marks of different shapes sit the same. */
export default function HouseMark({ house, size = 40, tile = true }: { house: Pick<House, 'mark' | 'name'>; size?: number; tile?: boolean }) {
  const inner = Math.round(size * (tile ? 0.55 : 1));
  const mark = house.mark === 'sonant' ? <SonantMark size={tile ? size : inner} /> : <ThoughtCollectiveMark size={inner} />;
  if (!tile || house.mark === 'sonant') return mark;
  return (
    <span
      className="flex items-center justify-center shrink-0 rounded-[28%] bg-[var(--bg-elevated)] border border-[var(--border-card)]"
      style={{ width: size, height: size }}
    >
      {mark}
    </span>
  );
}
