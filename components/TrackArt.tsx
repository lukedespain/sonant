import { trackArt } from '@/lib/track-art';

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * A track's artwork, painted from its DNA: genres are the colour fields, moods
 * the stripes. Fills its parent, which must be positioned and clip overflow.
 */
export default function TrackArt({
  genres = [],
  moods = [],
  seed = '',
  size = 'sm',
}: {
  genres?: string[];
  moods?: string[];
  seed?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const art = trackArt(genres, moods, seed);
  const blur = size === 'sm' ? 4 : size === 'lg' ? 30 : 14;
  return (
    <span aria-hidden className="absolute inset-0 block overflow-hidden" style={{ background: art.base }}>
      <span className="absolute block" style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px)` }} />
      {art.stripes && (
        <span className="absolute inset-0 block" style={{ backgroundImage: art.stripes, filter: `blur(${size === 'sm' ? 0.4 : 1.2}px)` }} />
      )}
      <span className="absolute inset-0 block mix-blend-screen" style={{ backgroundImage: art.sheen }} />
      <span className="absolute inset-0 block opacity-[0.12] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </span>
  );
}
