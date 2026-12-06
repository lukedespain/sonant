import { StatusPill, type Tone } from '@/components/ui';
import { STATUS_LABEL, formatIsrc, type SplitsSummary } from '@/lib/splits';

const tone = (s: SplitsSummary['writers'][number]['status']): Tone =>
  s === 'confirmed' || s === 'self' ? 'positive' : s === 'disputed' ? 'warning' : 'muted';

/** Who wrote a signed track, each writer's share and IDs, and whether co-writers confirmed. */
export default function SplitsTable({ splits, viewer = 'house' }: { splits: SplitsSummary; viewer?: 'house' | 'composer' }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {splits.writers.map((w) => (
        <li key={`${w.name}-${w.share}`} className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[13px] font-medium">
              {w.name}
              {viewer === 'composer' && w.you ? ' (you)' : ''}
            </span>
            <span className="block text-[12px] text-[var(--text-dim)]">
              {[w.pro, w.ipi ? `IPI ${w.ipi}` : null, w.publisherName ? `${w.publisherName}${w.publisherIpi ? ` (IPI ${w.publisherIpi})` : ''}` : null]
                .filter(Boolean)
                .join(' · ') || 'No PRO or IPI yet'}
            </span>
            {w.status === 'disputed' && w.note && <span className="block mt-1 text-[12px] text-[var(--warning)]">“{w.note}”</span>}
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {!w.you && <StatusPill tone={tone(w.status)}>{STATUS_LABEL[w.status]}</StatusPill>}
            <span className="text-[14px] font-semibold tabular-nums">{w.share}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Libraries often sign unreleased tracks, so an ISRC (from release) and an ISWC
 * (from registering the work) usually come later, once the house publishes it.
 */
export function codesLine(splits: SplitsSummary) {
  if (!splits.isrc && !splits.iswc) return 'No ISRC or ISWC yet. They come once the track is released and registered.';
  return [
    splits.isrc ? `ISRC ${formatIsrc(splits.isrc)}` : 'ISRC once released',
    splits.iswc ? `ISWC ${splits.iswc}` : 'ISWC once registered',
  ].join(' · ');
}

/** Where the co-writers stand, for the composer. Null when there are none. */
export function splitsState(splits: SplitsSummary | null | undefined): 'flagged' | 'waiting' | 'confirmed' | null {
  const others = splits?.writers.filter((w) => !w.you) ?? [];
  if (others.length === 0) return null;
  if (others.some((w) => w.status === 'disputed')) return 'flagged';
  if (others.some((w) => w.status === 'pending')) return 'waiting';
  return 'confirmed';
}

/** Who wrote it, for a list row: the composer by their own name, then any co-writers. */
export function writerNames(splits: SplitsSummary | null | undefined, ownName: string) {
  const others = (splits?.writers ?? []).filter((w) => !w.you).map((w) => w.name).filter(Boolean);
  return [ownName, ...others].filter(Boolean).join(', ');
}
