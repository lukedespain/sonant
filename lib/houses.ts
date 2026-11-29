import { CATALOG_PARTNERS, DEFAULT_CATALOG_PARTNER_ID, THOUGHT_COLLECTIVE_SITE, catalogPartnerFromBrief, type CatalogPartner } from '@/lib/partners';

/**
 * A music house or library with a space on Sonant. Sonant is the house every
 * composer starts in: practice briefs and the generator. The rest are real
 * houses composers can add.
 *
 * Kept in code for now. Move to a table once houses set themselves up.
 */
export type House = {
  slug: string;
  name: string;
  /** The catalog partner whose briefs belong to this house, if any. */
  partnerId: string | null;
  mark: 'sonant' | 'thought-collective';
  site: string | null;
  where: string;
  /** One line for cards. Two lines at most, so keep it under BLURB_MAX. */
  blurb: string;
  /** A short paragraph for the house page. */
  about: string;
  focus: string;
  /** everyone: every composer is in. open: add it yourself. request: the house approves you. */
  join: 'everyone' | 'open' | 'request';
  /** Typical days to hear back on a submission. Null when there is nothing to hear back on. */
  replyDays: number | null;
  /** What the house pays for. Decides how many requests and whether client projects. */
  plan: PlanId;
  /** Logins for the house's own team. They manage this house only. */
  staff: string[];
  /** What happens to an accepted track, in three short facts. */
  deal: { label: string; value: string }[];
};

export const BLURB_MAX = 56;

export type PlanId = 'free' | 'studio' | 'curated' | 'partner';

/** House plans. Prices live on the pricing page; these are the limits the site enforces. */
export const PLANS: Record<PlanId, { label: string; maxRequests: number | null; paidBriefs: boolean }> = {
  free: { label: 'Free', maxRequests: 3, paidBriefs: false },
  studio: { label: 'Studio', maxRequests: null, paidBriefs: true },
  curated: { label: 'Curated', maxRequests: null, paidBriefs: true },
  // Thought Collective, the first house: everything while terms are worked out.
  partner: { label: 'Founding partner', maxRequests: null, paidBriefs: true },
};

export const SONANT_HOUSE: House = {
  slug: 'sonant',
  name: 'Sonant',
  partnerId: null,
  mark: 'sonant',
  site: null,
  where: 'Everyone',
  blurb: 'Practice briefs and the generator. Everyone is in.',
  about:
    'Practice writing to spec before it counts. Generate a brief for any brand, film, or game scene, or pick one from the practice list. The tracks are yours to keep, release, or pitch.',
  focus: 'Practice',
  join: 'everyone',
  replyDays: null,
  plan: 'partner',
  staff: [],
  deal: [
    { label: 'Your tracks', value: 'Stay yours' },
    { label: 'Briefs', value: 'Generate as many as you like' },
    { label: 'Cost', value: 'Free' },
  ],
};

export const HOUSES: House[] = [
  SONANT_HOUSE,
  {
    slug: 'thoughtcollective',
    name: 'Thought Collective',
    partnerId: 'thought-collective',
    mark: 'thought-collective',
    site: THOUGHT_COLLECTIVE_SITE,
    where: 'London',
    blurb: 'Music for brands, built from what agencies ask for.',
    about:
      'A London music and sound company making music for brands, film, and TV. Their briefs come from what agencies and brands keep asking for, and accepted tracks get pitched to them directly.',
    focus: 'Brand, film, TV',
    join: 'open',
    replyDays: 7,
    plan: 'partner',
    // luke+tc@ is Luke's test login for seeing exactly what the house sees.
    staff: ['hello@wearethoughtcollective.com', 'luke+tc@sonant.ac'],
    deal: [
      { label: 'If accepted', value: 'Exclusive to their catalog' },
      { label: 'Sync fees', value: 'Split 50/50' },
      { label: 'Every track', value: 'Human-made, no AI' },
    ],
  },
];

export const HOUSE_BY_SLUG: Record<string, House> = Object.fromEntries(HOUSES.map((h) => [h.slug, h]));

/** Houses a composer can add, so everything except Sonant. */
export const JOINABLE_HOUSES = HOUSES.filter((h) => h.join !== 'everyone');

/** Sonant's space is the Practice page. Every other house has its own page. */
/** Houses the Sonant team can post requests and paid briefs for. */
export const POSTING_HOUSES = HOUSES.filter((h) => h.partnerId);

export function houseHref(house: Pick<House, 'slug' | 'join'>) {
  return house.join === 'everyone' ? '/practice' : `/${house.slug}`;
}

export function houseBySlug(slug: string | null | undefined): House | null {
  if (!slug) return null;
  return HOUSE_BY_SLUG[slug.toLowerCase()] ?? null;
}

export function houseForPartner(partner: CatalogPartner | null | undefined): House {
  if (!partner) return SONANT_HOUSE;
  return HOUSES.find((h) => h.partnerId === partner.id) ?? SONANT_HOUSE;
}

/** The house a catalog brief belongs to. Practice briefs belong to Sonant. */
export function houseForBrief(content: unknown, kind: 'catalog' | 'client' | 'community' = 'catalog'): House {
  if (kind === 'community') return SONANT_HOUSE;
  // Paid briefs name their house separately, so they never pick up catalog terms.
  const houseCatalogId = (content as { houseCatalogId?: unknown } | null)?.houseCatalogId;
  if (kind === 'client' && typeof houseCatalogId === 'string' && CATALOG_PARTNERS[houseCatalogId]) {
    return houseForPartner(CATALOG_PARTNERS[houseCatalogId]);
  }
  // Catalog briefs without a tag were written for the default catalog.
  const partner = catalogPartnerFromBrief(content) ?? CATALOG_PARTNERS[DEFAULT_CATALOG_PARTNER_ID];
  return houseForPartner(partner);
}

export function replyText(days: number | null): string | null {
  if (days === null) return null;
  if (days <= 1) return 'Replies within a day';
  if (days <= 7) return 'Replies within a week';
  if (days <= 14) return 'Replies within two weeks';
  return 'Replies within a month';
}

/* ---------- Membership, stored on the composer's app_metadata ---------- */

export type Membership = { status: 'joined' | 'pending'; at: string };

export function readMemberships(appMeta: unknown): Record<string, Membership> {
  const raw = (appMeta as { houses?: unknown } | null | undefined)?.houses;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Membership> = {};
  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    const m = value as Partial<Membership> | null;
    if (!houseBySlug(slug) || !m || (m.status !== 'joined' && m.status !== 'pending')) continue;
    out[slug] = { status: m.status, at: typeof m.at === 'string' ? m.at : '' };
  }
  return out;
}

/** Houses a composer hid: out of their requests list and alerts. */
export function readHiddenHouses(appMeta: unknown): string[] {
  const raw = (appMeta as { hiddenHouses?: unknown } | null | undefined)?.hiddenHouses;
  return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string' && !!houseBySlug(s)) : [];
}

/**
 * The house names a composer's requests list shows by default: the houses
 * they added, or every house when they have added none, minus hidden ones.
 */
export function defaultHouseNames(appMeta: unknown): string[] {
  const hidden = new Set(readHiddenHouses(appMeta));
  const added = joinedHouses(appMeta).filter((h) => h.join !== 'everyone');
  const base = added.length ? added : JOINABLE_HOUSES;
  return base.filter((h) => !hidden.has(h.slug)).map((h) => h.name);
}

/** Sonant first, then the houses this composer has added. */
export function joinedHouses(appMeta: unknown): House[] {
  const m = readMemberships(appMeta);
  return HOUSES.filter((h) => h.join === 'everyone' || m[h.slug]?.status === 'joined');
}
