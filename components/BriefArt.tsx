import TrackArt from '@/components/TrackArt';
import { tagsFromText } from '@/lib/track-art';

/**
 * A brief's artwork, painted the same way as a track's: its genres behind, its
 * moods inside the diamond. Uses the brief's tags, or reads them out of its
 * text when it has none. Fills its parent, which must be positioned and clip overflow.
 */
export default function BriefArt({
  seed,
  text,
  genres,
  moods,
  size = 'md',
  closed = false,
  variant = 'diamond',
  className = '',
}: {
  seed: string;
  text?: string;
  genres?: string[] | null;
  moods?: string[] | null;
  size?: 'sm' | 'md' | 'lg';
  closed?: boolean;
  /** Practice briefs paint the genre field with no diamond; house briefs keep the diamond. */
  variant?: 'field' | 'diamond';
  className?: string;
}) {
  const tagged = (genres?.length ?? 0) + (moods?.length ?? 0) > 0;
  const tags = tagged ? { genres: genres ?? [], moods: moods ?? [] } : tagsFromText(text ?? '');
  return (
    <span aria-hidden className={`absolute inset-0 block overflow-hidden ${closed ? 'grayscale opacity-50' : ''} ${className}`}>
      <TrackArt genres={tags.genres} moods={tags.moods} seed={seed} size={size} variant={variant} />
    </span>
  );
}
