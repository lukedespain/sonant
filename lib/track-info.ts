import { RIGHTS_LABELS, type TrackRights } from '@/lib/tracks';
import type { StemsState } from '@/lib/submission-details';
import type { RecordEntry } from '@/lib/track-record';

/**
 * Everything a composer can see and edit about one track, in one shape, for
 * tracks in My music and tracks sent straight to a request alike.
 */
export type TrackInfo = {
  /** Where edits are saved. */
  endpoint: string;
  /** A track in My music has its own page, for sending and deleting. */
  pageHref: string | null;
  title: string;
  genres: string[];
  moods: string[];
  /** Set when the tags came from the house, not the composer. */
  taggedBy: string | null;
  vocals: 'Instrumental' | 'Vocals' | null;
  bpm: number | null;
  key: string;
  notes: string;
  stems: StemsState;
  stemsUrl: string | null;
  /** Signed to a house: the link holds everything it uses, and every change to it is kept. */
  signed?: boolean;
  /** What happened to the track at the house, oldest first. The house sees this. */
  record?: RecordEntry[];
  /** What the composer confirmed at upload, in words. */
  rights: string[];
  fileName: string | null;
  addedAt: string;
  /** Set when someone else controls the details now, saying who. Editing is off. */
  lockedNote?: string | null;
};

export function rightsList(rights: TrackRights | undefined): string[] {
  if (!rights) return [];
  return (Object.keys(RIGHTS_LABELS) as (keyof TrackRights)[]).filter((k) => rights[k]).map((k) => RIGHTS_LABELS[k]);
}
