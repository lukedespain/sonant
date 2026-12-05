'use client';

import { useEffect, useRef, useState } from 'react';
import { useReferencePlayback } from '@/components/ReferencePlayback';
import type { Reference } from '@/components/BriefDocument';
import { IconDownload } from '@/components/shell/icons';
import { youtubeSearchUrlForTrack } from '@/lib/youtube-search';

const PlayGlyph = () => (
  <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor" aria-hidden="true">
    <path d="M1 1.2v9.6c0 .6.6.9 1.1.6l7.8-4.8a.7.7 0 0 0 0-1.2L2.1.6C1.6.3 1 .6 1 1.2Z" />
  </svg>
);
const PauseGlyph = () => (
  <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor" aria-hidden="true">
    <rect x="1.5" y="1" width="2.6" height="10" rx="0.8" />
    <rect x="6.9" y="1" width="2.6" height="10" rx="0.8" />
  </svg>
);
const YouTubeGlyph = () => (
  <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
    <path d="M15.7 1.9A2 2 0 0 0 14.3.5C13 .2 8 .2 8 .2s-5 0-6.3.3A2 2 0 0 0 .3 1.9 21 21 0 0 0 0 6c0 1.4.1 2.8.3 4.1a2 2 0 0 0 1.4 1.4c1.3.3 6.3.3 6.3.3s5 0 6.3-.3a2 2 0 0 0 1.4-1.4c.2-1.3.3-2.7.3-4.1 0-1.4-.1-2.8-.3-4.1ZM6.4 8.6V3.4L10.6 6 6.4 8.6Z" />
  </svg>
);

function clock(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

/** Time, a scrub bar, and the length. Shared by both players so they match. */
function SeekBar({ time, duration, onSeek }: { time: number; duration: number; onSeek: (t: number) => void }) {
  return (
    <div className="mt-3 flex items-center gap-3 max-w-[420px]">
      <span className="w-9 text-[12px] tabular-nums" style={{ color: 'var(--brief-text-meta)' }}>
        {clock(time)}
      </span>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Seek"
        disabled={!duration}
        className="flex-1 h-1 accent-[var(--accent)] cursor-pointer disabled:cursor-default"
      />
      <span className="w-9 text-right text-[12px] tabular-nums" style={{ color: 'var(--brief-text-meta)' }}>
        {clock(duration)}
      </span>
    </div>
  );
}

/** A plain inline player for an uploaded file: play, scrub, time. */
function FilePlayer({ src, playing, onState }: { src: string; playing: boolean; onState: (s: 'playing' | 'paused' | 'ended') => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (playing) void el.play().catch(() => onState('paused'));
    else el.pause();
  }, [playing, onState]);

  return (
    <>
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={() => onState('ended')}
      />
      <SeekBar
        time={time}
        duration={duration}
        onSeek={(t) => {
          if (audio.current) audio.current.currentTime = t;
          setTime(t);
        }}
      />
    </>
  );
}

type Found = Record<number, string | null | 'loading'>;

/**
 * The references on a brief, playable in place. An uploaded file plays in a
 * small built-in player. Anything else plays from YouTube in the brief's
 * cover, driven from here, with a link out to YouTube.
 */
export default function ReferenceList({ references, searchLinks }: { references: Reference[]; searchLinks: boolean }) {
  const pb = useReferencePlayback();
  const [found, setFound] = useState<Found>(() =>
    Object.fromEntries(references.map((r, i) => [i, r.youtubeId ?? undefined]).filter(([, v]) => v)) as Found,
  );

  const outLink = (r: Reference, i: number) => {
    const id = found[i];
    if (typeof id === 'string' && id !== 'loading') return `https://www.youtube.com/watch?v=${id}`;
    return searchLinks ? youtubeSearchUrlForTrack(r.track) : r.url;
  };

  async function toggle(r: Reference, i: number) {
    if (!pb) return;
    if (pb.active === i) return pb.toggle();
    if (r.audioUrl) return pb.playFile(i);
    const known = found[i];
    if (typeof known === 'string' && known !== 'loading') return pb.playYouTube(i, known, r.track);
    setFound((f) => ({ ...f, [i]: 'loading' }));
    let id: string | null = null;
    try {
      const res = await fetch(`/api/youtube-id?q=${encodeURIComponent(r.track)}`);
      if (res.ok) id = ((await res.json()) as { id: string | null }).id;
    } catch {
      id = null;
    }
    setFound((f) => ({ ...f, [i]: id }));
    if (id) pb.playYouTube(i, id, r.track);
    else {
      const href = outLink(r, i);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <ul className="flex flex-col max-w-3xl -mx-3">
      {references.map((r, i) => {
        const isOpen = pb?.active === i;
        const isOn = isOpen && !!pb?.playing;
        const id = found[i];
        const href = outLink(r, i);
        const { song, artist } = splitTrack(r.track);
        const use = r.like ?? r.why;
        return (
          <li key={i} className={`rounded-2xl px-3 py-2.5 transition-colors ${isOpen ? 'bg-[var(--accent-soft)]' : ''}`}>
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => void toggle(r, i)}
                aria-label={isOn ? `Pause ${r.track}` : `Play ${r.track}`}
                className="print:hidden w-10 h-10 shrink-0 rounded-full bg-[var(--accent)] text-[#0A0A0A] flex items-center justify-center transition-transform hover:scale-105 disabled:opacity-60"
                disabled={id === 'loading'}
              >
                {id === 'loading' ? (
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                ) : isOn ? (
                  <PauseGlyph />
                ) : (
                  <PlayGlyph />
                )}
              </button>
              <button type="button" onClick={() => void toggle(r, i)} className="min-w-0 flex-1 text-left" title={r.track}>
                <span className="block text-[16px] font-medium tracking-[-0.01em] truncate">{song}</span>
                {artist && (
                  <span className="block text-[14px] truncate" style={{ color: 'var(--brief-text-meta)' }}>
                    {artist}
                  </span>
                )}
              </button>
              {r.downloadUrl ? (
                <a
                  href={r.downloadUrl}
                  className="print:hidden w-8 h-8 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--accent-soft)] transition-colors"
                  style={{ color: 'var(--brief-text-meta)' }}
                  aria-label={`Download ${r.track}`}
                  title="Download"
                >
                  <IconDownload size={15} />
                </a>
              ) : href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="print:hidden w-8 h-8 shrink-0 rounded-full flex items-center justify-center hover:bg-[var(--accent-soft)] transition-colors"
                  style={{ color: 'var(--brief-text-meta)' }}
                  aria-label={`Open ${r.track} on YouTube`}
                  title="Open on YouTube"
                >
                  <YouTubeGlyph />
                </a>
              ) : null}
            </div>

            {/* What to take from it opens with the one playing. Printed briefs show it for all. */}
            {(use || r.avoid || (isOpen && r.audioUrl)) && (
              <div className={`pl-[54px] pb-1 ${isOpen ? '' : 'hidden print:block'}`}>
                {isOpen && pb && r.audioUrl && <FilePlayer src={r.audioUrl} playing={isOn} onState={pb.reportFile} />}
                {use && (
                  <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--brief-text-body)' }}>
                    <span style={{ color: 'var(--brief-text-h)' }}>Use</span>
                    <span style={{ color: 'var(--brief-text-meta)' }}> · </span>
                    {use}
                  </p>
                )}
                {r.avoid && (
                  <p className="mt-1 text-[15px] leading-relaxed" style={{ color: 'var(--brief-text-meta)' }}>
                    <span>Skip · </span>
                    {r.avoid}
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "Artist - Song" as its two parts. Anything else is all song. */
function splitTrack(track: string): { song: string; artist: string | null } {
  const m = /^(.+?)\s+[-–]\s+(.+)$/.exec(track.trim());
  return m ? { artist: m[1], song: m[2] } : { song: track, artist: null };
}
