import type { createAdminClient } from '@/lib/supabase/admin';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { catalogPartnerById, catalogPartnerFromBrief } from '@/lib/partners';
import { houseForBrief } from '@/lib/houses';
import { readHandoffs, readRights } from '@/lib/handoff';
import { readCatalogLinks } from '@/lib/catalog-links';
import { readTrackTags } from '@/lib/track-tags';
import { readLibrary, type LibraryTrack } from '@/lib/tracks';
import { readSubmissionDetailsMany } from '@/lib/submission-details';
import { readSplitsMany, summarizeSplits, type SplitsSummary } from '@/lib/splits';
import type { AdminHandoff, ComposerTrackInfo } from '@/components/AdminSubmissionCard';
import { stemsState } from '@/lib/submission-details';
import { rightsList, type TrackInfo } from '@/lib/track-info';
import { readFileChangesMany } from '@/lib/track-files';
import { buildRecord } from '@/lib/track-record';
import { supersededSends, versionOfSend, versionsOf } from '@/lib/track-versions';

type Admin = ReturnType<typeof createAdminClient>;

type BriefContent = { codename?: string; projectTitle?: string; kind?: string } | null;

/** Somewhere else the same track went, for "where it went" in the track panel. */
export type ReviewSend = {
  submissionId: string;
  briefId: string;
  briefName: string;
  isClient: boolean;
  /** Sonant sent the track to the house itself, not through one of the house's briefs. */
  scouted: boolean;
  /** The version that went: its file name on a client project, its number for a reworked track. */
  version: string | null;
  status: string;
  at: string;
};

/** One version of a track this brief has had, oldest first. */
export type ReviewVersion = {
  n: number;
  at: string;
  /** What the composer says changed. */
  note: string;
  /** What the house wrote about it. */
  feedback: string;
  /** The one this submission holds. */
  current: boolean;
  passed: boolean;
  audioUrl: string | null;
};

/** One submitted track, with everything a house needs to judge and file it. */
export type ReviewItem = {
  id: string;
  briefId: string;
  projectName: string;
  isClient: boolean;
  /** The house the track was sent to. */
  catalogId: string;
  composerId: string;
  composerEmail: string;
  composerName: string;
  /** The track's name: its title in My music, or the file name. */
  trackTitle: string;
  status: string;
  feedback: string | null;
  createdAt: string;
  submittedAt: string;
  delivery: 'upload' | 'disco';
  discoInboxUrl: string | null;
  deliveryConfirmedAt: string | null;
  audioUrl: string | null;
  audioName: string | null;
  downloadHref: string | null;
  playlistHref: string | null;
  handoff: AdminHandoff | null;
  composerInfo: ComposerTrackInfo | null;
  briefGenres: string[];
  briefMoods: string[];
  savedTags: { genres: string[]; moods: string[] } | null;
  catalogLink: string | null;
  splits: SplitsSummary | null;
  /** The other briefs this same track went to, this one included. */
  sends: ReviewSend[];
  /** Sonant scouted it to the house rather than it coming in on one of the house's briefs. */
  scouted: boolean;
  /** Every version this brief has had, when there is more than one. */
  versions: ReviewVersion[];
  /** Passed on, and a later version has come in since. */
  superseded: boolean;
  /** The track's DNA, in the same shape composers see in My music. The house edits it once accepted. */
  dna: TrackInfo;
};

function isClientBrief(briefType: string | null | undefined, content: BriefContent) {
  return briefType === 'client' || content?.kind === 'client';
}

function projectName(content: BriefContent, isClient: boolean) {
  if (isClient && content?.projectTitle) return content.projectTitle;
  return content?.projectTitle ?? content?.codename ?? 'Untitled';
}

function namesMatch(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  const strip = (value: string) => value.replace(/\.[^/.]+$/, '').trim().toLowerCase();
  return strip(a) === strip(b);
}

async function signedSubmissionAudio(admin: Admin, submissionId: string) {
  const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(submissionId, { limit: 20 });
  const file = (objects ?? []).find((entry) => entry.name && !entry.name.endsWith('/'));
  if (!file) return null;
  const { data } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(`${submissionId}/${file.name}`, 60 * 60 * 6);
  if (!data?.signedUrl) return null;
  return { url: data.signedUrl, name: file.name };
}

type SubmissionRow = {
  id: string;
  brief_id: string;
  user_id: string;
  status: string;
  feedback: string | null;
  created_at: string;
  delivery?: string | null;
  disco_inbox_url?: string | null;
  delivery_confirmed_at?: string | null;
};

type BriefInfo = { isClient: boolean; name: string; catalogId: string; genres: string[]; moods: string[] };

async function loadBriefs(admin: Admin, ids: string[]): Promise<Record<string, BriefInfo>> {
  if (!ids.length) return {};
  const { data } = await admin.from('briefs').select('id, brief_type, genres, moods, generated_content').in('id', ids);
  return Object.fromEntries(
    ((data ?? []) as { id: string; brief_type?: string | null; genres?: string[] | null; moods?: string[] | null; generated_content: BriefContent }[]).map(
      (b) => {
        const client = isClientBrief(b.brief_type, b.generated_content);
        return [
          b.id,
          {
            isClient: client,
            name: projectName(b.generated_content, client),
            // Client projects name their house in their own field.
            catalogId: client
              ? (houseForBrief(b.generated_content, 'client').partnerId ?? 'sonant')
              : (catalogPartnerFromBrief(b.generated_content)?.id ?? 'sonant'),
            genres: b.genres ?? [],
            moods: b.moods ?? [],
          },
        ];
      },
    ),
  );
}

/**
 * Submitted tracks as a house reviews them. With ids, only those; with a
 * partner, only tracks sent to that house's briefs (and only that house's
 * other briefs show under where the track went).
 */
export async function loadReviewItems(admin: Admin, opts: { ids?: string[]; partnerId?: string | null } = {}): Promise<ReviewItem[]> {
  const cols = 'id, brief_id, user_id, status, feedback, created_at, delivery, disco_inbox_url, delivery_confirmed_at';
  let query = admin.from('submissions').select(cols).order('created_at', { ascending: false });
  if (opts.ids) query = query.in('id', opts.ids.length ? opts.ids : ['00000000-0000-0000-0000-000000000000']);
  const full = await query;
  let data = full.data as SubmissionRow[] | null;
  if (full.error) {
    let fb = admin.from('submissions').select('id, brief_id, user_id, status, feedback, created_at').order('created_at', { ascending: false });
    if (opts.ids) fb = fb.in('id', opts.ids.length ? opts.ids : ['00000000-0000-0000-0000-000000000000']);
    data = (await fb).data as SubmissionRow[] | null;
  }
  // A track withdrawn after the composer signed it to an exclusive house is no longer this house's to review.
  const rows = (data ?? []).filter((r) => r.status !== 'withdrawn');
  const userIds = [...new Set(rows.map((s) => s.user_id))];

  const [{ data: profiles }, briefMap, { data: playlistTracks }] = await Promise.all([
    userIds.length ? admin.from('profiles').select('id, full_name, email').in('id', userIds) : Promise.resolve({ data: [] }),
    loadBriefs(admin, [...new Set(rows.map((s) => s.brief_id))]),
    userIds.length
      ? admin.from('community_tracks').select('id, user_id, brief_id, file_name, file_url').in('user_id', userIds)
      : Promise.resolve({ data: [] }),
  ]);


  const profileMap = Object.fromEntries(
    ((profiles ?? []) as { id: string; full_name: string | null; email: string | null }[]).map((p) => [
      p.id,
      { name: p.full_name ?? '', email: p.email ?? 'unknown' },
    ]),
  );

  type PlaylistTrack = { id: string; user_id: string; brief_id: string; file_name: string | null; file_url: string | null };
  const playlist = (playlistTracks ?? []) as PlaylistTrack[];
  function matchPlaylist(userId: string, briefId: string, fileName?: string | null) {
    const same = playlist.filter((track) => track.user_id === userId && track.brief_id === briefId);
    if (fileName) {
      const named = same.find((track) => namesMatch(track.file_name, fileName));
      if (named) return named;
    }
    return same[0] ?? null;
  }

  const owners = [...new Set(rows.filter((r) => r.status !== 'not_accepted').map((r) => r.user_id))];
  const authUsers = Object.fromEntries(
    await Promise.all(owners.map(async (id) => [id, (await admin.auth.admin.getUserById(id)).data?.user ?? null] as const)),
  );
  // The house a track belongs to: the one it signs with, or else the brief's.
  const houseOf = (r: SubmissionRow) =>
    catalogPartnerById(readHandoffs(authUsers[r.user_id]?.app_metadata)[r.id]?.catalogId)?.id ?? briefMap[r.brief_id]?.catalogId ?? 'sonant';
  const scoped = opts.partnerId ? rows.filter((r) => houseOf(r) === opts.partnerId) : rows;
  const allOwners = [...new Set(scoped.map((r) => r.user_id))];
  function handoffFor(sub: SubmissionRow): AdminHandoff | null {
    if (sub.status !== 'accepted') return null;
    const owner = authUsers[sub.user_id];
    const record = readHandoffs(owner?.app_metadata)[sub.id];
    if (!record?.offeredAt) return null;
    return {
      agreedAt: record.agreedAt ?? null,
      stemsUrl: record.stemsUrl ?? null,
      humanMade: record.humanMade === true,
      noStems: record.noStems === true,
      rights: record.agreedAt ? readRights(owner?.user_metadata) : null,
    };
  }

  const audioBySubmission = Object.fromEntries(
    await Promise.all(
      scoped.filter((sub) => sub.delivery !== 'disco').map(async (sub) => [sub.id, await signedSubmissionAudio(admin, sub.id)] as const),
    ),
  );

  const catalogLinks = await readCatalogLinks(admin, scoped.filter((r) => r.status === 'accepted').map((r) => r.id));

  // What the composer says about each track: from the track in My music it
  // was sent from, or from the details they added to the submission itself.
  const libraries = await Promise.all(allOwners.map((id) => readLibrary(admin, id)));
  const fromLibrary = new Map<string, LibraryTrack>();
  for (const lib of libraries) for (const t of lib) for (const s of t.sent) fromLibrary.set(s.submissionId, t);
  const submissionDetails = await readSubmissionDetailsMany(
    admin,
    scoped.filter((r) => r.status !== 'not_accepted' && !fromLibrary.has(r.id)).map((r) => r.id),
  );
  const signedIds = scoped.filter((r) => r.status === 'accepted' && handoffFor(r)?.agreedAt).map((r) => r.id);
  const [splitsBySubmission, fileChanges] = await Promise.all([readSplitsMany(admin, signedIds), readFileChangesMany(signedIds)]);
  function composerInfoFor(sub: SubmissionRow, handoff: AdminHandoff | null): ComposerTrackInfo | null {
    const t = fromLibrary.get(sub.id);
    const d = submissionDetails[sub.id];
    const base = t
      ? { genres: t.genres, moods: t.moods, vocals: t.vocals, bpm: t.bpm ?? null, key: t.key ?? '', notes: t.notes, stemsUrl: t.stemsUrl || null, noStems: !!t.noStems }
      : d
        ? { genres: d.genres ?? [], moods: d.moods ?? [], vocals: d.vocals ?? null, bpm: d.bpm ?? null, key: d.key ?? '', notes: d.notes ?? '', stemsUrl: d.stemsUrl ?? null, noStems: !!d.noStems }
        : null;
    if (handoff?.agreedAt) {
      return { ...(base ?? { genres: [], moods: [], vocals: null, bpm: null, key: '', notes: '' }), stemsUrl: handoff.stemsUrl, noStems: handoff.noStems };
    }
    return base;
  }

  // Where else each track went. Sends outside the rows loaded here are looked up.
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const siblingIds = [...new Set(scoped.flatMap((r) => fromLibrary.get(r.id)?.sent.map((s) => s.submissionId) ?? []))].filter((id) => !rowById.has(id));
  if (siblingIds.length) {
    const { data: more } = await admin.from('submissions').select('id, brief_id, user_id, status, feedback, created_at').in('id', siblingIds);
    for (const r of (more ?? []) as SubmissionRow[]) rowById.set(r.id, r);
  }
  const missingBriefs = [...rowById.values()].map((r) => r.brief_id).filter((id) => !briefMap[id]);
  Object.assign(briefMap, await loadBriefs(admin, [...new Set(missingBriefs)]));
  // Client project versions are named by their file.
  const clientSendIds = [...rowById.values()].filter((r) => briefMap[r.brief_id]?.isClient).map((r) => r.id);
  const versionNames = Object.fromEntries(
    await Promise.all(
      clientSendIds.map(async (id) => {
        if (audioBySubmission[id]) return [id, audioBySubmission[id]!.name] as const;
        const { data: objects } = await admin.storage.from(SUBMISSION_BUCKET).list(id, { limit: 5 });
        return [id, (objects ?? []).find((o) => o.name && !o.name.endsWith('/'))?.name ?? null] as const;
      }),
    ),
  );
  const isScouted = (r: SubmissionRow) => houseOf(r) !== (briefMap[r.brief_id]?.catalogId ?? 'sonant');
  function sendsFor(sub: SubmissionRow): ReviewSend[] {
    const track = fromLibrary.get(sub.id);
    const reworked = new Map((track?.versions?.length ? track.sent : []).filter((s) => !s.project).map((s) => [s.submissionId, `Version ${versionOfSend(s)}`]));
    const ids = track?.sent.map((s) => s.submissionId) ?? [sub.id];
    return ids
      .map((id) => rowById.get(id))
      .filter((r): r is SubmissionRow => !!r && r.status !== 'withdrawn')
      .filter((r) => !opts.partnerId || houseOf(r) === opts.partnerId)
      .map((r) => ({
        submissionId: r.id,
        briefId: r.brief_id,
        briefName: isScouted(r) ? 'Scouted by Sonant' : (briefMap[r.brief_id]?.name ?? 'Untitled'),
        isClient: !!briefMap[r.brief_id]?.isClient,
        scouted: isScouted(r),
        version: versionNames[r.id]?.replace(/\.[^/.]+$/, '') ?? reworked.get(r.id) ?? null,
        status: r.status,
        at: r.created_at,
      }))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  // Versions the brief has had: earlier sends of the same track, and ones replaced while they waited.
  async function versionsFor(sub: SubmissionRow): Promise<ReviewVersion[]> {
    const track = fromLibrary.get(sub.id);
    if (!track) return [];
    const files = new Map(versionsOf(track).map((v) => [v.n, v]));
    const held = track.sent
      .filter((s) => !s.project && s.briefId === sub.brief_id)
      .flatMap((s) => [
        ...(s.earlier ?? []).map((e) => ({ n: e.version, at: e.at, feedback: e.feedback ?? '', current: false, passed: false })),
        {
          n: versionOfSend(s),
          at: s.versionAt ?? s.at,
          feedback: rowById.get(s.submissionId)?.feedback?.trim() ?? '',
          current: s.submissionId === sub.id,
          passed: rowById.get(s.submissionId)?.status === 'not_accepted',
        },
      ]);
    if (held.length < 2) return [];
    return Promise.all(
      held.map(async (v) => {
        const file = files.get(v.n);
        const { data } = file ? await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(file.storagePath, 60 * 60 * 6) : { data: null };
        return { ...v, note: file?.note ?? '', audioUrl: (v.current && audioBySubmission[sub.id]?.url) || (data?.signedUrl ?? null) };
      }),
    );
  }
  const versionsBySubmission = new Map(await Promise.all(scoped.map(async (sub) => [sub.id, await versionsFor(sub)] as const)));

  return scoped.map((sub) => {
    const versions = versionsBySubmission.get(sub.id) ?? [];
    const brief = briefMap[sub.brief_id] ?? { isClient: false, name: 'Untitled', catalogId: 'sonant', genres: [], moods: [] };
    const delivery: 'upload' | 'disco' = sub.delivery === 'disco' ? 'disco' : 'upload';
    const signed = audioBySubmission[sub.id] ?? null;
    const playlistHit = matchPlaylist(sub.user_id, sub.brief_id, signed?.name);
    const handoff = handoffFor(sub);
    const audioName = signed?.name || playlistHit?.file_name || null;
    const info = composerInfoFor(sub, handoff);
    const savedTags = readTrackTags(authUsers[sub.user_id]?.app_metadata)[sub.id] ?? null;
    const lib = fromLibrary.get(sub.id);
    const trackTitle = lib?.title || audioName?.replace(/\.[^/.]+$/, '') || (delivery === 'disco' ? 'Disco delivery' : 'Untitled track');
    const scouted = isScouted(sub);
    const stems = { stemsUrl: info?.stemsUrl ?? null, noStems: info?.noStems ?? false };
    return {
      id: sub.id,
      briefId: sub.brief_id,
      projectName: scouted ? 'Scouted by Sonant' : brief.name,
      isClient: brief.isClient,
      catalogId: houseOf(sub),
      composerId: sub.user_id,
      composerEmail: profileMap[sub.user_id]?.email ?? 'unknown',
      composerName: profileMap[sub.user_id]?.name ?? '',
      trackTitle,
      status: sub.status,
      feedback: sub.feedback ?? null,
      createdAt: sub.created_at,
      submittedAt: new Date(sub.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      delivery,
      discoInboxUrl: sub.disco_inbox_url ?? null,
      deliveryConfirmedAt: sub.delivery_confirmed_at ?? null,
      audioUrl: signed?.url ?? playlistHit?.file_url ?? null,
      audioName,
      downloadHref: signed ? `/api/admin/submissions/${sub.id}/download` : (playlistHit?.file_url ?? null),
      playlistHref: playlistHit ? `/briefs/${sub.brief_id}#playlist` : null,
      handoff,
      composerInfo: info,
      briefGenres: brief.genres,
      briefMoods: brief.moods,
      savedTags,
      catalogLink: catalogLinks[sub.id]?.url ?? null,
      splits: summarizeSplits(splitsBySubmission.get(sub.id)),
      sends: sendsFor(sub),
      scouted,
      versions,
      superseded: sub.status === 'not_accepted' && !!lib && supersededSends(lib.sent).has(sub.id),
      dna: {
        endpoint: `/api/admin/track-dna/${sub.id}`,
        pageHref: null,
        title: trackTitle,
        genres: savedTags?.genres ?? info?.genres ?? [],
        moods: savedTags?.moods ?? info?.moods ?? [],
        taggedBy: null,
        vocals: info?.vocals ?? null,
        bpm: info?.bpm ?? null,
        key: info?.key ?? '',
        notes: info?.notes ?? '',
        stems: stemsState(stems),
        stemsUrl: stems.stemsUrl,
        signed: !!handoff?.agreedAt,
        record: brief.isClient
          ? undefined
          : buildRecord({
              sentAt: sub.created_at,
              versions: versions.slice(0, versions.findIndex((v) => v.current) + 1),
              to: scouted ? 'the house, scouted by Sonant' : brief.name,
              acceptedAt: sub.status === 'accepted' ? readHandoffs(authUsers[sub.user_id]?.app_metadata)[sub.id]?.offeredAt || null : null,
              declined: sub.status === 'not_accepted',
              signedAt: handoff?.agreedAt ?? null,
              catalogName: catalogPartnerById(houseOf(sub))?.name ?? 'Sonant',
              humanMade: !!handoff?.humanMade,
              stemsUrl: stems.stemsUrl,
              noStems: stems.noStems,
              splits: splitsBySubmission.get(sub.id) ?? null,
              fileChanges: fileChanges.get(sub.id) ?? [],
              catalogLink: catalogLinks[sub.id] ?? null,
            }),
        rights: rightsList(lib?.rights),
        fileName: audioName,
        addedAt: sub.created_at,
        lockedNote: sub.status === 'accepted' ? null : 'What the composer gave. Accept the track to edit it.',
      },
    };
  });
}
