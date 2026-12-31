import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSiteAdmin } from '@/lib/admin';
import { readRights, validateRights } from '@/lib/handoff';
import { RIGHTS_LABELS, loadLibrary, trackAudioUrl, type TrackRights } from '@/lib/tracks';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { trackFit } from '@/lib/fit';
import { HOUSES } from '@/lib/houses';
import { CATALOG_PARTNERS } from '@/lib/partners';
import { composerStatus } from '@/lib/submission-status';
import { readCatalogLinks } from '@/lib/catalog-links';
import BriefArt from '@/components/BriefArt';
import SendTrackButton from '@/components/tracks/SendTrackButton';
import DeleteTrackButton from '@/components/tracks/DeleteTrackButton';
import TrackOptions from '@/components/tracks/TrackOptions';
import { ComposerVersions } from '@/components/tracks/TrackVersions';
import { currentVersion, sendMove, supersededSends, versionOfSend, versionsInfo } from '@/lib/track-versions';
import { AppPage, StatusPill, btn, card } from '@/components/ui';
import { SUBMISSION_BUCKET } from '@/lib/audio-upload';
import { IconArrowUpRight, IconChevronLeft, IconDownload, IconLock } from '@/components/shell/icons';
import type { BriefCard } from '@/components/BriefGrid';

export const metadata: Metadata = { title: 'Track · Sonant' };

function RequestRow({
  brief,
  action,
}: {
  brief: BriefCard & { fit: string[] };
  action: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <span className="relative block w-14 h-10 rounded-lg overflow-hidden bg-[var(--bg-elevated)] shrink-0">
        <BriefArt seed={brief.id} text={brief.artText} genres={brief.genres} moods={brief.moods} size="sm" />
      </span>
      <span className="min-w-0 flex-1">
        <Link href={`/briefs/${brief.id}`} className="block text-[14px] font-medium truncate hover:underline underline-offset-4">
          {brief.title}
        </Link>
        <span className="block text-[12px] text-[var(--text-dim)] truncate">
          {[brief.house, brief.fit.length ? `Fits: ${brief.fit.join(', ')}` : null].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="shrink-0">{action}</span>
    </li>
  );
}

export default async function TrackPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sendError?: string }>;
}) {
  const { id } = await params;
  const { sendError } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/tracks/${id}`);

  const admin = createAdminClient();
  const [library, requests] = await Promise.all([loadLibrary(admin, user.id), loadCatalogueBriefs(admin)]);
  const track = library.find((t) => t.id === id);
  if (!track) notFound();
  const audioUrl = await trackAudioUrl(admin, track);
  const fileName = track.storagePath.split('/').pop() || 'track';
  const { data: dl } = await admin.storage.from(SUBMISSION_BUCKET).createSignedUrl(track.storagePath, 60 * 60 * 6, { download: fileName });
  const catalogLinks = await readCatalogLinks(
    admin,
    track.sentTo.filter((s) => s.status === 'accepted').map((s) => s.submissionId),
  );

  const profileReady = isSiteAdmin(user) || validateRights(readRights(user.user_metadata)) === null;
  const sentBriefs = new Set(track.sent.map((s) => s.briefId));
  const open = requests
    .filter((b) => !b.closed && !sentBriefs.has(b.id))
    .map((b) => ({ ...b, fit: trackFit(track, b) }))
    .sort((a, b) => b.fit.length - a.fit.length);
  const fits = open.filter((b) => b.fit.length > 0);
  const others = open.filter((b) => b.fit.length === 0);

  const termsFor = (houseName?: string) => {
    const partnerId = HOUSES.find((h) => h.name === houseName)?.partnerId;
    const partner = partnerId ? CATALOG_PARTNERS[partnerId] : null;
    if (!partner) return [];
    // Exclusive means it lives in that catalog only, so Sonant stops pitching it elsewhere.
    return track.scout && partner.exclusive ? [...partner.terms, 'Sonant stops scouting it for you.'] : partner.terms;
  };
  const sendTo = (b: { id: string; title: string; house?: string }, label?: string) => (
    <SendTrackButton
      trackId={track.id}
      trackTitle={track.title}
      briefId={b.id}
      briefTitle={b.title}
      houseName={b.house ?? 'the house'}
      terms={termsFor(b.house)}
      profileReady={profileReady}
      label={label}
    />
  );
  const sendButton = (b: BriefCard & { fit: string[] }) => sendTo(b);
  const version = currentVersion(track);
  const superseded = supersededSends(track.sent);

  // Open client projects this track is a version on, so the composer sees it is being worked on.
  const inProjects = [
    ...new Map(track.sentTo.filter((s) => s.project && s.status !== 'not_accepted').map((s) => [s.briefId, s])).values(),
  ];

  return (
    <AppPage width="narrow">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 h-8 pl-2 pr-3 -ml-2 mb-6 rounded-full text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
      >
        <IconChevronLeft size={14} /> My music
      </Link>

      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] md:text-[38px] font-semibold tracking-[-0.03em] leading-[1.08] break-words">{track.title}</h1>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[...track.genres, ...track.moods, ...(track.vocals ? [track.vocals === 'Vocals' ? 'With vocals' : 'Instrumental'] : [])].map((t) => (
              <span key={t} className="inline-flex items-center h-6 px-2.5 rounded-full text-[12px] bg-[var(--accent-soft)] text-[var(--text-secondary)]">
                {t}
              </span>
            ))}
          </div>
        </div>
        <DeleteTrackButton trackId={track.id} sentCount={track.sent.length} />
      </header>

      {track.rights && Object.values(track.rights).some(Boolean) && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--text-muted)]">
          {(Object.keys(RIGHTS_LABELS) as (keyof TrackRights)[])
            .filter((k) => track.rights![k])
            .map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="text-[var(--positive)]">✓</span> {RIGHTS_LABELS[k]}
              </span>
            ))}
        </p>
      )}

      {sendError && (
        <p className="mt-6 rounded-xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-4 py-3 text-[14px]">
          Your track is saved, but it did not send: {sendError.slice(0, 200)} You can send it from the list below.
        </p>
      )}

      {audioUrl && (
        <div className="mt-6 flex items-center gap-3">
          <audio controls preload="metadata" src={audioUrl} className="flex-1 min-w-0">
            <track kind="captions" />
          </audio>
          {dl?.signedUrl && (
            <a href={dl.signedUrl} className={btn('secondary', 'md', 'shrink-0')}>
              <IconDownload size={14} /> Download
            </a>
          )}
        </div>
      )}
      {track.notes && <p className="mt-5 text-[15px] text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">{track.notes}</p>}

      <TrackOptions
        trackId={track.id}
        title={track.title}
        scout={!!track.scout}
        writtenTo={track.writtenTo && track.writtenToTitle ? { id: track.writtenTo, title: track.writtenToTitle } : null}
        stemsUrl={track.stemsUrl ?? ''}
        noStems={!!track.noStems}
        locked={!!track.lockedTo}
      />

      <ComposerVersions info={versionsInfo(track)} />

      {track.lockedTo && (
        <div className="mt-8 flex gap-3 rounded-2xl border border-[var(--signal-line)] bg-[var(--signal-soft)] px-5 py-4 text-[14px]">
          <span className="mt-0.5 text-[var(--signal)]">
            <IconLock size={15} />
          </span>
          <span>
            <span className="font-medium">Exclusive to {track.lockedTo}.</span> It was accepted on exclusive terms, so it cannot go to
            other requests.
          </span>
        </div>
      )}

      {inProjects.length > 0 && (
        <p className="mt-8 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-5 py-4 text-[14px]">
          <span className="font-medium">In project:</span>{' '}
          {inProjects.map((s, i) => (
            <span key={s.submissionId}>
              {i > 0 && ', '}
              <Link href={`/projects/${s.briefId}`} className="underline underline-offset-4 hover:text-[var(--signal)]">
                {s.briefTitle}
              </Link>
            </span>
          ))}
          <span className="text-[var(--text-muted)]"> for {inProjects[0].houseName}.</span>
        </p>
      )}

      {track.sentTo.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] mb-3">Where it went</h2>
          <ul className={`${card} divide-y divide-[var(--border-base)] overflow-hidden`}>
            {track.sentTo.map((s) => {
              const st = composerStatus({ status: s.status, briefType: s.project ? 'client' : 'catalog' });
              const move = s.project || superseded.has(s.submissionId) ? 'none' : sendMove(track, s.briefId);
              return (
                <li key={s.submissionId} className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="min-w-0">
                    <Link
                      href={s.project ? `/projects/${s.briefId}` : `/dashboard#submission-${s.submissionId}`}
                      className="block text-[14px] font-medium truncate hover:underline underline-offset-4"
                    >
                      {s.briefTitle}
                    </Link>
                    <span className="block text-[12px] text-[var(--text-dim)]">
                      {s.houseName}{s.project ? ' · Client project' : version > 1 ? ` · Version ${versionOfSend(s)}` : ''} ·{' '}
                      {new Date(s.versionAt ?? s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 shrink-0">
                    {catalogLinks[s.submissionId] && (
                      <a
                        href={catalogLinks[s.submissionId].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[13px] text-[var(--signal)] hover:underline underline-offset-4"
                      >
                        <span className="hidden sm:inline">Hear it in the catalog</span>
                        <span className="sm:hidden">Catalog</span>
                        <IconArrowUpRight size={12} />
                      </a>
                    )}
                    <StatusPill tone={st.tone} pulse={st.pulse}>
                      {st.label}
                    </StatusPill>
                    {(move === 'resend' || move === 'replace') && !track.lockedTo && sendTo({ id: s.briefId, title: s.briefTitle, house: s.houseName }, `Send version ${version}`)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!track.lockedTo && (
        <>
          <section className="mt-10">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em]">
              {fits.length ? `Fits ${fits.length} open ${fits.length === 1 ? 'brief' : 'briefs'}` : 'No close matches yet'}
            </h2>
            <p className="mt-1 mb-3 text-[13px] text-[var(--text-muted)]">
              {fits.length ? 'Briefs that match its genre, mood, and tempo.' : 'No open brief matches its genre, mood, and tempo right now. You can still send it below.'}
            </p>
            {fits.length > 0 && (
              <ul className={`${card} divide-y divide-[var(--border-base)] overflow-hidden`}>
                {fits.map((b) => (
                  <RequestRow key={b.id} brief={b} action={sendButton(b)} />
                ))}
              </ul>
            )}
          </section>

          {others.length > 0 && (
            <details className="mt-8 group">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                Other open requests ({others.length}) <span className="inline-block transition-transform group-open:rotate-90">›</span>
              </summary>
              <ul className={`${card} mt-3 divide-y divide-[var(--border-base)] overflow-hidden`}>
                {others.map((b) => (
                  <RequestRow key={b.id} brief={b} action={sendButton(b)} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </AppPage>
  );
}
