import type { CSSProperties } from 'react';
import { DOT_GRADIENT, MARK_GRADIENT } from '@/lib/brand';

/** The Sonant mark: a tile of the muted colour wheel with a black diamond, as in the app icon. */
export default function SonantMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  const radius = (size * 11) / 48;
  // clip-path rather than overflow + border-radius: Safari lets blurred children leak past rounded corners.
  const tile: CSSProperties = { width: size, height: size, clipPath: `inset(0 round ${radius}px)` };
  const diamond = (size * 9.5) / 48;
  return (
    <span aria-hidden="true" className={`relative block shrink-0 ${className}`.trim()} style={tile}>
      {/* Blurred so the colours melt, scaled with the mark so it looks the same at every size. */}
      <span className="absolute block" style={{ inset: '-25%', background: MARK_GRADIENT, filter: `blur(${Math.max(0.6, size * 0.09).toFixed(1)}px)` }} />
      <span className="absolute block bg-[#0A0A0A]" style={{ inset: diamond, clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' }} />
    </span>
  );
}

/** The dot after "Sonant", painted with the mark's colours. */
export function SonantDot() {
  return (
    <span className="bg-clip-text text-transparent" style={{ backgroundImage: DOT_GRADIENT }}>
      .
    </span>
  );
}
