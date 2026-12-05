'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';

/* The bits of the YouTube IFrame API used here. */
type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host?: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: { onReady?: () => void; onStateChange?: (e: { data: number }) => void };
    },
  ) => YTPlayer;
};

let ytApi: Promise<YTNamespace> | null = null;
function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  ytApi ??= new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
  return ytApi;
}

type Source = { kind: 'youtube'; videoId: string; title: string } | { kind: 'file' };

type Playback = {
  /** The reference that is open, by its place in the list. */
  active: number | null;
  source: Source | null;
  /** Whether the open reference is making sound right now. */
  playing: boolean;
  time: number;
  duration: number;
  playYouTube: (index: number, videoId: string, title: string) => void;
  playFile: (index: number) => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  stop: () => void;
  /** For the file player: what its audio element is doing. */
  reportFile: (state: 'playing' | 'paused' | 'ended') => void;
};

const Ctx = createContext<Playback | null>(null);

export function useReferencePlayback() {
  return useContext(Ctx);
}

/**
 * One reference plays at a time on a brief. A YouTube reference plays in the
 * brief's cover, in YouTube's own player, and the list drives it from below.
 */
export function ReferencePlaybackProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<number | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const player = useRef<YTPlayer | null>(null);
  const global = useAudioPlayer();
  const pauseGlobal = global.pause;
  const globalPlaying = global.isPlaying;

  const quietOthers = useCallback(() => {
    if (globalPlaying) pauseGlobal();
  }, [globalPlaying, pauseGlobal]);

  const playYouTube = useCallback(
    (index: number, videoId: string, title: string) => {
      quietOthers();
      setActive(index);
      setSource({ kind: 'youtube', videoId, title });
      setTime(0);
      setDuration(0);
      setPlaying(false);
    },
    [quietOthers],
  );

  const playFile = useCallback(
    (index: number) => {
      quietOthers();
      player.current = null;
      setActive(index);
      setSource({ kind: 'file' });
      setPlaying(true);
    },
    [quietOthers],
  );

  const stop = useCallback(() => {
    setActive(null);
    setSource(null);
    setPlaying(false);
  }, []);

  const toggle = useCallback(() => {
    if (source?.kind === 'youtube') {
      if (playing) player.current?.pauseVideo();
      else player.current?.playVideo();
    } else if (source?.kind === 'file') {
      setPlaying((p) => !p);
    }
  }, [source, playing]);

  const seek = useCallback((t: number) => {
    player.current?.seekTo(t, true);
    setTime(t);
  }, []);

  const reportFile = useCallback(
    (state: 'playing' | 'paused' | 'ended') => {
      if (state === 'ended') stop();
      else setPlaying(state === 'playing');
    },
    [stop],
  );

  const value = useMemo<Playback & { _player: typeof player; _setPlaying: typeof setPlaying; _setTime: typeof setTime; _setDuration: typeof setDuration }>(
    () => ({
      active,
      source,
      playing,
      time,
      duration,
      playYouTube,
      playFile,
      toggle,
      seek,
      stop,
      reportFile,
      _player: player,
      _setPlaying: setPlaying,
      _setTime: setTime,
      _setDuration: setDuration,
    }),
    [active, source, playing, time, duration, playYouTube, playFile, toggle, seek, stop, reportFile],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

type Internal = Playback & {
  _player: { current: YTPlayer | null };
  _setPlaying: (p: boolean) => void;
  _setTime: (t: number) => void;
  _setDuration: (d: number) => void;
};

/** YouTube's own player, controls and all, filling the cover. */
function YouTubeStage({ videoId, title }: { videoId: string; title: string }) {
  const ctx = useContext(Ctx) as Internal;
  const { _player: player, _setPlaying: setPlaying, _setTime: setTime, _setDuration: setDuration, stop, playing } = ctx;
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const host = mount.current;
    if (!host) return;
    const slot = document.createElement('div');
    host.appendChild(slot);
    void loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      player.current = new YT.Player(slot, {
        videoId,
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3 },
        events: {
          onReady: () => {
            if (cancelled) return;
            setDuration(player.current?.getDuration() ?? 0);
            player.current?.playVideo();
          },
          // 1 playing, 2 paused, 0 ended. Clicks on YouTube's own controls land here too.
          onStateChange: (e) => {
            if (cancelled) return;
            if (e.data === 1) {
              setDuration(player.current?.getDuration() ?? 0);
              setPlaying(true);
            } else if (e.data === 2) setPlaying(false);
            else if (e.data === 0) stop();
          },
        },
      });
    });
    return () => {
      cancelled = true;
      player.current?.destroy();
      player.current = null;
      host.replaceChildren();
    };
  }, [videoId, player, setPlaying, setDuration, stop]);

  useEffect(() => {
    if (!playing) return;
    const tick = window.setInterval(() => setTime(player.current?.getCurrentTime() ?? 0), 250);
    return () => window.clearInterval(tick);
  }, [playing, player, setTime]);

  return <div ref={mount} title={title} className="absolute inset-0 bg-black [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0" />;
}

/**
 * The brief's cover. While a YouTube reference plays, its video takes the
 * cover's place; when it stops, the cover comes back.
 */
export function BriefHero({ children }: { children?: ReactNode }) {
  const ctx = useContext(Ctx);
  const video = ctx?.source?.kind === 'youtube' ? ctx.source : null;
  if (!video && !children) return null;
  return (
    <div className="relative w-full aspect-[16/9] md:aspect-[2/1] mb-6 rounded-2xl overflow-hidden print:rounded-none [print-color-adjust:exact] bg-black">
      {video ? <YouTubeStage key={video.videoId} videoId={video.videoId} title={video.title} /> : children}
    </div>
  );
}
