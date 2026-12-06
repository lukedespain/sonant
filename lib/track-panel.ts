import type { ReviewItem } from '@/lib/review-items';

/** Opens the house track panel from anywhere: a queue row, the roster, the catalog, or the player. */
export const OPEN_TRACK_EVENT = 'sonant:open-track';
export type OpenTrackDetail = { id: string; item?: ReviewItem };

// Tracks a page already loaded, so the player can open one without waiting.
const seen = new Map<string, ReviewItem>();
export function rememberTrack(item: ReviewItem) {
  seen.set(item.id, item);
}

/** Returns false when a panel took it, true when nothing on the page listens (a composer's page). */
export function openTrackPanel(id: string, item?: ReviewItem) {
  if (item) seen.set(id, item);
  const known = item ?? seen.get(id);
  return window.dispatchEvent(new CustomEvent<OpenTrackDetail>(OPEN_TRACK_EVENT, { detail: { id, item: known }, cancelable: true }));
}
