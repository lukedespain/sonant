import type { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { classifyBrief } from '@/lib/brief-kind';
import { catalogPartnerFromBrief } from '@/lib/partners';
import { houseForBrief } from '@/lib/houses';
import { normalizeSound } from '@/lib/sound';
import { joinHouseForBrief } from '@/lib/house-membership';
import { cleanBpm, cleanKey, removeSubmissionDetails, writeSubmissionDetails } from '@/lib/submission-details';
import { freshDownload } from '@/lib/storage-fresh';
import { removeVersionSource, writeVersionSource } from '@/lib/version-source';
import { isOpenCatalog } from '@/lib/open-catalog';
import { MAX_VERSIONS, OPEN_STATUSES, acceptedSend, currentVersion, sendMove, versionOfSend, versionsOf, type TrackSend, type TrackVersion } from '@/lib/track-versions';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * A composer's own tracks, uploaded without a brief. The audio lives in the
 * submissions bucket under library/<user>/<track>/, and the list of tracks is
 * one JSON file per composer, like project threads.
 *
 * Submitting a track copies its audio into a normal submission, so review,
 * hand-off, and the roster all work exactly as they do for a brief upload.
 */
export type TrackRights = {
  /** Written from scratch, not a cover. */
  original: boolean;
  /** No AI-generated music, stems, or vocals. */
  humanMade: boolean;
  /** No uncleared samples or loops. */
  cleared: boolean;
  /** The composer controls the master and the publishing, so one call clears it. */
  oneStop: boolean;
  /** Not signed exclusively anywhere else. */
  notExclusive: boolean;
};

export const RIGHTS_LABELS: Record<keyof TrackRights, string> = {
  original: 'Original',
  humanMade: 'Human-made',
  cleared: 'Cleared',
  oneStop: 'One-stop',
  notExclusive: 'Not signed elsewhere',
};

export type LibraryTrack = {
  id: string;
  title: string;
  /** The current version's file. */
  storagePath: string;
  /** Every version, oldest first, the current one last. Missing until there is a second. */
  versions?: TrackVersion[];
  genres: string[];
  moods: string[];
  /** Null when it is not known yet, like a track brought over from an older submission. */
  vocals: 'Instrumental' | 'Vocals' | null;
  notes: string;
  /** The brief it was written to, often a practice brief. */
  writtenTo?: string | null;
  /** The composer is happy for the Sonant team to pitch it to houses. */
  scout?: boolean;
  /** A DISCO, Drive, Dropbox, or WeTransfer link to the stems. */
  stemsUrl?: string;
  /** The composer says there are no stems, like a solo piano piece. */
  noStems?: boolean;
  bpm?: number | null;
  /** Musical key, like "A minor". */
  key?: string;
  /** What the composer confirmed about the track at upload. */
  rights?: TrackRights;
  createdAt: string;
  /** Every time this track went to a request, or was used as a version on a client project. */
  sent: TrackSend[];
};

const INDEX_BUCKET = 'community-tracks';
const indexKey = (userId: string) => `_library/${userId}.json`;
export const libraryPrefix = (userId: string, trackId: string) => `library/${userId}/${trackId}`;
export const TITLE_MAX = 120;
export const NOTES_MAX = 600;

export async function readLibrary(admin: AdminClient, userId: string): Promise<LibraryTrack[]> {
  const { data, error } = await freshDownload(INDEX_BUCKET, indexKey(userId));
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanRights(raw: unknown): TrackRights {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    original: r.original === true,
    humanMade: r.humanMade === true,
    cleared: r.cleared === true,
    oneStop: r.oneStop === true,
    notExclusive: r.notExclusive === true,
  };
}

/** A brief id from a pasted link or a bare id, or null. */
export function briefIdFrom(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  return m && UUID.test(m) ? m.toLowerCase() : null;
}

export function cleanTrackDetails(input: {
  title?: unknown;
  genres?: unknown;
  moods?: unknown;
  vocals?: unknown;
  notes?: unknown;
  writtenTo?: unknown;
  scout?: unknown;
  stemsUrl?: unknown;
  noStems?: unknown;
  bpm?: unknown;
  key?: unknown;
  rights?: unknown;
}) {
  const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) : '';
  const tags = normalizeSound({ genres: input.genres, moods: input.moods });
  return {
    title,
    genres: tags.genres,
    moods: tags.moods,
    vocals: input.vocals === 'Vocals' ? ('Vocals' as const) : ('Instrumental' as const),
    notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, NOTES_MAX) : '',
    writtenTo: briefIdFrom(input.writtenTo),
    scout: input.scout === true,
    rights: cleanRights(input.rights),
    noStems: input.noStems === true,
    bpm: cleanBpm(input.bpm),
    key: cleanKey(input.key),
    stemsUrl: typeof input.stemsUrl === 'string' && /^https?:\/\/\S+$/.test(input.stemsUrl.trim()) ? input.stemsUrl.trim().slice(0, 500) : '',
  };
}

/** The brief a track was written to, if it exists and is not a private paid brief. */
export async function checkWrittenTo(admin: AdminClient, briefId: string | null) {
  if (!briefId) return null;
  const { data } = await admin.from('briefs').select('id, user_id, brief_type, generated_content').eq('id', briefId).maybeSingle();
  if (!data || classifyBrief(data) === 'client') return null;
  return data.id as string;
}

export type SentStatus = TrackSend & {
  briefTitle: string;
  houseName: string;
  houseSlug: string;
  status: string;
  /** The note the house left with its decision. */
  feedback: string;
  exclusive: boolean;
  /** A version on a client project, not a send to a library brief. */
  project: boolean;
  /** Sonant sent it to the house itself, outside the house's briefs. */
  scouted: boolean;
};

export type TrackView = LibraryTrack & {
  writtenToTitle: string | null;
  sentTo: SentStatus[];
  /** Accepted on exclusive terms, so it cannot go anywhere else. */
  lockedTo: string | null;
  /** The slug of the house it is exclusive to. */
  lockedSlug: string | null;
};

/** Each track with where it went and how that is going. */
export async function loadLibrary(admin: AdminClient, userId: string): Promise<TrackView[]> {
  const tracks = await readLibrary(admin, userId);
  const ids = tracks.flatMap((t) => t.sent.map((s) => s.submissionId));
  const briefIds = [
    ...new Set(tracks.flatMap((t) => [...t.sent.map((s) => s.briefId), ...(t.writtenTo ? [t.writtenTo] : [])])),
  ];
  const [{ data: subs }, { data: briefs }] = await Promise.all([
    ids.length ? admin.from('submissions').select('id, status, feedback').in('id', ids) : Promise.resolve({ data: [] }),
    briefIds.length
      ? admin.from('briefs').select('id, user_id, brief_type, generated_content').in('id', briefIds)
      : Promise.resolve({ data: [] }),
  ]);
  const rows = (subs ?? []) as { id: string; status: string; feedback: string | null }[];
  const statusById = new Map(rows.map((s) => [s.id, s.status]));
  const feedbackById = new Map(rows.map((s) => [s.id, s.feedback?.trim() ?? '']));
  const briefById = new Map(
    ((briefs ?? []) as { id: string; user_id: string | null; brief_type: string | null; generated_content: unknown }[]).map((b) => {
      const c = (b.generated_content ?? {}) as { projectTitle?: string; codename?: string };
      const kind = classifyBrief(b);
      const house = houseForBrief(b.generated_content, kind);
      return [
        b.id,
        {
          title: c.projectTitle || c.codename || 'Untitled',
          house: house.name,
          slug: house.slug,
          project: kind === 'client',
          scouted: isOpenCatalog(b.generated_content),
          // A client picking a version is not a catalog signing, so it never locks the track.
          exclusive: kind === 'catalog' && !!catalogPartnerFromBrief(b.generated_content)?.exclusive,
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
            houseSlug: b?.slug ?? 'sonant',
            exclusive: !!b?.exclusive,
            project: !!b?.project || !!s.project,
            scouted: !!b?.scouted,
            feedback: feedbackById.get(s.submissionId) ?? '',
            status: statusById.get(s.submissionId) ?? 'received',
          };
        });
      const lock = sentTo.find((s) => s.status === 'accepted' && s.exclusive);
      return {
        ...t,
        writtenToTitle: t.writtenTo ? briefById.get(t.writtenTo)?.title ?? null : null,
        sentTo,
        lockedTo: lock ? lock.houseName : null,
        lockedSlug: lock ? lock.houseSlug : null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A short-lived link to play a library track. */
export async function trackAudioUrl(admin: AdminClient, track: Pick<LibraryTrack, 'storagePath'>) {
  const { data } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(track.storagePath, 60 * 60 * 6);
  return data?.signedUrl ?? null;
}

export type SentTrack = {
  submissionId: string;
  track: TrackView;
  briefTitle: string;
  briefContent: unknown;
  version: number;
  /** The brief had an earlier version of it before. */
  rework: boolean;
};

/**
 * Copy a library track into a submission for one library brief. Used when a
 * composer presses Send, and when the Sonant team sends a scouted track.
 *
 * A brief that already has an earlier version gets the new one: in place of
 * the one still waiting, or as a fresh submission if the house passed.
 */
export async function sendLibraryTrack(
  admin: AdminClient,
  params: { userId: string; trackId: string; briefId: string; status: 'received' | 'sent_to_catalog'; byTeam?: boolean },
): Promise<{ error: string } | SentTrack> {
  const views = await loadLibrary(admin, params.userId);
  const track = views.find((t) => t.id === params.trackId);
  if (!track) return { error: 'That track is not in My music.' };
  if (track.lockedTo) return { error: `This track is exclusive to ${track.lockedTo} now, so it cannot go anywhere else.` };
  const move = sendMove(track, params.briefId);
  if (move === 'none' || (params.byTeam && move !== 'new')) {
    return { error: 'That brief already has this track. To send a rework, upload a new version of it first.' };
  }

  const { data: brief } = await admin
    .from('briefs')
    .select('id, user_id, brief_type, generated_content')
    .eq('id', params.briefId)
    .maybeSingle();
  if (!brief || classifyBrief(brief) !== 'catalog') return { error: 'Tracks from My music go to library briefs only.' };
  const c = (brief.generated_content ?? {}) as { projectTitle?: string; codename?: string };
  const version = currentVersion(track);
  const sent = { track, briefTitle: c.projectTitle || c.codename || 'a brief', briefContent: brief.generated_content, version };
  if (move === 'replace') {
    const waiting = track.sentTo.filter((s) => s.briefId === params.briefId && !s.project).at(-1)!;
    const swapped = await replaceWaitingVersion(admin, { userId: params.userId, track, submissionId: waiting.submissionId });
    return 'error' in swapped ? swapped : { ...sent, submissionId: waiting.submissionId, rework: true };
  }
  if (isOpenCatalog(brief.generated_content) && !params.byTeam) return { error: 'That brief is not open.' };

  const submissionId = crypto.randomUUID();
  const fileName = track.storagePath.split('/').pop() ?? 'track.mp3';
  const dest = `${submissionId}/${fileName}`;
  const { error: copyError } = await admin.storage.from(SUBMISSION_BUCKET).copy(track.storagePath, dest);
  if (copyError) {
    console.error('Copying library track failed', copyError);
    return { error: 'Could not send the track. Try again.' };
  }
  const { error: dbError } = await admin
    .from('submissions')
    .insert({ id: submissionId, user_id: params.userId, brief_id: params.briefId, status: params.status });
  if (dbError) {
    await admin.storage.from(SUBMISSION_BUCKET).remove([dest]);
    return { error: 'Could not record the submission. Try again.' };
  }

  // Re-read so a change made in another tab is not lost.
  const library = await readLibrary(admin, params.userId);
  try {
    await writeLibrary(
      admin,
      params.userId,
      library.map((t) =>
        t.id === params.trackId ? { ...t, sent: [...t.sent, { submissionId, briefId: params.briefId, at: new Date().toISOString(), ...(version > 1 ? { version } : {}) }] } : t,
      ),
    );
  } catch (error) {
    console.error('Recording library send failed', error);
  }
  await joinHouseForBrief(admin, params.userId, brief.generated_content);
  return { ...sent, submissionId, rework: move === 'resend' };
}

/**
 * Put the track's current version in place of an earlier one a house has not
 * decided on yet. The submission stays the same one, so the house keeps a
 * single track in its queue. The earlier version stays on the track.
 */
async function replaceWaitingVersion(
  admin: AdminClient,
  params: { userId: string; track: LibraryTrack; submissionId: string },
): Promise<{ error: string } | { ok: true }> {
  const { track, submissionId } = params;
  const failed = { error: 'Could not send the new version. Try again.' };
  const bucket = admin.storage.from(SUBMISSION_BUCKET);
  const { data: row } = await admin.from('submissions').select('status, feedback').eq('id', submissionId).maybeSingle();
  if (!row || !OPEN_STATUSES.includes(row.status as string)) {
    return { error: 'The house just decided on the last version. Reload the page to see what they said.' };
  }
  const feedback = ((row.feedback as string | null) ?? '').trim();

  const { data: before } = await bucket.list(submissionId, { limit: 20 });
  const old = (before ?? []).filter((o) => o.name).map((o) => `${submissionId}/${o.name}`);
  const dest = `${submissionId}/${track.storagePath.split('/').pop() ?? 'track.mp3'}`;
  if (old.includes(dest)) return failed;
  const { error: copyError } = await bucket.copy(track.storagePath, dest);
  if (copyError) {
    console.error('Copying a new version failed', copyError);
    return failed;
  }

  // Record it before the old copy goes, so a failure here can be undone.
  const version = currentVersion(track);
  const at = new Date().toISOString();
  try {
    const library = await readLibrary(admin, params.userId);
    await writeLibrary(
      admin,
      params.userId,
      library.map((t) =>
        t.id !== track.id
          ? t
          : {
              ...t,
              sent: t.sent.map((s) =>
                s.submissionId !== submissionId
                  ? s
                  : {
                      ...s,
                      version,
                      versionAt: at,
                      earlier: [...(s.earlier ?? []), { version: versionOfSend(s), at: s.versionAt ?? s.at, ...(feedback ? { feedback } : {}) }],
                    },
              ),
            },
      ),
    );
  } catch (error) {
    console.error('Recording a new version failed', error);
    await bucket.remove([dest]);
    return failed;
  }
  if (old.length) {
    const { error } = await bucket.remove(old);
    if (error) console.error('Removing the replaced version failed', submissionId, error);
  }
  // The note was about the earlier version, which now carries it.
  if (feedback) await admin.from('submissions').update({ feedback: null }).eq('id', submissionId).in('status', OPEN_STATUSES);
  return { ok: true };
}

/** Whether a track can take another version, or why not. */
export function versionProblem(track: TrackView): string | null {
  const taken = acceptedSend(track.sentTo);
  if (taken) return `${taken.houseName} accepted this track, so its files change through the files link now.`;
  if (versionsOf(track).length >= MAX_VERSIONS) return `A track holds ${MAX_VERSIONS} versions. Upload this one as a new track.`;
  return null;
}

/** Add an uploaded file to a track as its new version. Nothing is sent. */
export async function addTrackVersion(
  admin: AdminClient,
  params: { userId: string; trackId: string; storagePath: string; note: string },
): Promise<{ error: string } | { version: number; already: boolean }> {
  const track = (await loadLibrary(admin, params.userId)).find((t) => t.id === params.trackId);
  if (!track) return { error: 'That track is not in My music.' };
  const existing = versionsOf(track).find((v) => v.storagePath === params.storagePath);
  if (existing) return { version: existing.n, already: true };
  const problem = versionProblem(track);
  if (problem) return { error: problem };

  const n = currentVersion(track) + 1;
  const added: TrackVersion = { n, storagePath: params.storagePath, at: new Date().toISOString(), ...(params.note ? { note: params.note } : {}) };
  const library = await readLibrary(admin, params.userId);
  await writeLibrary(
    admin,
    params.userId,
    library.map((t) => (t.id === track.id ? { ...t, storagePath: added.storagePath, versions: [...versionsOf(t), added] } : t)),
  );
  return { version: n, already: false };
}

export type OtherSend = { submissionId: string; briefTitle: string; houseName: string };

/**
 * The track a submission was sent from, and its other sends still waiting on
 * another house. Sends to the same house stay: the track is going there anyway.
 */
export function openSendsBesides(views: TrackView[], submissionId: string): OtherSend[] {
  const track = views.find((t) => t.sent.some((s) => s.submissionId === submissionId));
  if (!track) return [];
  const signedTo = track.sentTo.find((s) => s.submissionId === submissionId)?.houseSlug;
  return track.sentTo
    .filter((s) => s.submissionId !== submissionId && s.houseSlug !== signedTo && OPEN_STATUSES.includes(s.status))
    .map((s) => ({ submissionId: s.submissionId, briefTitle: s.briefTitle, houseName: s.houseName }));
}

/**
 * Once a composer signs a track over exclusively, its other sends cannot be
 * accepted anywhere else, so they come out of those houses' queues.
 */
export async function withdrawOtherSends(admin: AdminClient, userId: string, submissionId: string): Promise<OtherSend[]> {
  const others = openSendsBesides(await loadLibrary(admin, userId), submissionId);
  if (!others.length) return [];
  const { data, error } = await admin
    .from('submissions')
    .update({ status: 'withdrawn' })
    .in('id', others.map((o) => o.submissionId))
    .eq('user_id', userId)
    .in('status', OPEN_STATUSES)
    .select('id');
  if (error) {
    console.error('Withdrawing other sends failed', error);
    return [];
  }
  const done = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  return others.filter((o) => done.has(o.submissionId));
}

/** A track can be a version on a house's client project if it is not exclusive to another house. */
export function usableForHouse(track: Pick<TrackView, 'lockedSlug'>, houseSlug: string) {
  return !track.lockedSlug || track.lockedSlug === houseSlug;
}

const LINK = /^https?:\/\/\S+$/;

/**
 * Use a track from My music as a version on a client project: the cut the
 * composer uploaded (already in storage under the submission id), or the
 * track as it is. The version keeps the track's sound, stems, and a pointer to
 * its signed send so the house sees its ISRC, ISWC, and writers.
 */
export async function addProjectVersionFromTrack(
  admin: AdminClient,
  params: { userId: string; trackId: string; projectId: string; houseSlug: string; laybackUrl: string; cut?: { submissionId: string; storagePath: string } },
): Promise<{ error: string } | { submissionId: string; fileName: string; track: TrackView }> {
  const views = await loadLibrary(admin, params.userId);
  const track = views.find((t) => t.id === params.trackId);
  if (!track) return { error: 'That track is not in My music.' };
  if (!usableForHouse(track, params.houseSlug)) {
    return { error: `This track is exclusive to ${track.lockedTo}, so it cannot go on another house's project.` };
  }
  const layback = params.laybackUrl.trim();
  if (layback && !LINK.test(layback)) return { error: 'The picture link needs to start with https://' };

  let submissionId: string;
  let storagePath: string;
  if (params.cut) {
    submissionId = params.cut.submissionId;
    storagePath = params.cut.storagePath;
    if (!UUID.test(submissionId) || !storagePath.startsWith(`${submissionId}/`) || storagePath.includes('..')) {
      return { error: 'Unexpected upload location.' };
    }
    const { data: listed } = await admin.storage.from(SUBMISSION_BUCKET).list(submissionId, { limit: 100 });
    if (!listed?.some((o) => o.name === storagePath.slice(submissionId.length + 1))) {
      return { error: 'We never received the cut. Please try the upload again.' };
    }
  } else {
    submissionId = crypto.randomUUID();
    storagePath = `${submissionId}/${track.storagePath.split('/').pop() ?? 'track.mp3'}`;
    const { error } = await admin.storage.from(SUBMISSION_BUCKET).copy(track.storagePath, storagePath);
    if (error) {
      console.error('Copying library track to a project failed', error);
      return { error: 'Could not add the track. Try again.' };
    }
  }

  const { error: dbError } = await admin
    .from('submissions')
    .insert({ id: submissionId, user_id: params.userId, brief_id: params.projectId, status: 'received' });
  if (dbError) {
    if (dbError.code === '23505') return { error: 'That version is already on the project.' };
    if (!params.cut) await admin.storage.from(SUBMISSION_BUCKET).remove([storagePath]);
    return { error: 'Could not record the version. Try again.' };
  }

  const signed = track.sentTo.find((s) => s.status === 'accepted' && !s.project);
  try {
    await writeSubmissionDetails(admin, submissionId, {
      genres: track.genres,
      moods: track.moods,
      vocals: track.vocals ?? undefined,
      bpm: track.bpm ?? null,
      key: track.key ?? '',
      notes: track.notes,
      stemsUrl: track.stemsUrl,
      noStems: track.noStems,
    });
  } catch (error) {
    console.error('Saving project version details failed', error);
  }
  try {
    await writeVersionSource(admin, submissionId, {
      trackId: track.id,
      trackTitle: track.title,
      signedSubmissionId: signed?.submissionId ?? null,
      laybackUrl: layback || null,
    });
  } catch (error) {
    console.error('Saving where the project version came from failed', error);
  }

  const library = await readLibrary(admin, params.userId);
  try {
    await writeLibrary(
      admin,
      params.userId,
      library.map((t) =>
        t.id === params.trackId
          ? { ...t, sent: [...t.sent, { submissionId, briefId: params.projectId, at: new Date().toISOString(), project: true }] }
          : t,
      ),
    );
  } catch (error) {
    console.error('Recording project version on the track failed', error);
  }
  return { submissionId, fileName: storagePath.slice(submissionId.length + 1), track };
}

/**
 * A composer takes back a demo on a client project before the house sends it to
 * the client: the file, the record, and the send on the track in My music.
 */
export async function deleteProjectVersion(
  admin: AdminClient,
  params: { userId: string; projectId: string; submissionId: string },
): Promise<{ ok: true } | { error: string; status: number }> {
  const { data: row } = await admin
    .from('submissions')
    .select('id, user_id, brief_id, status')
    .eq('id', params.submissionId)
    .maybeSingle();
  const sub = row as { id: string; user_id: string; brief_id: string; status: string } | null;
  if (!sub || sub.user_id !== params.userId || sub.brief_id !== params.projectId) return { error: 'Demo not found.', status: 404 };
  if (sub.status !== 'received') return { error: 'The house already sent this demo to the client, so it stays.', status: 400 };

  const { error } = await admin.from('submissions').delete().eq('id', sub.id);
  if (error) {
    console.error('Deleting project version failed', error);
    return { error: 'Could not delete the demo. Try again.', status: 500 };
  }

  const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(sub.id, { limit: 100 });
  const files = (objects ?? []).filter((o) => o.name).map((o) => `${sub.id}/${o.name}`);
  if (files.length) await admin.storage.from(SUBMISSION_BUCKET).remove(files);
  await Promise.all([removeSubmissionDetails(admin, sub.id), removeVersionSource(admin, sub.id)]).catch((e) =>
    console.error('Cleaning up a deleted version failed', e),
  );

  const library = await readLibrary(admin, params.userId);
  if (library.some((t) => t.sent.some((x) => x.submissionId === sub.id))) {
    await writeLibrary(
      admin,
      params.userId,
      library.map((t) => ({ ...t, sent: t.sent.filter((x) => x.submissionId !== sub.id) })),
    );
  }
  return { ok: true };
}

export type ScoutTrack = TrackView & { userId: string; composerName: string; composerEmail: string };

/** Everyone who has at least one track in My music. */
export async function listLibraryOwners(admin: AdminClient): Promise<string[]> {
  const { data: files } = await admin.storage.from(INDEX_BUCKET).list('_library', { limit: 1000 });
  return (files ?? []).map((f) => f.name.replace(/\.json$/, '')).filter((id) => UUID.test(id));
}

/** Every track a composer opted in to be pitched by the Sonant team. Admin only. */
export async function loadScoutTracks(admin: AdminClient): Promise<ScoutTrack[]> {
  const userIds = await listLibraryOwners(admin);
  const out: ScoutTrack[] = [];
  for (const userId of userIds) {
    const raw = await readLibrary(admin, userId);
    if (!raw.some((t) => t.scout)) continue;
    const [views, { data: profile }, { data: u }] = await Promise.all([
      loadLibrary(admin, userId),
      admin.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
      admin.auth.admin.getUserById(userId),
    ]);
    const composerName = (profile as { full_name?: string | null } | null)?.full_name?.trim() || u.user?.email || 'A composer';
    for (const t of views) {
      // Signed exclusively: it lives in that house's catalog now, so there is nothing left to scout.
      if (t.scout && !t.lockedTo) out.push({ ...t, userId, composerName, composerEmail: u.user?.email ?? '' });
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
