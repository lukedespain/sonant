import { briefArt } from '@/lib/brief-art';

// Fine film grain, so the colour reads as a texture rather than a flat gradient.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * A brief's generated artwork. Fills its parent, which must be positioned
 * (relative or absolute) and should clip overflow.
 */
export default function BriefArt({
  seed,
  text,
  size = 'md',
  closed = false,
  className = '',
}: {
  seed: string;
  text?: string;
  size?: 'sm' | 'md' | 'lg';
  closed?: boolean;
  className?: string;
}) {
  const art = briefArt(seed, text);
  const blur = size === 'sm' ? 4 : size === 'lg' ? 36 : 22;
  return (
    <span
      aria-hidden
      className={`absolute inset-0 block overflow-hidden ${closed ? 'grayscale opacity-50' : ''} ${className}`}
      style={{ background: art.base }}
    >
      <span
        className="absolute block"
        style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px) saturate(1.15)` }}
      />
      <span className="absolute inset-0 block mix-blend-screen" style={{ backgroundImage: art.sheen }} />
      <span className="absolute inset-0 block opacity-[0.12] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </span>
  );
}
