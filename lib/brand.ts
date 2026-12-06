/**
 * The Sonant mark: an orange tile blended with red-orange and yellow-orange, like album art,
 * with a diamond cut through it in the colour of the page (black on dark, white on white).
 */
export const MARK_ORANGES = ['#DA4A2E', '#EC6A30', '#F59A3E', '#F2B04C', '#EE7A33', '#E0532E'] as const;

/** The tile: the oranges swept around the centre, yellow-orange up top, red-orange low. */
export const MARK_GRADIENT = `conic-gradient(from 200deg at 50% 50%, ${[...MARK_ORANGES, MARK_ORANGES[0]].join(', ')})`;

/** For the dot in "Sonant.": the same oranges. */
export const DOT_GRADIENT = 'linear-gradient(135deg, #F59A3E, #EC6A30, #DA4A2E)';
