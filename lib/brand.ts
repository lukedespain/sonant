/**
 * The Sonant mark: a pearl tile, white through soft greys with the faintest warm
 * and cool tints, with a diamond cut through it in the colour of the page.
 * On a white page it flips: a dark pearl tile with a white diamond.
 */
export const MARK_PEARL = ['#FFFFFF', '#E9E4F0', '#D8DEE6', '#F4EFE6', '#DCD6E4', '#FFFFFF'] as const;
export const MARK_PEARL_DARK = ['#1C1C1E', '#2A2730', '#232830', '#2E2A24', '#28252E', '#1C1C1E'] as const;

const sweep = (stops: readonly string[]) => `conic-gradient(from 200deg at 50% 50%, ${stops.join(', ')})`;

/** The tile on a dark page. */
export const MARK_GRADIENT = sweep(MARK_PEARL);
/** The tile on a white page. */
export const MARK_GRADIENT_DARK = sweep(MARK_PEARL_DARK);

/** For the dot in "Sonant.": a soft pearl grey. */
export const DOT_GRADIENT = 'linear-gradient(135deg, #F4EFE6, #C9CCD6, #9C98A6)';
