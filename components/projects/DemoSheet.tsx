'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { StatusPill, btn } from '@/components/ui';
import { composerStatus } from '@/lib/submission-status';
import { Chips, Timeline, stepsFor } from '@/components/SubmissionHistory';
import { hostOf } from '@/lib/track-record';
import SplitsTable, { codesLine } from '@/components/SplitsTable';
import { IconArrowUpRight, IconClose, IconDownload } from '@/components/shell/icons';
import type { ProjectVersion } from '@/lib/projects';
import PlayOriginal from './PlayOriginal';

function day(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h3 className="text-[15px] font-semibold tracking-[-0.01em] mb-3">{title}</h3>
      {children}
    </section>
  );
}

/**
 * One demo on a client project, start to finish: the track it came from, its
 * sound and stems, who wrote it and its codes, and where the demo is now. Read
 * only, so the house and the composer see the same record.
 */
export default function DemoSheet({
  version: v,
  projectId,
  projectName,
  viewer,
  onClose,
}: {
  version: ProjectVersion;
  projectId: string;
  projectName: string;
  viewer: 'composer' | 'house';
  onClose: () => void;
}) {
  const { track, isPlaying, play, pause } = useAudioPlayer();
  const playing = !!v.audioUrl && track?.url === v.audioUrl && isPlaying;
  const status = composerStatus({ status: v.status, briefType: 'client' });
  const source = v.fromTrack?.title ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [onClose]);

  const d = v.details;
  const unset = <span className="text-[var(--text-dimmer)]">Not set</span>;
  const facts: { label: string; value: ReactNode }[] = d
    ? [
        { label: 'Genres', value: d.genres.length ? <Chips items={d.genres} /> : unset },
        { label: 'Moods', value: d.moods.length ? <Chips items={d.moods} /> : unset },
        { label: 'Vocals', value: d.vocals === 'Vocals' ? 'With vocals' : d.vocals === 'Instrumental' ? 'Instrumental' : unset },
        { label: 'BPM', value: d.bpm ?? unset },
        { label: 'Key', value: d.key || unset },
        {
          label: 'Stems',
          value: d.stemsUrl ? (
            <a href={d.stemsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-primary)] hover:underline underline-offset-2">
              On {hostOf(d.stemsUrl)} ↗
            </a>
          ) : d.noStems ? (
            'None. The full mix is all there is.'
          ) : (
            <span className="text-[var(--signal)]">Missing</span>
          ),
        },
        ...(d.notes ? [{ label: 'Notes', value: <span className="whitespace-pre-wrap">{d.notes}</span> }] : []),
      ]
    : [];

  const codesNote = v.splits
    ? null
    : v.awaitingSignature
      ? `The codes and writers show here once ${source ?? 'the track'} is signed on with ${v.signedTo}.`
      : source
        ? `${source} is not signed to a house, so there are no codes yet.`
        : null;

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={v.trackName}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 animate-fade" />
      <div className="absolute inset-y-0 right-0 w-full sm:w-[480px] bg-[var(--bg-sidebar)] border-l border-[var(--border-card)] flex flex-col animate-sheet">
        <div className="flex items-center justify-between px-6 h-16 border-b border-[var(--border-base)] shrink-0">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 -mr-2 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto app-scroll px-6 py-7">
          <div className="flex items-start gap-4">
            <button
              type="button"
              disabled={!v.audioUrl}
              onClick={() =>
                playing ? pause() : v.audioUrl && play({ url: v.audioUrl, fileName: v.trackName, briefId: projectId, briefName: projectName })
              }
              aria-label={playing ? 'Pause' : `Play ${v.trackName}`}
              className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
                playing ? 'bg-[var(--signal)] text-[#0A0A0A]' : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)]'
              }`}
            >
              <PlayPauseIcon playing={playing} size={14} />
            </button>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] leading-snug break-words">{v.trackName}</h2>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                Demo for {projectName} · {day(v.createdAt)}
              </p>
              {v.fromTrack && (
                <p className="mt-1 text-[13px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5">
                  <span>{v.isEdit ? 'Edit of' : 'Sent as it is:'}</span>
                  <PlayOriginal original={v.fromTrack} projectId={projectId} projectName={projectName} className="font-medium text-[var(--text-secondary)]" />
                  {viewer === 'composer' ? (
                    <Link href={`/tracks/${v.fromTrack.id}`} className="text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:underline underline-offset-2">
                      · Open in My music
                    </Link>
                  ) : (
                    v.signedTo && <span className="text-[var(--text-dim)]">· Accepted by {v.signedTo}</span>
                  )}
                </p>
              )}
            </div>
          </div>

          {(v.laybackUrl || (viewer === 'house' && v.downloadHref)) && (
            <div className="mt-6 flex flex-wrap gap-2">
              {v.laybackUrl && (
                <a href={v.laybackUrl} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'sm')}>
                  Watch it to picture <IconArrowUpRight size={12} />
                </a>
              )}
              {viewer === 'house' && v.downloadHref && (
                <a href={v.downloadHref} download className={btn('ghost', 'sm')}>
                  <IconDownload size={13} /> Download
                </a>
              )}
            </div>
          )}

          <Section title="Progress">
            <Timeline
              steps={stepsFor({
                id: v.id,
                briefId: projectId,
                briefCodename: projectName,
                briefType: 'client',
                status: v.status,
                feedback: null,
                createdAt: v.createdAt,
              })}
            />
          </Section>

          {d && (
            <Section title={source ? `About the original: ${source}` : 'About this demo'}>
              <dl className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] divide-y divide-[var(--border-base)]">
                {facts.map((f) => (
                  <div key={f.label} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 px-4 py-2.5 text-[14px]">
                    <dt className="text-[13px] text-[var(--text-dim)] pt-0.5">{f.label}</dt>
                    <dd className="min-w-0 text-[var(--text-secondary)]">{f.value}</dd>
                  </div>
                ))}
              </dl>
              {source && viewer === 'composer' && (
                <p className="mt-2.5 text-[12px] text-[var(--text-dim)]">
                  Change these on{' '}
                  <Link href={`/tracks/${v.fromTrack!.id}`} className="underline underline-offset-2 hover:text-[var(--text-primary)]">
                    the track
                  </Link>
                  . Every demo made from it updates.
                </p>
              )}
            </Section>
          )}

          {(v.splits || codesNote) && (
            <Section title="Writers and codes">
              {v.splits ? (
                <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4">
                  <SplitsTable splits={v.splits} viewer={viewer} />
                  <p className="mt-3 pt-3 border-t border-[var(--border-base)] text-[12px] text-[var(--text-dim)]">{codesLine(v.splits)}</p>
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-3.5 text-[13px] text-[var(--text-muted)] leading-relaxed">
                  {codesNote}
                </p>
              )}
            </Section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
