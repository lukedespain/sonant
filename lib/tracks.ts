import type { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { classifyBrief } from '@/lib/brief-kind';
import { catalogPartnerFromBrief } from '@/lib/partners';
import { houseForBrief } from '@/lib/houses';
import { normalizeSound } from '@/lib/sound';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * A composer's own tracks, uploaded without a brief. The audio lives in the
 * submissions bucket under library/<user>/<track>/, and the list of tracks is
 * one JSON file per composer, like project threads.
 *
 * Submitting a track copies its audio into a normal submission, so review,
 * hand-off, and the roster all work exactly as they do for a brief upload.
 */
export type LibraryTrack = {
  id: string;
  title: string;
  storagePath: string;
  genres: string[];
  moods: string[];
  vocals: 'Instrumental' | 'Vocals';
  notes: string;
  createdAt: string;
  /** Every time this track went to a request. */
  sent: { submissionId: string; briefId: string; at: string }[];
};

const INDEX_BUCKET = 'community-tracks';
const indexKey = (userId: string) => `_library/${userId}.json`;
export const libraryPrefix = (userId: string, trackId: string) => `library/${userId}/${trackId}`;
export const TITLE_MAX = 120;
export const NOTES_MAX = 600;

export async function readLibrary(admin: AdminClient, userId: string): Promise<LibraryTrack[]> {
  const { data, error } = await admin.storage.from(INDEX_BUCKET).download(indexKey(userId));
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text()) as unknown;
    return Array.isArray(parsed) ? (parsed as LibraryTrack[]) : [];
  } catch {
    return [];
  }
}

export async function writeLibrary(admin: AdminClient, userId: string, tracks: LibraryTrack[]) {
  const { error } = await admin.storage.from(INDEX_BUCKET).upload(indexKey(userId), JSON.stringify(tracks), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
}

/** Tidy what a composer typed into a track's details. */
export function cleanTrackDetails(input: { title?: unknown; genres?: unknown; moods?: unknown; vocals?: unknown; notes?: unknown }) {
  const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) : '';
  const tags = normalizeSound({ genres: input.genres, moods: input.moods });
  return {
    title,
    genres: tags.genres,
    moods: tags.moods,
    vocals: input.vocals === 'Vocals' ? ('Vocals' as const) : ('Instrumental' as const),
    notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, NOTES_MAX) : '',
  };
}

export type SentStatus = {
  submissionId: string;
  briefId: string;
  briefTitle: string;
  houseName: string;
  status: string;
  at: string;
  exclusive: boolean;
};

export type TrackView = LibraryTrack & {
  sentTo: SentStatus[];
  /** Accepted on exclusive terms, so it cannot go anywhere else. */
  lockedTo: string | null;
};

/** Each track with where it went and how that is going. */
export async function loadLibrary(admin: AdminClient, userId: string): Promise<TrackView[]> {
  const tracks = await readLibrary(admin, userId);
  const ids = tracks.flatMap((t) => t.sent.map((s) => s.submissionId));
  const briefIds = [...new Set(tracks.flatMap((t) => t.sent.map((s) => s.briefId)))];
  const [{ data: subs }, { data: briefs }] = await Promise.all([
    ids.length ? admin.from('submissions').select('id, status').in('id', ids) : Promise.resolve({ data: [] }),
    briefIds.length
      ? admin.from('briefs').select('id, user_id, brief_type, generated_content').in('id', briefIds)
      : Promise.resolve({ data: [] }),
  ]);
  const statusById = new Map(((subs ?? []) as { id: string; status: string }[]).map((s) => [s.id, s.status]));
  const briefById = new Map(
    ((briefs ?? []) as { id: string; user_id: string | null; brief_type: string | null; generated_content: unknown }[]).map((b) => {
      const c = (b.generated_content ?? {}) as { projectTitle?: string; codename?: string };
      const kind = classifyBrief(b);
      return [
        b.id,
        {
          title: c.projectTitle || c.codename || 'Untitled',
          house: houseForBrief(b.generated_content, kind).name,
          exclusive: !!catalogPartnerFromBrief(b.generated_content)?.exclusive,
        },
      ];
    }),
  );

  return tracks
    .map((t) => {
      const sentTo: SentStatus[] = t.sent
        .filter((s) => statusById.has(s.submissionId))
        .map((s) => {
          const b = briefById.get(s.briefId);
          return {
            ...s,
            briefTitle: b?.title ?? 'A brief',
            houseName: b?.house ?? 'Sonant',
            exclusive: !!b?.exclusive,
            status: statusById.get(s.submissionId) ?? 'received',
          };
        });
      const lock = sentTo.find((s) => s.status === 'accepted' && s.exclusive);
      return { ...t, sentTo, lockedTo: lock ? lock.houseName : null };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A short-lived link to play a library track. */
export async function trackAudioUrl(admin: AdminClient, track: LibraryTrack) {
  const { data } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(track.storagePath, 60 * 60 * 6);
  return data?.signedUrl ?? null;
}
