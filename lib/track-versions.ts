/**
 * Versions of one track in My music. The track keeps every file it has had, so
 * a house can hear what changed, and a rework goes back to the same brief
 * instead of coming in as a second track. Plain helpers, safe in the browser.
 */
export type TrackVersion = {
  /** 1 for the first upload. */
  n: number;
  storagePath: string;
  at: string;
  /** What the composer says changed. */
  note?: string;
};

/** One time a track went to a brief, or was used on a client project. */
export type TrackSend = {
  submissionId: string;
  briefId: string;
  at: string;
  project?: boolean;
  /** The version the house has. Missing means the first. */
  version?: number;
  /** When that version replaced an earlier one still waiting on the house. */
  versionAt?: string;
  /** Versions this send held before, with the note the house had left on each. */
  earlier?: { version: number; at: string; feedback?: string }[];
};

type Versioned = { storagePath: string; createdAt: string; versions?: TrackVersion[] };

export const MAX_VERSIONS = 10;
export const VERSION_NOTE_MAX = 300;

/** Statuses a send can still change from: the house has not decided yet. */
export const OPEN_STATUSES = ['received', 'pending', 'in_review', 'sent_to_catalog', 'feedback_ready'];

/** Every version, oldest first. A track nobody has reworked has one. */
export function versionsOf(track: Versioned): TrackVersion[] {
  return track.versions?.length ? track.versions : [{ n: 1, storagePath: track.storagePath, at: track.createdAt }];
}

export function currentVersion(track: Versioned): number {
  return versionsOf(track).at(-1)!.n;
}

export function versionOfSend(send: { version?: number }): number {
  return send.version ?? 1;
}

/** Sends a later version of the same track has taken over from, on the same brief. */
export function supersededSends(sent: { submissionId: string; briefId: string; project?: boolean }[]): Set<string> {
  const last = new Map<string, string>();
  for (const s of sent) if (!s.project) last.set(s.briefId, s.submissionId);
  return new Set(sent.filter((s) => !s.project && last.get(s.briefId) !== s.submissionId).map((s) => s.submissionId));
}

export type SendMove =
  /** Never went to this brief. */
  | 'new'
  /** The house passed on an earlier version, so this one comes in for a fresh review. */
  | 'resend'
  /** An earlier version is still waiting, so this one takes its place. */
  | 'replace'
  /** The house already has this version, or has accepted the track. */
  | 'none';

/** What sending the current version to a brief would do. */
export function sendMove(
  track: Versioned & { sentTo: (TrackSend & { status: string; project: boolean; scouted: boolean })[] },
  briefId: string,
): SendMove {
  const last = track.sentTo.filter((s) => s.briefId === briefId && !s.project).at(-1);
  if (!last) return 'new';
  if (versionOfSend(last) >= currentVersion(track)) return 'none';
  if (OPEN_STATUSES.includes(last.status)) return 'replace';
  // Sonant scouted it there itself, so only Sonant can bring it back.
  return last.status === 'not_accepted' && !last.scouted ? 'resend' : 'none';
}

/** A house has accepted it, so its files change through the files link, not a new version. */
export function acceptedSend<T extends { status: string; project: boolean }>(sentTo: T[]): T | undefined {
  return sentTo.find((s) => s.status === 'accepted' && !s.project);
}

export function cleanVersionNote(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, VERSION_NOTE_MAX) : '';
}

/** A version as the composer sees it in the track panel. */
export type VersionView = {
  n: number;
  at: string;
  note: string;
  /** Where it went, with what the house said about it. */
  sends: { briefId: string; briefTitle: string; houseName: string; replaced: boolean; feedback: string }[];
};

/** A brief the next version could go to, for the upload dialog. */
export type VersionTarget = { briefId: string; briefTitle: string; houseName: string; move: 'resend' | 'replace'; hasNotes: boolean };

export type VersionsInfo = {
  trackId: string;
  title: string;
  list: VersionView[];
  targets: VersionTarget[];
  /** Why there is no upload button, when a house has the track. */
  lockedNote: string | null;
};

/** Everything the versions section needs, from a track and the notes on its sends. */
export function versionsInfo(
  track: Versioned & {
    id: string;
    title: string;
    sentTo: (TrackSend & { status: string; project: boolean; scouted: boolean; briefTitle: string; houseName: string; feedback: string })[];
  },
): VersionsInfo {
  const catalog = track.sentTo.filter((s) => !s.project);
  const taken = acceptedSend(track.sentTo);
  const latest = new Map(catalog.map((s) => [s.briefId, s]));
  return {
    trackId: track.id,
    title: track.title,
    list: versionsOf(track).map((v) => ({
      n: v.n,
      at: v.at,
      note: v.note ?? '',
      sends: catalog.flatMap((s): VersionView['sends'] => {
        const base = { briefId: s.briefId, briefTitle: s.briefTitle, houseName: s.houseName };
        const before = s.earlier?.find((e) => e.version === v.n);
        if (before) return [{ ...base, replaced: true, feedback: before.feedback ?? '' }];
        return versionOfSend(s) === v.n ? [{ ...base, replaced: false, feedback: s.feedback }] : [];
      }),
    })),
    targets: [...latest.values()].flatMap((s) => {
      const open = OPEN_STATUSES.includes(s.status);
      if (!open && (s.status !== 'not_accepted' || s.scouted)) return [];
      return [{ briefId: s.briefId, briefTitle: s.briefTitle, houseName: s.houseName, move: open ? ('replace' as const) : ('resend' as const), hasNotes: !!s.feedback }];
    }),
    lockedNote: taken ? `${taken.houseName} accepted this track. To change its files, update the files link.` : null,
  };
}
