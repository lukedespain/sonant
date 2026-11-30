'use client';

import { useEffect, useRef, useState } from 'react';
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

/** A plain inline player for an uploaded file: play, scrub, time. */
function FilePlayer({ src, playing, onEnded }: { src: string; playing: boolean; onEnded: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (playing) void el.play().catch(() => onEnded());
    else el.pause();
  }, [playing, onEnded]);

  return (
    <div className="mt-3 flex items-center gap-3 max-w-[420px]">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={onEnded}
      />
      <span className="text-[12px] tabular-nums" style={{ color: 'var(--brief-text-meta)' }}>
        {clock(time)}
      </span>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        onChange={(e) => {
          const el = audio.current;
          if (el) el.currentTime = Number(e.target.value);
          setTime(Number(e.target.value));
        }}
        aria-label="Seek"
        className="flex-1 h-1 accent-[var(--accent)] cursor-pointer"
      />
      <span className="text-[12px] tabular-nums" style={{ color: 'var(--brief-text-meta)' }}>
        {clock(duration)}
      </span>
    </div>
  );
}

type Found = Record<number, string | null | 'loading'>;

/**
 * The references on a brief, playable in place. An uploaded file plays in a
 * small built-in player. Anything else plays from YouTube in a compact player
 * that opens under the track, with a link out to YouTube.
 */
export default function ReferenceList({ references, searchLinks }: { references: Reference[]; searchLinks: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const [found, setFound] = useState<Found>(() =>
    Object.fromEntries(references.map((r, i) => [i, r.youtubeId ?? undefined]).filter(([, v]) => v)) as Found,
  );

  const outLink = (r: Reference, i: number) => {
    const id = found[i];
    if (typeof id === 'string' && id !== 'loading') return `https://www.youtube.com/watch?v=${id}`;
    return searchLinks ? youtubeSearchUrlForTrack(r.track) : r.url;
  };

  async function toggle(r: Reference, i: number) {
    if (active === i) return setActive(null);
    if (r.audioUrl || typeof found[i] === 'string') return setActive(i);
    setFound((f) => ({ ...f, [i]: 'loading' }));
    let id: string | null = null;
    try {
      const res = await fetch(`/api/youtube-id?q=${encodeURIComponent(r.track)}`);
      if (res.ok) id = ((await res.json()) as { id: string | null }).id;
    } catch {
      id = null;
    }
    setFound((f) => ({ ...f, [i]: id }));
    if (id) setActive(i);
    else {
      const href = outLink(r, i);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <ul className="grid sm:grid-cols-2 gap-x-10 gap-y-8 max-w-4xl">
      {references.map((r, i) => {
        const isOn = active === i;
        const id = found[i];
        const href = outLink(r, i);
        const canPlay = !!r.audioUrl || !!href || !!r.track;
        return (
          <li key={i} className="min-w-0">
            <div className="flex items-center gap-3">
              {canPlay ? (
                <button
                  type="button"
                  onClick={() => void toggle(r, i)}
                  aria-label={isOn ? `Pause ${r.track}` : `Play ${r.track}`}
                  className="print:hidden w-9 h-9 shrink-0 rounded-full bg-[var(--accent)] text-[#0A0A0A] flex items-center justify-center transition-transform hover:scale-105 disabled:opacity-60"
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
              ) : null}
              <p className="min-w-0 flex-1 text-[17px] font-medium tracking-[-0.01em] truncate" title={r.track}>
                {r.track}
              </p>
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

            {isOn && r.audioUrl && <FilePlayer src={r.audioUrl} playing={isOn} onEnded={() => setActive(null)} />}
            {isOn && !r.audioUrl && typeof id === 'string' && id !== 'loading' && (
              <div className="print:hidden mt-3 w-full max-w-[360px] aspect-video rounded-xl overflow-hidden bg-black">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                  title={r.track}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            )}

            {(r.like || r.why) && (
              <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--brief-text-body)' }}>
                <span style={{ color: 'var(--brief-text-h)' }}>Use</span>
                <span style={{ color: 'var(--brief-text-meta)' }}> · </span>
                {r.like ?? r.why}
              </p>
            )}
            {r.avoid && (
              <p className="mt-1 text-[15px] leading-relaxed" style={{ color: 'var(--brief-text-meta)' }}>
                <span>Skip · </span>
                {r.avoid}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
