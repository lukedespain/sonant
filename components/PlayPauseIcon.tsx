export default function PlayPauseIcon({
  playing,
  size = 10,
}: {
  playing: boolean;
  size?: number;
}) {
  if (playing) {
    return (
      <svg width={size} height={size} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
        <rect x="1.4" y="1.2" width="2.5" height="7.6" rx="0.4" />
        <rect x="6.1" y="1.2" width="2.5" height="7.6" rx="0.4" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
      <path d="M2.1 1.15v7.7L8.7 5 2.1 1.15z" />
    </svg>
  );
}

/**
 * For play buttons over artwork in lists: hidden until the row (marked `group/row`) is hovered
 * or the button takes focus, so the art shows clean. Always shown on touch screens, which cannot hover.
 */
export const REVEAL =
  'opacity-0 group-hover/row:opacity-100 group-hover/row:bg-black/15 focus-visible:opacity-100 [@media(hover:none)]:opacity-100';
