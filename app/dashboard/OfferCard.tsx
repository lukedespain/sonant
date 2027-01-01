'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import RightsFields from '@/components/RightsFields';
import { PRO_OPTIONS, validateRights, type RightsInfo } from '@/lib/handoff';
import { MAX_COWRITERS, type SavedCollaborator } from '@/lib/splits';
import { temporaryLinkProblem } from '@/lib/files-link';
import { StatusPill, btn, fieldLabel, inputClass } from '@/components/ui';
import { IconCheck, IconClose, IconPlus } from '@/components/shell/icons';

export type Offer = {
  submissionId: string;
  briefName: string;
  trackName: string | null;
  catalogName: string;
  catalogDeal: string;
  terms: string[];
  humanMadeOnly: boolean;
  /** From the track in My music, when it has one. */
  stemsUrl?: string;
  /** The track in My music is marked as having no stems. */
  noStems?: boolean;
  /** Co-writers this composer listed before, to add again in one click. */
  collaborators?: SavedCollaborator[];
  /** Other requests this track is waiting on. Exclusive terms take it out of them. */
  withdraws?: { briefTitle: string; houseName: string }[];
};

type Cowriter = { name: string; email: string; share: string; pro: string; ipi: string };

const EMPTY_COWRITER: Cowriter = { name: '', email: '', share: '', pro: '', ipi: '' };
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Who wrote it and how the writer share splits. Just you at 100% unless you add co-writers. */
function SplitsFields({
  cowriters,
  setCowriters,
  saved,
}: {
  cowriters: Cowriter[];
  setCowriters: (next: Cowriter[]) => void;
  saved: SavedCollaborator[];
}) {
  const update = (i: number, k: keyof Cowriter, v: string) => setCowriters(cowriters.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const listed = new Set(cowriters.map((c) => c.email.trim().toLowerCase()));
  const suggestions = saved.filter((c) => !listed.has(c.email));
  const full = cowriters.length >= MAX_COWRITERS;
  const add = (c: Partial<Cowriter> = {}) => !full && setCowriters([...cowriters, { ...EMPTY_COWRITER, ...c }]);

  return (
    <div className="flex flex-col gap-3">
      {cowriters.map((c, i) => (
        <div key={i} className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-base)] p-3.5">
          <div className="grid grid-cols-[minmax(0,1fr)_88px_32px] gap-2.5 items-end">
            <label className="block min-w-0">
              <span className={fieldLabel}>Co-writer’s legal name</span>
              <input value={c.name} onChange={(e) => update(i, 'name', e.target.value.slice(0, 120))} className={inputClass} />
            </label>
            <label className="block">
              <span className={fieldLabel}>Share</span>
              <span className="relative block">
                <input
                  value={c.share}
                  onChange={(e) => update(i, 'share', e.target.value.replace(/[^\d.]/g, '').slice(0, 6))}
                  inputMode="decimal"
                  placeholder="50"
                  className={`${inputClass} pr-7 tabular-nums`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-dim)]">%</span>
              </span>
            </label>
            <button
              type="button"
              aria-label={`Remove ${c.name || 'this co-writer'}`}
              onClick={() => setCowriters(cowriters.filter((_, j) => j !== i))}
              className="h-10 w-8 flex items-center justify-center rounded-full text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
            >
              <IconClose size={14} />
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2.5">
            <label className="block min-w-0">
              <span className={fieldLabel}>Email, to confirm their share</span>
              <input type="email" value={c.email} onChange={(e) => update(i, 'email', e.target.value.slice(0, 200))} className={inputClass} />
            </label>
            <label className="block min-w-0">
              <span className={fieldLabel}>PRO (optional)</span>
              <input value={c.pro} onChange={(e) => update(i, 'pro', e.target.value.slice(0, 40))} list="offer-pros" className={inputClass} />
            </label>
            <label className="block min-w-0">
              <span className={fieldLabel}>IPI (optional)</span>
              <input value={c.ipi} onChange={(e) => update(i, 'ipi', e.target.value.slice(0, 20))} inputMode="numeric" className={inputClass} />
            </label>
          </div>
        </div>
      ))}
      <datalist id="offer-pros">
        {PRO_OPTIONS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={full} onClick={() => add()} className={btn('secondary', 'sm')}>
          <IconPlus size={12} /> Add a co-writer
        </button>
        {suggestions.slice(0, 4).map((c) => (
          <button
            key={c.email}
            type="button"
            disabled={full}
            onClick={() => add({ name: c.name, email: c.email, pro: c.pro, ipi: c.ipi })}
            className={btn('ghost', 'sm')}
          >
            <IconPlus size={12} /> {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[28px_minmax(0,1fr)] gap-4">
      <span
        className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-semibold tabular-nums transition-colors ${
          done ? 'bg-[var(--accent)] text-[#0A0A0A]' : 'border border-[var(--border-subtle)] text-[var(--text-muted)]'
        }`}
      >
        {done ? <IconCheck size={13} strokeWidth={2} /> : n}
      </span>
      <div className="min-w-0 pt-0.5">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] mb-3">{title}</h3>
        {children}
      </div>
    </section>
  );
}

/** "Brief A (House)", "Brief A (House) and Brief B (House)", or "3 other requests". */
function sendList(list: { briefTitle: string; houseName: string }[]) {
  const named = list.map((w) => `${w.briefTitle} (${w.houseName})`);
  if (named.length > 3) return `${named.length} other briefs`;
  return named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
}

const check = 'mt-0.5 w-4 h-4 shrink-0 accent-[var(--signal)]';

export default function OfferCard({
  offer,
  rights: savedRights,
  onRightsSaved,
}: {
  offer: Offer;
  rights: RightsInfo;
  onRightsSaved: (rights: RightsInfo) => void;
}) {
  const router = useRouter();
  const [rights, setRights] = useState(savedRights);
  const [editingInfo, setEditingInfo] = useState(validateRights(savedRights) !== null);
  const [stemsUrl, setStemsUrl] = useState(offer.stemsUrl ?? '');
  const [noStems, setNoStems] = useState(offer.noStems === true);
  const [cowriters, setCowriters] = useState<Cowriter[]>([]);
  const [codesOpen, setCodesOpen] = useState(false);
  const [isrc, setIsrc] = useState('');
  const [iswc, setIswc] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [humanMade, setHumanMade] = useState(!offer.humanMadeOnly);
  const ready = agreed && humanMade;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [withdrawn, setWithdrawn] = useState<{ briefTitle: string; houseName: string }[]>([]);
  const [expanded, setExpanded] = useState(false);

  // The submission sheet's "Sign on to finish" button opens this card.
  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail === offer.submissionId) setExpanded(true);
    };
    window.addEventListener('tc:open-offer', onOpen);
    return () => window.removeEventListener('tc:open-offer', onOpen);
  }, [offer.submissionId]);

  const trackLabel = offer.trackName?.replace(/\.[^/.]+$/, '') || 'your track';

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateRights(rights);
    if (problem) {
      setEditingInfo(true);
      setError(problem);
      return;
    }
    setSending(true);
    setError(null);
    const res = await fetch(`/api/submissions/${offer.submissionId}/agree`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stemsUrl: noStems ? '' : stemsUrl,
        noStems,
        rights,
        splits: { cowriters: cowriters.map((c) => ({ ...c, share: Number(c.share) })), isrc, iswc },
        agreed,
        humanMade,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; withdrawn?: { briefTitle: string; houseName: string }[] };
    setSending(false);
    if (!res.ok) {
      setError(json.error ?? 'Could not send. Try again.');
      return;
    }
    onRightsSaved(rights);
    setWithdrawn(json.withdrawn ?? []);
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <div id={`offer-${offer.submissionId}`} className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-6 md:p-7">
        <StatusPill tone="positive">Signed on</StatusPill>
        <p className="mt-4 text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
          You are in. We have {trackLabel} and your stems, and it is going into the {offer.catalogName} catalog now. Keep writing.
        </p>
        {withdrawn.length > 0 && (
          <p className="mt-2 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-xl">
            It is exclusive now, so we withdrew it from {sendList(withdrawn)}.
          </p>
        )}
        {cowriters.length > 0 && (
          <p className="mt-2 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-xl">
            We emailed {cowriters.length === 1 ? cowriters[0].name : `your ${cowriters.length} co-writers`} to confirm {cowriters.length === 1 ? 'their' : 'each'} share.
          </p>
        )}
      </div>
    );
  }

  if (!expanded) {
    return (
      <div
        id={`offer-${offer.submissionId}`}
        className="scroll-mt-24 rounded-2xl border border-[var(--signal-line)] bg-[radial-gradient(120%_200%_at_0%_0%,var(--signal-soft),transparent_55%),var(--bg-card)] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center gap-4"
      >
        <div className="min-w-0 flex-1">
          <StatusPill tone="warning" pulse>
            Accepted · sign to finish
          </StatusPill>
          <p className="mt-3 text-[18px] font-semibold tracking-[-0.02em]">
            {offer.catalogName} wants {trackLabel}.
          </p>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">
            Agree to the terms, say who wrote it, and send stems. Takes two minutes.
          </p>
        </div>
        <button type="button" onClick={() => setExpanded(true)} className={btn('accent', 'lg', 'shrink-0')}>
          Sign on
        </button>
      </div>
    );
  }

  const cowriterTotal = round2(cowriters.reduce((n, c) => n + (Number(c.share) || 0), 0));
  const yourShare = round2(100 - cowriterTotal);
  const splitsDone =
    yourShare > 0 && cowriters.every((c) => c.name.trim() && /\S+@\S+\.\S+/.test(c.email) && Number(c.share) > 0);
  const infoDone = validateRights(rights) === null && !editingInfo && splitsDone;
  const stemsProblem = noStems ? null : temporaryLinkProblem(stemsUrl);
  const stemsDone = noStems || (/^https?:\/\/\S+/.test(stemsUrl) && !stemsProblem);

  return (
    <form
      id={`offer-${offer.submissionId}`}
      onSubmit={send}
      className="scroll-mt-24 rounded-2xl border border-[var(--signal-line)] bg-[var(--bg-card)] overflow-hidden shadow-[0_0_0_4px_var(--signal-soft)]"
    >
      <div className="p-6 md:p-8 border-b border-[var(--border-base)] bg-[radial-gradient(120%_140%_at_0%_0%,var(--signal-soft),transparent_60%)]">
        <StatusPill tone="warning" pulse>Accepted · sign to finish</StatusPill>
        <h2 className="mt-4 text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] leading-tight">
          {offer.catalogName} wants {trackLabel}.
        </h2>
        <p className="mt-2 text-[14px] text-[var(--text-muted)]">
          Written to {offer.briefName}. Three quick steps and it goes into the catalog.
        </p>
      </div>

      <div className="p-6 md:p-8 flex flex-col gap-8">
        <Step n={1} title={`The terms · ${offer.catalogDeal}`} done={ready}>
          <ul className="space-y-1.5 mb-4">
            {offer.terms.map((term) => (
              <li key={term} className="flex gap-2.5 text-[14px] text-[var(--text-secondary)] leading-relaxed">
                <span className="mt-[9px] w-1 h-1 rounded-full bg-[var(--text-dim)] shrink-0" />
                <span>{term}</span>
              </li>
            ))}
          </ul>
          <label className="flex items-start gap-3 cursor-pointer text-[14px]">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className={check} />
            <span>I agree to {offer.catalogName}&apos;s terms for this track.</span>
          </label>
          {offer.withdraws && offer.withdraws.length > 0 && (
            <p className="mt-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-base)] px-4 py-3 text-[13px] text-[var(--text-secondary)] leading-relaxed">
              These terms are exclusive. Signing on withdraws this track from {sendList(offer.withdraws)}, where it is still waiting on a decision.
            </p>
          )}
          {offer.humanMadeOnly && (
            <label className="mt-2.5 flex items-start gap-3 cursor-pointer text-[14px]">
              <input type="checkbox" checked={humanMade} onChange={(e) => setHumanMade(e.target.checked)} className={check} />
              <span>This track is fully human-made. No AI-generated music, stems, or vocals.</span>
            </label>
          )}
        </Step>

        <Step n={2} title="Who wrote it" done={infoDone}>
          {editingInfo ? (
            <RightsFields value={rights} onChange={setRights} />
          ) : (
            <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-base)] px-4 py-3 flex items-start justify-between gap-4">
              <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed">
                {rights.legalName} · {rights.pro} · IPI {rights.composerIpi}
                <br />
                <span className="text-[var(--text-muted)]">
                  {rights.publisherName
                    ? `${rights.publisherName}${rights.publisherIpi ? ` · IPI ${rights.publisherIpi}` : ''}`
                    : 'No publisher'}
                </span>
              </p>
              <span className="flex items-center gap-2 shrink-0">
                <span className={`text-[16px] font-semibold tabular-nums ${yourShare > 0 ? '' : 'text-[var(--danger)]'}`}>{yourShare}%</span>
                <button type="button" onClick={() => setEditingInfo(true)} className={btn('ghost', 'sm', 'px-3 -mr-2')}>
                  Edit
                </button>
              </span>
            </div>
          )}
          <div className="mt-3">
            <SplitsFields cowriters={cowriters} setCowriters={setCowriters} saved={offer.collaborators ?? []} />
          </div>
          <p className="mt-3 text-[13px] text-[var(--text-dim)] leading-relaxed">
            {cowriters.length === 0
              ? 'Wrote it alone? You are done here. Shares are of the writer share.'
              : yourShare > 0
                ? `You ${yourShare}% · co-writers ${cowriterTotal}%. Each co-writer gets an email to confirm. Signing on does not wait for them.`
                : 'Co-writer shares add up to 100% or more. Leave some for yourself.'}
          </p>
          <div className="mt-4">
            {codesOpen ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className={fieldLabel}>ISRC (the recording)</span>
                  <input value={isrc} onChange={(e) => setIsrc(e.target.value.slice(0, 20))} placeholder="US-ABC-26-00001" className={inputClass} />
                </label>
                <label className="block">
                  <span className={fieldLabel}>ISWC (the composition)</span>
                  <input value={iswc} onChange={(e) => setIswc(e.target.value.slice(0, 20))} placeholder="T-123.456.789-0" className={inputClass} />
                </label>
              </div>
            ) : (
              <button type="button" onClick={() => setCodesOpen(true)} className="text-[13px] text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text-primary)]">
                Have an ISRC or ISWC for it? Add them
              </button>
            )}
          </div>
        </Step>

        <Step n={3} title="Your stems" done={stemsDone}>
          <label htmlFor={`stems-${offer.submissionId}`} className="block text-[14px] text-[var(--text-muted)] leading-relaxed mb-3">
            A DISCO, Google Drive, or Dropbox link to the WAV stems. Make sure anyone with the link can open it.
          </label>
          {!noStems && (
            <input
              id={`stems-${offer.submissionId}`}
              type="url"
              required
              placeholder="https://"
              value={stemsUrl}
              onChange={(e) => setStemsUrl(e.target.value)}
              className={inputClass}
            />
          )}
          {stemsProblem && <span role="alert" className="block mt-1.5 text-[12px] text-[var(--signal)]">{stemsProblem}</span>}
          <label className="mt-3 flex items-start gap-3 cursor-pointer text-[14px] text-[var(--text-muted)]">
            <input type="checkbox" checked={noStems} onChange={(e) => setNoStems(e.target.checked)} className={check} />
            <span>This track has no stems, like a solo piano piece. The full mix is all there is.</span>
          </label>
        </Step>
      </div>

      <div className="px-6 md:px-8 py-5 border-t border-[var(--border-base)] flex items-center gap-4 flex-wrap">
        <button type="submit" disabled={!ready || sending} className={btn('accent', 'lg')}>
          {sending ? 'Sending…' : `Sign on with ${offer.catalogName}`}
        </button>
        <button type="button" onClick={() => setExpanded(false)} className={btn('ghost', 'md')}>
          Later
        </button>
        {!ready && (
          <span className="text-[13px] text-[var(--text-dim)]">
            {agreed ? 'Confirm the track is human-made.' : 'Agree to the terms first.'}
          </span>
        )}
        {error && (
          <span role="alert" className="text-[13px] text-[var(--danger)]">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
