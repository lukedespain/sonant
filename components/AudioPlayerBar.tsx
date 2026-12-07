'use client';

import Link from 'next/link';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import TrackArt from '@/components/TrackArt';
import PlayPauseIcon from './PlayPauseIcon';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { openTrackPanel } from '@/lib/track-panel';

function VolumeIcon({ level }: { level: 'off' | 'low' | 'high' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.25h2.1L7.5 4.2v7.6L4.6 9.75H2.5V6.25z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {level === 'off' && (
        <path
          d="M10.2 5.4l4.2 5.2M14.4 5.4l-4.2 5.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      )}
      {level === 'low' && (
        <path
          d="M10.2 6.4c.7.5.7 2.7 0 3.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      )}
      {level === 'high' && (
        <>
          <path
            d="M10.2 6.4c.7.5.7 2.7 0 3.2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M12.1 4.8c1.4 1.1 1.4 5.3 0 6.4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function fmt(s: number) {
  if (!isFinite(s) || isNaN(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export default function AudioPlayerBar() {
  const { track, isPlaying, currentTime, duration, volume, toggle, seek, setVolume } = useAudioPlayer();
  const [seeking, setSeeking] = useState(false);
  const [seekVal, setSeekVal] = useState(0);
  const router = useRouter();
  // Side panels stop above the bar, so a track can be scrubbed while its panel is open.
  useEffect(() => {
    document.documentElement.style.setProperty('--player-h', track ? '96px' : '0px');
  }, [track]);

  if (!track) return null;

  const displayTime = seeking ? seekVal : currentTime;
  const pct = duration > 0 ? (displayTime / duration) * 100 : 0;

  return (
    <>
      <div className="h-24 shrink-0" aria-hidden="true" />
      <div
      className="fixed bottom-[var(--tabbar-h,0px)] left-0 right-0 z-30 border-t border-[var(--border-card)] bg-[var(--bg-card)]"
      style={{ fontFamily: "var(--brand-mono)" }}
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-7 flex items-center gap-3 md:gap-4">
        {/* Play/pause: on the track's artwork when it has some, the same as its tile. */}
        {track.art ? (
          <button
            onClick={toggle}
            className="group/play relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-[var(--border-card)]"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            <TrackArt genres={track.art.genres} moods={track.art.moods} seed={track.art.seed} />
            <span className="absolute inset-0 flex items-center justify-center bg-black/15 group-hover/play:bg-black/30 text-white transition-colors">
              <span className="drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform group-hover/play:scale-110">
                <PlayPauseIcon playing={isPlaying} size={12} />
              </span>
            </span>
          </button>
        ) : (
          <button
            onClick={toggle}
            className="w-9 h-9 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--bg-base)] flex items-center justify-center shrink-0 transition-colors"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            <PlayPauseIcon playing={isPlaying} size={11} />
          </button>
        )}

        {/* Track info + seekbar */}
        <div className="flex-1 min-w-0">
          {/* Top row: filename + brief link + time */}
          <div className="flex items-baseline justify-between gap-2 mb-1.5 min-w-0">
            <div className="min-w-0 flex items-baseline gap-2 overflow-hidden">
              <span className="text-[11px] text-[var(--text-secondary)] truncate">
                {track.fileName}
              </span>
{track.submissionId ? (
                <button
                  type="button"
                  onClick={() => {
                    // A house's pages open the track panel; anywhere else, the brief.
                    if (openTrackPanel(track.submissionId!)) router.push(`/briefs/${track.briefId}`);
                  }}
                  className="text-[9px] tracking-[0.2em] uppercase text-[var(--accent)] hover:underline shrink-0 whitespace-nowrap"
                >
                  Track DNA →
                </button>
              ) : track.dnaAnchor ? (
                <button
                  type="button"
                  onClick={() => {
                    // A composer's track: open its sheet in My music or Submissions.
                    const hash = `#${track.dnaAnchor}`;
                    if (window.location.pathname !== '/dashboard') return router.push(`/dashboard${hash}`);
                    if (window.location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
                    else window.location.hash = hash;
                  }}
                  className="text-[9px] tracking-[0.2em] uppercase text-[var(--accent)] hover:underline shrink-0 whitespace-nowrap"
                >
                  Track DNA →
                </button>
              ) : track.briefId ? (
              <Link
                href={`/briefs/${track.briefId}`}
                className="text-[9px] tracking-[0.2em] uppercase text-[var(--accent)] hover:underline shrink-0 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                {track.briefName} →
              </Link>
              ) : null}
            </div>
            <span className="text-[10px] text-[var(--text-dimmer)] shrink-0 tabular-nums">
              {fmt(displayTime)} / {fmt(duration)}
            </span>
          </div>

          {/* Seekbar */}
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={seeking ? seekVal : currentTime}
            onChange={(e) => {
              setSeeking(true);
              setSeekVal(Number(e.target.value));
            }}
            onMouseUp={(e) => {
              seek(Number((e.target as HTMLInputElement).value));
              setSeeking(false);
            }}
            onTouchEnd={(e) => {
              seek(Number((e.target as HTMLInputElement).value));
              setSeeking(false);
            }}
            className="sonant-seekbar w-full"
            style={{
              backgroundImage: `linear-gradient(to right, var(--accent) ${pct}%, var(--border-subtle) ${pct}%)`,
            }}
          />
        </div>

        {/* Volume — hidden on small screens */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            onClick={() => setVolume(volume === 0 ? 1 : 0)}
            className="w-8 h-8 flex items-center justify-center text-[var(--text-dimmer)] hover:text-[var(--text-secondary)] transition-colors"
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          >
            <VolumeIcon level={volume === 0 ? 'off' : volume < 0.5 ? 'low' : 'high'} />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="sonant-seekbar"
            style={{
              width: '72px',
              backgroundImage: `linear-gradient(to right, var(--accent) ${volume * 100}%, var(--border-subtle) ${volume * 100}%)`,
            }}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
    </>
  );
}
