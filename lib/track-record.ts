import type { FileChange } from '@/lib/track-files';
import type { Splits } from '@/lib/splits';

/** One line in a track's record, as the track panel shows it. */
export type RecordEntry = {
  /** Null for something still to happen. */
  at: string | null;
  label: string;
  detail?: string;
  state: 'done' | 'current' | 'stopped';
  link?: { href: string; label: string };
};

const LINK_HOSTS: [RegExp, string][] = [
  [/(^|\.)disco\.ac$/, 'DISCO'],
  [/(^|\.)google\.com$/, 'Google Drive'],
  [/(^|\.)dropbox\.com$/, 'Dropbox'],
  [/(^|\.)(wetransfer\.com|we\.tl)$/, 'WeTransfer'],
  [/(^|\.)box\.com$/, 'Box'],
];

/** Where a files link points, in words: "DISCO", "Google Drive", or the site. */
export function hostOf(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return LINK_HOSTS.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return url.replace(/^https?:\/\//, '');
  }
}

/** One entry per change to the files link. Each links to the files that arrived with it. */
export function fileChangeEntries(changes: FileChange[]): RecordEntry[] {
  return changes.map((c) => ({
    at: c.at,
    label: c.to ? (c.from ? 'Files updated' : 'Files added') : 'Files link removed',
    detail: [c.name ? `By ${c.name}.` : '', c.note ?? ''].filter(Boolean).join(' '),
    state: 'done',
    link: c.to ? { href: c.to, label: `Open on ${hostOf(c.to)}` } : undefined,
  }));
}

/**
 * What has happened to a track at a house, oldest first: sent, accepted,
 * signed, files in and changed, co-writers, and the catalog. Anything still
 * open comes last.
 */
export function buildRecord(input: {
  sentAt: string;
  /** Each version the house has had, up to this one, when there is more than one. */
  versions?: { n: number; at: string; note: string; feedback: string; passed: boolean; current: boolean }[];
  to: string;
  acceptedAt: string | null;
  declined: boolean;
  signedAt: string | null;
  catalogName: string;
  humanMade: boolean;
  stemsUrl: string | null;
  noStems: boolean;
  splits: Splits | null;
  fileChanges: FileChange[];
  catalogLink: { url: string; at: string } | null;
}): RecordEntry[] {
  const done: RecordEntry[] = input.versions?.length
    ? input.versions.map((v, i) => ({
        at: v.at,
        label: `Version ${v.n} sent in`,
        detail: [
          i === 0 ? `To ${input.to}.` : '',
          v.note ? `What changed: ${v.note}` : '',
          v.current ? '' : v.passed ? (v.feedback ? 'Passed, with notes.' : 'Passed.') : 'Replaced before a decision.',
        ]
          .filter(Boolean)
          .join(' '),
        state: 'done' as const,
      }))
    : [{ at: input.sentAt, label: 'Sent in', detail: `To ${input.to}`, state: 'done' }];
  const open: RecordEntry[] = [];
  if (input.acceptedAt) done.push({ at: input.acceptedAt, label: `Accepted for ${input.catalogName}`, state: 'done' });
  if (input.declined) open.push({ at: null, label: 'Not accepted', state: 'stopped' });

  if (input.signedAt) {
    done.push({
      at: input.signedAt,
      label: `Signed ${input.catalogName}’s terms`,
      detail: input.humanMade ? 'Composer confirmed it is human-made.' : undefined,
      state: 'done',
    });
    // The first files are what the link was before anyone changed it.
    const first = input.fileChanges.length ? input.fileChanges[0].from : input.stemsUrl;
    if (first) {
      done.push({
        at: input.signedAt,
        label: 'First files sent',
        state: 'done',
        link: { href: first, label: `Open on ${hostOf(first)}` },
      });
    } else if (input.noStems && !input.fileChanges.length) {
      done.push({ at: input.signedAt, label: 'No stems', detail: 'The full mix is all there is.', state: 'done' });
    }
    done.push(...fileChangeEntries(input.fileChanges));
    for (const w of input.splits?.writers ?? []) {
      if (w.you) continue;
      if (w.status === 'confirmed') done.push({ at: w.answeredAt ?? null, label: `${w.name} confirmed ${w.share}%`, state: 'done' });
      else if (w.status === 'disputed') open.push({ at: w.answeredAt ?? null, label: `${w.name} says ${w.share}% is wrong`, detail: w.note, state: 'stopped' });
      else open.push({ at: null, label: `Waiting on ${w.name}`, detail: `To confirm ${w.share}%.`, state: 'current' });
    }
  } else if (input.acceptedAt) {
    open.push({ at: null, label: 'Waiting on the composer to sign', state: 'current' });
  }
  if (input.catalogLink) {
    done.push({
      at: input.catalogLink.at,
      label: `In the ${input.catalogName} catalog`,
      state: 'done',
      link: { href: input.catalogLink.url, label: 'Open in the catalog' },
    });
  }
  // A stable sort, so things that happened at the same moment keep the order above.
  done.sort((a, b) => (a.at ? Date.parse(a.at) : 0) - (b.at ? Date.parse(b.at) : 0));
  return [...done, ...open];
}
