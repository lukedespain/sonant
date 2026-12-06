import type { ReviewItem } from '@/lib/review-items';

/** Opens the house track panel from anywhere: a queue row, the roster, the catalog, or the player. */
export const OPEN_TRACK_EVENT = 'sonant:open-track';
export type OpenTrackDetail = { id: string; item?: ReviewItem };

/** Returns false when a panel took it, true when nothing on the page listens (a composer's page). */
export function openTrackPanel(id: string, item?: ReviewItem) {
  return window.dispatchEvent(new CustomEvent<OpenTrackDetail>(OPEN_TRACK_EVENT, { detail: { id, item }, cancelable: true }));
}
