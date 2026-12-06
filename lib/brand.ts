/**
 * The Sonant mark's colours: a muted colour wheel, red round to purple, the same order the
 * genres take in track art. The tile sweeps through them; the diamond in the middle is black.
 */
export const MARK_WHEEL = ['#B55966', '#C17C53', '#C3A85E', '#509B82', '#5175B6', '#745BAD'] as const;

/** The tile: the wheel swept around the centre, starting so each point of the diamond sits in its own colour. */
export const MARK_GRADIENT = `conic-gradient(from 200deg at 50% 50%, ${[...MARK_WHEEL, MARK_WHEEL[0]].join(', ')})`;

/** For the dot in "Sonant.": a small piece of the same wheel. */
export const DOT_GRADIENT = `linear-gradient(135deg, ${MARK_WHEEL[1]}, ${MARK_WHEEL[3]}, ${MARK_WHEEL[4]}, ${MARK_WHEEL[5]})`;
