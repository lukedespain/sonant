import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { loadScoutTracks, trackAudioUrl } from '@/lib/tracks';
import { loadCatalogueBriefs } from '@/lib/tc-briefs';
import { trackFit } from '@/lib/fit';
import { composerStatus } from '@/lib/submission-status';
import { EmptyState, StatusPill, card } from '@/components/ui';
import { IconWaveform } from '@/components/shell/icons';
import ScoutSendButton from './ScoutSendButton';
import OpenCatalogToggles from './OpenCatalogToggles';
import { loadOpenCatalogs } from '@/lib/open-catalog';

/**
 * Tracks composers said the Sonant team may pitch. Browse when you have
 * time. Nothing here waits on a decision.
 */
export default async function ScoutTab() {
  const admin = createAdminClient();
  const [tracks, requests, catalogs] = await Promise.all([loadScoutTracks(admin), loadCatalogueBriefs(admin), loadOpenCatalogs(admin)]);
  const open = requests.filter((b) => !b.closed);
  const openCatalogs = catalogs.filter((c) => c.open && c.briefId);
  const toggles = <OpenCatalogToggles catalogs={catalogs} />;

  if (tracks.length === 0) {
    return (
      <>
      {toggles}
      <EmptyState
        icon={<IconWaveform size={18} />}
        title="Nothing to scout yet"
        body="When a composer uploads a track to My music and turns on Let Sonant scout this track, it shows up here."
      />
      </>
    );
  }

  const urls = await Promise.all(tracks.map((t) => trackAudioUrl(admin, t)));

  return (
    <>
    {toggles}
    <ul className="flex flex-col gap-4">
      {tracks.map((t, i) => {
        const sent = new Set(t.sent.map((s) => s.briefId));
        const options = open
          .filter((b) => !sent.has(b.id))
          .map((b) => ({ b, fit: trackFit(t, b) }))
          .sort((a, b) => b.fit.length - a.fit.length)
          .map(({ b, fit }) => ({
            id: b.id,
            label: `${b.title} · ${b.house}${fit.length ? ` · fits ${fit.join(', ')}` : ''}`,
          }));
        // Then any house open for all submissions, for tracks no request fits.
        const anyTrack = openCatalogs
          .filter((c) => !sent.has(c.briefId!))
          .map((c) => ({ id: c.briefId!, label: `${c.houseName} · Open catalog (any track)` }));
        const choices = [...options.filter((o) => o.label.includes(' · fits ')), ...anyTrack, ...options.filter((o) => !o.label.includes(' · fits '))];
        return (
          <li key={`${t.userId}-${t.id}`} className={`${card} p-4 md:p-5`}>
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-[-0.01em] break-words">{t.title}</p>
                <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                  <Link href={`/profile/${t.userId}`} className="hover:underline underline-offset-4">
                    {t.composerName}
                  </Link>
                  {t.writtenToTitle && t.writtenTo && (
                    <>
                      {' · written to '}
                      <Link href={`/briefs/${t.writtenTo}`} className="hover:underline underline-offset-4">
                        {t.writtenToTitle}
                      </Link>
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">
                  {[...t.genres, ...t.moods, t.vocals === 'Vocals' ? 'With vocals' : t.vocals === 'Instrumental' ? 'Instrumental' : null].filter(Boolean).join(' · ')}
                </p>
              </div>
              {t.lockedTo ? (
                <StatusPill tone="positive">Exclusive to {t.lockedTo}</StatusPill>
              ) : (
                <ScoutSendButton userId={t.userId} trackId={t.id} requests={choices} />
              )}
            </div>
            {urls[i] && (
              <audio controls preload="none" src={urls[i]!} className="mt-4 w-full h-9">
                <track kind="captions" />
              </audio>
            )}
            {t.notes && <p className="mt-3 text-[13px] text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">{t.notes}</p>}
            {t.sentTo.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {[...t.sentTo].sort((a, b) => Number(b.project) - Number(a.project)).map((s) => {
                  // A demo on a client project, not a catalog send. It stays scoutable, so flag it before sending it anywhere.
                  if (s.project) {
                    const label =
                      s.status === 'accepted'
                        ? `Picked on a ${s.houseName} client project`
                        : s.status === 'not_accepted'
                          ? `Not picked on a ${s.houseName} client project`
                          : `In a ${s.houseName} client project`;
                    return (
                      <Link key={s.submissionId} href={`/projects/${s.briefId}`} className="hover:opacity-80">
                        <StatusPill tone={s.status === 'not_accepted' ? 'muted' : 'info'}>{label}</StatusPill>
                      </Link>
                    );
                  }
                  const st = composerStatus({ status: s.status });
                  return (
                    <StatusPill key={s.submissionId} tone={st.tone}>
                      {s.houseName}: {st.label}
                    </StatusPill>
                  );
                })}
              </div>
            )}
          </li>
        );
      })}
    </ul>
    </>
  );
}
