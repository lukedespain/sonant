'use client';

import { useAudioPlayer } from '@/contexts/AudioPlayerContext';
import PlayPauseIcon from '@/components/PlayPauseIcon';
import { IconNote } from '@/components/shell/icons';

/**
 * The original track a demo was cut from, as a name you can click to hear it.
 * Falls back to plain text when its audio is not there any more.
 */
export default function PlayOriginal({
  original,
  projectId,
  projectName,
  className = '',
}: {
  original: { title: string; audioUrl: string | null };
  projectId: string;
  projectName: string;
  className?: string;
}) {
  const { track, isPlaying, play, pause } = useAudioPlayer();
  const url = original.audioUrl;
  const playing = !!url && track?.url === url && isPlaying;

  if (!url) {
    return (
      <span className={`inline-flex items-center gap-1.5 ${className}`}>
        <IconNote size={13} /> {original.title}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (playing) pause();
        else play({ url, fileName: original.title, briefId: projectId, briefName: projectName });
      }}
      title={playing ? 'Pause the original' : 'Play the original'}
      className={`group/orig inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] ${playing ? 'text-[var(--signal)]' : ''} ${className}`}
    >
      <span className="w-[13px] flex justify-center">
        <span className={playing ? 'hidden' : 'group-hover/orig:hidden'}>
          <IconNote size={13} />
        </span>
        <span className={playing ? '' : 'hidden group-hover/orig:inline'}>
          <PlayPauseIcon playing={playing} size={9} />
        </span>
      </span>
      <span className="underline-offset-4 group-hover/orig:underline">{original.title}</span>
    </button>
  );
}
