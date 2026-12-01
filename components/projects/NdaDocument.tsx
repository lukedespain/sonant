import { IconArrowUpRight } from '@/components/shell/icons';
import { btn } from '@/components/ui';

export type NdaView =
  | { kind: 'standard'; title: string; sections: { heading: string; body: string }[] }
  | { kind: 'file'; title: string; fileName: string; url: string | null };

/** The NDA itself: the standard wording, or a link to the house's or client's PDF. */
export default function NdaDocument({ nda, compact = false }: { nda: NdaView; compact?: boolean }) {
  if (nda.kind === 'file') {
    return (
      <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-elevated)] px-4 py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[14px] font-medium truncate">{nda.fileName}</p>
          <p className="text-[12px] text-[var(--text-dim)]">{nda.title}</p>
        </div>
        {nda.url ? (
          <a href={nda.url} target="_blank" rel="noreferrer" className={btn('secondary', 'sm', 'shrink-0')}>
            Read the PDF <IconArrowUpRight size={12} />
          </a>
        ) : (
          <span className="text-[12px] text-[var(--text-dim)]">File unavailable</span>
        )}
      </div>
    );
  }
  return (
    <div
      className={`rounded-xl border border-[var(--border-card)] bg-[var(--bg-elevated)] px-5 py-5 ${compact ? 'max-h-[340px] overflow-y-auto' : ''}`}
      tabIndex={compact ? 0 : undefined}
    >
      <p className="text-[15px] font-semibold tracking-[-0.01em]">{nda.title}</p>
      <ol className="mt-4 flex flex-col gap-4">
        {nda.sections.map((s, i) => (
          <li key={s.heading}>
            <p className="text-[13px] font-medium">
              {i + 1}. {s.heading}
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)] leading-relaxed">{s.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
