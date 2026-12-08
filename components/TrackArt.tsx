import type { CSSProperties } from 'react';
import { diamondArt, trackArt } from '@/lib/track-art';

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

function hashId(input: string) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * A track's artwork, painted from its DNA: genres are the colour fields, moods
 * soft washes of paint over them. Fills its parent, which must be positioned
 * and clip overflow.
 */
export default function TrackArt({
  genres = [],
  moods = [],
  seed = '',
  size = 'sm',
  variant = 'diamond',
}: {
  genres?: string[];
  moods?: string[];
  seed?: string;
  size?: 'sm' | 'md' | 'lg';
  /** diamond (default): genres behind, moods blended inside the diamond. washes: mood shapes over the genres. hybrid: mood shapes painted inside the diamond. */
  variant?: 'washes' | 'diamond' | 'field' | 'hybrid';
}) {
  const art = trackArt(genres, moods, seed);
  if (variant === 'diamond') return <DiamondArt genres={genres} moods={moods} seed={seed} size={size} />;
  if (variant === 'field') return <DiamondArt genres={genres} moods={moods} seed={seed} size={size} bare />;
  if (variant === 'hybrid') return <HybridArt genres={genres} moods={moods} seed={seed} size={size} />;
  const blur = size === 'sm' ? 4 : size === 'lg' ? 30 : 14;
  // Same inputs, same picture, so a shared id between identical tiles is harmless.
  const id = `wash-${hashId(`${seed}|${genres.join(',')}|${moods.join(',')}|${size}`)}`;
  return (
    <span aria-hidden className="absolute inset-0 block overflow-hidden" style={{ background: art.base }}>
      <span className="absolute block" style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px)` }} />
      <MoodWashes art={art} id={id} size={size} />
      <span className="absolute inset-0 block mix-blend-screen" style={{ backgroundImage: art.sheen }} />
      <span className="absolute inset-0 block opacity-[0.14] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </span>
  );
}

/** The diamond, sized from the tile's shorter side so it stays a true diamond on wide cards. */
const DIAMOND_BOX: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '74cqmin',
  height: '74cqmin',
  transform: 'translate(-50%, -50%)',
  clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
};

/**
 * Genres behind, the moods blended inside a hard-edged Sonant diamond. The house style.
 * bare: the same genre field with no diamond, for practice briefs and genre tiles.
 */
function DiamondArt({ genres, moods, seed, size, bare = false }: { genres: string[]; moods: string[]; seed: string; size: 'sm' | 'md' | 'lg'; bare?: boolean }) {
  // The genre field, with no mood shapes: the diamond carries the moods.
  const art = trackArt(genres, [], seed);
  const d = diamondArt(moods, seed);
  const blur = size === 'sm' ? 4 : size === 'lg' ? 30 : 14;
  const innerBlur = size === 'sm' ? 3 : size === 'lg' ? 18 : 9;
  return (
    <span aria-hidden className="absolute inset-0 block overflow-hidden" style={{ background: art.base, containerType: 'size' }}>
      <span className="absolute block" style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px)` }} />
      <span className="absolute inset-0 block opacity-[0.12] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
      {bare ? null : d ? (
        <span className="absolute inset-0 block" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.4))' }}>
          <span className="block overflow-hidden" style={{ ...DIAMOND_BOX, background: d.innerBase }}>
            <span className="absolute block" style={{ inset: '-15%', backgroundImage: d.inner, filter: `blur(${innerBlur}px) saturate(1.1)` }} />
            <span className="absolute inset-0 block" style={{ backgroundImage: d.gloss }} />
            <span className="absolute inset-0 block opacity-[0.1] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
          </span>
        </span>
      ) : (
        // No moods yet: an empty pane of glass where they will go.
        <span className="block" style={{ ...DIAMOND_BOX, background: 'rgba(255,255,255,0.07)' }} />
      )}
    </span>
  );
}

type Art = ReturnType<typeof trackArt>;

/** The moods as soft shapes, roughened by noise and blurred together like wet paint. */
function MoodWashes({ art, id, size, boost = 1 }: { art: Art; id: string; size: 'sm' | 'md' | 'lg'; boost?: number }) {
  if (art.washes.length === 0) return null;
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs>
        <filter id={id} x="-30%" y="-30%" width="160%" height="160%">
          {/* Low, layered noise pushes the edges around like water carrying pigment. */}
          <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed={art.grain} result="flow" />
          <feDisplacementMap in="SourceGraphic" in2="flow" scale="30" xChannelSelector="R" yChannelSelector="G" result="wet" />
          <feGaussianBlur in="wet" stdDeviation={size === 'sm' ? 3.4 : 4.2} />
        </filter>
        {art.washes.map((w, i) =>
          w.fade ? (
            <linearGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1={w.fade.x1} y1={w.fade.y1} x2={w.fade.x2} y2={w.fade.y2}>
              <stop offset="0" stopColor={w.fill} stopOpacity={w.fade.band ? 0 : 1} />
              {w.fade.band && <stop offset="0.3" stopColor={w.fill} stopOpacity="1" />}
              <stop offset="0.7" stopColor={w.fill} stopOpacity={w.fade.band ? 1 : 0.5} />
              <stop offset="1" stopColor={w.fill} stopOpacity="0" />
            </linearGradient>
          ) : null,
        )}
      </defs>
      <g filter={`url(#${id})`}>
        {art.washes.map((w, i) => {
          const paint = w.fade ? `url(#${id}-${i})` : w.fill;
          return (
            <g key={i} transform={`rotate(${w.rotate} 50 50)`}>
              <path d={w.d} fill={paint} fillOpacity={Math.min(0.85, w.opacity * boost)} />
              {/* Pigment gathers at the rim as it dries. */}
              <path d={w.d} fill="none" stroke={paint} strokeWidth={1.4} strokeOpacity={0.4} style={{ mixBlendMode: 'multiply' }} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** The diamond with the mood shapes painted inside it: the brand mark, and each song still its own print. */
function HybridArt({ genres, moods, seed, size }: { genres: string[]; moods: string[]; seed: string; size: 'sm' | 'md' | 'lg' }) {
  const art = trackArt(genres, moods, seed);
  const d = diamondArt(moods, seed);
  const blur = size === 'sm' ? 4 : size === 'lg' ? 30 : 14;
  const innerBlur = size === 'sm' ? 3 : size === 'lg' ? 18 : 9;
  const id = `hyb-${hashId(`${seed}|${genres.join(',')}|${moods.join(',')}|${size}`)}`;
  // The diamond is sized from the tile's shorter side, so it stays a true diamond on wide cards.
  const box = DIAMOND_BOX;
  return (
    <span aria-hidden className="absolute inset-0 block overflow-hidden" style={{ background: art.base, containerType: 'size' }}>
      {/* Outside: the genres, set back a little so the diamond leads. */}
      <span className="absolute block" style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px)` }} />
      <span className="absolute inset-0 block bg-black/25" />
      <span className="absolute inset-0 block opacity-[0.12] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
      {d ? (
        <span className="absolute inset-0 block" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.4))' }}>
          <span className="block overflow-hidden" style={{ ...box, background: art.base }}>
            {/* Inside: the same genre colour, lit up, with the moods' blend and shapes painted in. */}
            <span className="absolute block" style={{ inset: '-18%', backgroundImage: art.fields, filter: `blur(${blur}px) brightness(1.2) saturate(1.1)` }} />
            <span className="absolute block opacity-60" style={{ inset: '-15%', backgroundImage: d.inner, filter: `blur(${innerBlur}px)` }} />
            <MoodWashes art={art} id={id} size={size} boost={1.5} />
            <span className="absolute inset-0 block" style={{ backgroundImage: d.gloss }} />
            <span className="absolute inset-0 block opacity-[0.12] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
          </span>
        </span>
      ) : (
        // No moods yet: an empty pane of glass where they will go.
        <span className="block" style={{ ...box, background: 'rgba(255,255,255,0.07)' }} />
      )}
    </span>
  );
}
