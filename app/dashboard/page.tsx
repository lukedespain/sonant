import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminView } from '@/lib/admin-view';
import { listNotifications } from '@/lib/notifications';
import { classifyBrief } from '@/lib/brief-kind';
import {
  VERIFICATION_THRESHOLD,
  countAcceptedCatalogSubmissions,
  isVerifiedComposer,
  readVerifiedOverride,
} from '@/lib/verification';
import type { SubmissionItem } from '@/components/SubmissionHistory';
import { readHandoffs, readRights } from '@/lib/handoff';
import { catalogPartnerById } from '@/lib/partners';
import { houseForBrief } from '@/lib/houses';
import { loadLibrary, openSendsBesides } from '@/lib/tracks';
import { currentVersion, supersededSends, versionOfSend, versionsInfo } from '@/lib/track-versions';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { trackFit } from '@/lib/fit';
import type { LibraryRow } from './DashboardView';
import { submissionFileName } from '@/lib/submission-files';
import { readFileChangesMany } from '@/lib/track-files';
import { fileChangeEntries } from '@/lib/track-record';
import { readSubmissionDetailsMany, stemsFor, stemsState } from '@/lib/submission-details';
import { readTrackTags } from '@/lib/track-tags';
import { rightsList, type TrackInfo } from '@/lib/track-info';
import { readCatalogLinks } from '@/lib/catalog-links';
import DashboardView from './DashboardView';
import { GENRE_OPTIONS, MOOD_OPTIONS, mergeOptions, readSound } from '@/lib/sound';
import type { Offer } from './OfferCard';
import { readCollaborators, readSplitsMany, summarizeSplits } from '@/lib/splits';
import { briefArtText } from '@/lib/brief-art';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard');

  const { tab } = await searchParams;
  const admin = createAdminClient();
  const isAdmin = await isAdminView(user);

  const [{ data: profile }, notifications, { data: rawSubmissions }, acceptedCount, override] = await Promise.all([
    admin.from('profiles').select('full_name, email').eq('id', user.id).single(),
    listNotifications(admin, user.id),
    admin
      .from('submissions')
      .select('id, brief_id, status, feedback, created_at, delivery')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    countAcceptedCatalogSubmissions(admin, user.id),
    readVerifiedOverride(admin, user.id),
  ]);

  const rows = rawSubmissions ?? [];
  const fileNames = Object.fromEntries(
    await Promise.all(
      rows
        .filter((s) => (s as { delivery?: string }).delivery !== 'disco')
        .map(async (s) => [s.id as string, await submissionFileName(admin, s.id as string)] as const)
    )
  );
  const briefIds = [...new Set(rows.map((s) => s.brief_id as string))];
  const { data: briefs } = briefIds.length
    ? await admin.from('briefs').select('id, user_id, generated_content, brief_type').in('id', briefIds)
    : { data: [] };
  const briefMap = Object.fromEntries(
    (briefs ?? []).map((b) => {
      const content = b.generated_content as { codename?: string; projectTitle?: string; imageUrl?: string } | null;
      return [
        b.id,
        {
          name: content?.projectTitle || content?.codename || 'Untitled',
          kind: classifyBrief(b),
          image: content?.imageUrl ?? null,
          art: briefArtText(content),
          house: houseForBrief(content, classifyBrief(b)).name,
        },
      ];
    })
  );

  const handoffs = readHandoffs(user.app_metadata);
  // Splits exist only once a composer signs an accepted track on.
  const signedIds = rows.filter((s) => s.status === 'accepted' && handoffs[s.id as string]?.agreedAt).map((s) => s.id as string);
  const [catalogLinks, savedDetails, splitsBySubmission, fileChanges] = await Promise.all([
    readCatalogLinks(admin, rows.filter((s) => s.status === 'accepted').map((s) => s.id as string)),
    readSubmissionDetailsMany(admin, rows.map((s) => s.id as string)),
    readSplitsMany(admin, signedIds),
    readFileChangesMany(signedIds),
  ]);
  const houseTags = readTrackTags(user.app_metadata);
  // Signed to a house on exclusive terms: that house runs the track's DNA from here.
  const lockedHouse = (id: string, status: string) => {
    const h = handoffs[id];
    if (status !== 'accepted' || !h?.agreedAt) return null;
    const partner = catalogPartnerById(h.catalogId);
    return partner?.exclusive ? partner.name : null;
  };
  const managedNote = (house: string | null) => (house ? `${house} manages this track now. Ask them if something needs changing.` : null);
  // The record for a track sent straight to a request. Tags fall back to the
  // ones the house gave it when it was accepted.
  const directInfo = (id: string, fileName: string | null, house: string | undefined, at: string): TrackInfo => {
    const d = savedDetails[id] ?? {};
    const stems = stemsFor(handoffs[id], d);
    const mine = (d.genres?.length ?? 0) + (d.moods?.length ?? 0) > 0;
    const theirs = houseTags[id];
    return {
      endpoint: `/api/submissions/${id}/details`,
      pageHref: null,
      title: fileName ? fileName.replace(/\.[^/.]+$/, '') : 'Untitled track',
      genres: mine ? d.genres ?? [] : theirs?.genres ?? [],
      moods: mine ? d.moods ?? [] : theirs?.moods ?? [],
      taggedBy: !mine && theirs ? house ?? 'the house' : null,
      vocals: d.vocals ?? null,
      bpm: d.bpm ?? null,
      key: d.key ?? '',
      notes: d.notes ?? '',
      stems: stemsState(stems),
      stemsUrl: stems.stemsUrl ?? null,
      signed: signedIds.includes(id),
      rights: [],
      fileName,
      addedAt: at,
      lockedNote: managedNote(lockedHouse(id, 'accepted')),
    };
  };
  const submissions: SubmissionItem[] = rows.map((s) => ({
    id: s.id as string,
    briefId: s.brief_id as string,
    briefCodename: briefMap[s.brief_id as string]?.name ?? 'Untitled',
    briefImage: briefMap[s.brief_id as string]?.image ?? null,
    briefArtText: briefMap[s.brief_id as string]?.art,
    needsSignature: s.status === 'accepted' && !!handoffs[s.id as string] && !handoffs[s.id as string].agreedAt,
    lockedTo: lockedHouse(s.id as string, s.status as string),
    trackName: fileNames[s.id as string] ?? null,
    briefType: briefMap[s.brief_id as string]?.kind ?? 'catalog',
    houseName: briefMap[s.brief_id as string]?.house,
    delivery: (s as { delivery?: string }).delivery === 'disco' ? 'disco' : 'upload',
    status: s.status as string,
    feedback: s.feedback as string | null,
    createdAt: s.created_at as string,
    catalogLink: catalogLinks[s.id as string]?.url ?? null,
    info: directInfo(s.id as string, fileNames[s.id as string] ?? null, briefMap[s.brief_id as string]?.house, s.created_at as string),
    splits: summarizeSplits(splitsBySubmission.get(s.id as string)),
    fileChanges: fileChangeEntries(fileChanges.get(s.id as string) ?? []),
  }));

  // Tracks in My music. Loaded first so an offer can reuse a track's stems link.
  const [library, requests] = await Promise.all([loadLibrary(admin, user.id), loadCatalogueBriefs(admin)]);
  // Sends of a track that has been reworked say which version they were.
  for (const t of library) {
    const superseded = supersededSends(t.sent);
    for (const s of t.sentTo) {
      const item = submissions.find((x) => x.id === s.submissionId);
      if (!item || s.project) continue;
      if (currentVersion(t) > 1) item.version = versionOfSend(s);
      item.superseded = s.status === 'not_accepted' && superseded.has(s.submissionId);
      item.canRework = s.status === 'not_accepted' && !s.scouted && !item.superseded;
    }
  }
  const stemsBySubmission = new Map(
    library.flatMap((t) => (t.stemsUrl ? t.sent.map((x) => [x.submissionId, t.stemsUrl!] as const) : [])),
  );
  const noStemsBySubmission = new Set(library.flatMap((t) => (t.noStems ? t.sent.map((x) => x.submissionId) : [])));

  const collaborators = readCollaborators(user.user_metadata);
  const offers: Offer[] = submissions
    .filter((s) => s.status === 'accepted' && handoffs[s.id] && !handoffs[s.id].agreedAt)
    .map((s) => {
      const partner = catalogPartnerById(handoffs[s.id].catalogId) ?? catalogPartnerById('sonant')!;
      return {
        submissionId: s.id,
        briefName: s.briefCodename,
        trackName: s.trackName ?? null,
        catalogName: partner.name,
        catalogDeal: `${partner.exclusive ? 'Exclusive' : 'Non-exclusive'} · ${partner.split}`,
        terms: partner.terms,
        humanMadeOnly: partner.humanMadeOnly,
        stemsUrl: stemsBySubmission.get(s.id) ?? savedDetails[s.id]?.stemsUrl,
        noStems: noStemsBySubmission.has(s.id) || savedDetails[s.id]?.noStems === true,
        collaborators,
        withdraws: partner.exclusive ? openSendsBesides(library, s.id).map(({ briefTitle, houseName }) => ({ briefTitle, houseName })) : [],
      };
    });

  const p = profile as { full_name?: string; email?: string | null } | null;

  // Each track with how many open requests it fits.
  const tracks: LibraryRow[] = library.map((t) => {
    const sent = new Set(t.sent.map((s) => s.briefId));
    const fits = t.lockedTo
      ? 0
      : requests.filter((b) => !b.closed && !sent.has(b.id) && trackFit(t, b).length > 0).length;
    const latest = t.sentTo[t.sentTo.length - 1];
    return {
      id: t.id,
      title: t.title,
      tags: [...t.genres, ...t.moods].slice(0, 3),
      fits,
      sentCount: t.sentTo.length,
      lockedTo: t.lockedTo,
      inCatalog: t.sentTo.some((s) => s.status === 'accepted' && !s.project),
      latest: latest ? { house: latest.houseName, status: latest.status, briefId: latest.briefId, briefTitle: latest.briefTitle, at: latest.at, project: latest.project } : null,
      createdAt: t.createdAt,
      submissionIds: t.sent.map((s) => s.submissionId),
      versions: versionsInfo(t),
      info: {
        endpoint: `/api/tracks/${t.id}`,
        pageHref: `/tracks/${t.id}`,
        title: t.title,
        genres: t.genres,
        moods: t.moods,
        taggedBy: null,
        vocals: t.vocals,
        bpm: t.bpm ?? null,
        key: t.key ?? '',
        notes: t.notes,
        stems: stemsState(t),
        stemsUrl: t.stemsUrl || null,
        signed: t.sent.some((s) => signedIds.includes(s.submissionId)),
        rights: rightsList(t.rights),
        fileName: t.storagePath.split('/').pop() ?? null,
        addedAt: t.createdAt,
        lockedNote: managedNote(t.lockedTo),
      },
    };
  });

  // The counters count tracks, the same way the list below does: a track sent to a request
  // and then used on a project is one track, and catalog acceptance outranks a later demo.
  const underTrack = new Set(tracks.flatMap((t) => t.submissionIds));
  const loose = submissions.filter((s) => !underTrack.has(s.id));
  const waiting = (status: string) => status === 'received' || status === 'pending' || status === 'sent_to_catalog';
  const sentTracks = tracks.filter((t) => t.latest).length + loose.length;
  const reviewTracks =
    tracks.filter((t) => !t.inCatalog && t.latest && waiting(t.latest.status)).length + loose.filter((s) => waiting(s.status)).length;

  return (
    <DashboardView
      initialTab={tab === 'settings' || tab === 'info' || tab === 'profile' ? 'profile' : tab === 'submissions' ? 'submissions' : 'music'}
      rights={readRights(user.user_metadata)}
      offers={offers}
      name={p?.full_name ?? ''}
      email={p?.email ?? user.email ?? ''}
      isAdmin={isAdmin}
      notifications={notifications}
      submissions={submissions}
      tracks={tracks}
      inReview={reviewTracks}
      sentTracks={sentTracks}
      acceptedCount={acceptedCount}
      verified={isAdmin || isVerifiedComposer(acceptedCount, override)}
      verificationThreshold={VERIFICATION_THRESHOLD}
      sound={readSound(user.user_metadata)}
      genreOptions={mergeOptions(GENRE_OPTIONS, readSound(user.user_metadata).genres)}
      moodOptions={mergeOptions(MOOD_OPTIONS, readSound(user.user_metadata).moods)}
    />
  );
}
