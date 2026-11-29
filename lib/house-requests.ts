import type { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Houses composers want on Sonant. Each composer's requests live on their
 * app_metadata, so the counts are always one request per person per house.
 */
export type HouseRequest = { name: string; at: string };

export const REQUEST_NAME_MAX = 60;
const PER_PERSON_MAX = 25;

/** "  marmoset music " and "Marmoset Music" count as the same house. */
export function requestKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function cleanRequestName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, REQUEST_NAME_MAX);
  return requestKey(name).length >= 2 ? name : null;
}

export function readHouseRequests(appMeta: unknown): HouseRequest[] {
  const raw = (appMeta as { houseRequests?: unknown } | null | undefined)?.houseRequests;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is HouseRequest => !!r && typeof r.name === 'string' && typeof r.at === 'string')
    .slice(0, PER_PERSON_MAX);
}

/** Adds a request unless this person already asked for that house. */
export function withHouseRequest(appMeta: Record<string, unknown> | undefined, name: string) {
  const list = readHouseRequests(appMeta);
  if (list.some((r) => requestKey(r.name) === requestKey(name))) return { meta: appMeta ?? {}, added: false };
  const next = [{ name, at: new Date().toISOString() }, ...list].slice(0, PER_PERSON_MAX);
  return { meta: { ...(appMeta ?? {}), houseRequests: next }, added: true };
}

export type RequestTally = { name: string; count: number; latest: string; people: { id: string; email: string }[] };

/** Every request, grouped by house, most wanted first. Admin only. */
export async function loadRequestTally(admin: AdminClient): Promise<RequestTally[]> {
  const groups = new Map<string, RequestTally>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error('House request tally failed', error);
      break;
    }
    for (const user of data.users) {
      for (const r of readHouseRequests(user.app_metadata)) {
        const key = requestKey(r.name);
        const g = groups.get(key) ?? { name: r.name, count: 0, latest: r.at, people: [] };
        g.count += 1;
        if (r.at > g.latest) g.latest = r.at;
        g.people.push({ id: user.id, email: user.email ?? '' });
        groups.set(key, g);
      }
    }
    if (data.users.length < 1000) break;
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest));
}

/**
 * Names to suggest as a composer types. Only names at least two people asked
 * for, so one person's typo or joke never shows up for anyone else.
 */
export async function loadRequestSuggestions(admin: AdminClient): Promise<string[]> {
  const tally = await loadRequestTally(admin);
  return tally.filter((t) => t.count >= 2).slice(0, 40).map((t) => t.name);
}
