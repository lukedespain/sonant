import type { createAdminClient } from '@/lib/supabase/admin';
import { BLURB_MAX, type House } from '@/lib/houses';
import { freshDownload } from '@/lib/storage-fresh';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * What a house's own team can change about how it shows on Sonant. Stored in
 * storage per house and laid over the house defined in lib/houses.ts.
 */
export type HouseProfile = {
  blurb: string;
  about: string;
  site: string | null;
  where: string;
  focus: string;
  replyDays: number | null;
  updatedAt: string;
};

const BUCKET = 'community-tracks';
const key = (slug: string) => `_meta/house-profiles/${slug}.json`;

export async function readHouseProfile(admin: AdminClient, slug: string): Promise<HouseProfile | null> {
  const { data, error } = await freshDownload(BUCKET, key(slug));
  if (error || !data) return null;
  try {
    const parsed = JSON.parse(await data.text()) as HouseProfile;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function writeHouseProfile(admin: AdminClient, slug: string, profile: HouseProfile) {
  const { error } = await admin.storage.from(BUCKET).upload(key(slug), JSON.stringify(profile), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw new Error(error.message);
}

/** The house as composers see it: the code defaults with the house's own edits on top. */
export function applyProfile(house: House, profile: HouseProfile | null): House {
  if (!profile) return house;
  return {
    ...house,
    blurb: profile.blurb || house.blurb,
    about: profile.about || house.about,
    site: profile.site ?? house.site,
    where: profile.where || house.where,
    focus: profile.focus || house.focus,
    replyDays: profile.replyDays ?? house.replyDays,
  };
}

export async function withProfile(admin: AdminClient, house: House): Promise<House> {
  if (house.join === 'everyone') return house;
  return applyProfile(house, await readHouseProfile(admin, house.slug));
}

export async function withProfiles(admin: AdminClient, houses: House[]): Promise<House[]> {
  return Promise.all(houses.map((h) => withProfile(admin, h)));
}

/** Cleans what the profile form sends. Returns an error to show, or the profile to save. */
export function cleanHouseProfile(input: Record<string, unknown>): { error: string } | { profile: HouseProfile } {
  const text = (k: string, max: number) => String(input[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const blurb = text('blurb', BLURB_MAX);
  const about = String(input.about ?? '').trim().slice(0, 900);
  const where = text('where', 60);
  const focus = text('focus', 60);
  let site: string | null = text('site', 200) || null;
  if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
  if (site) {
    try {
      new URL(site);
    } catch {
      return { error: 'That website address does not look right.' };
    }
  }
  const days = Number(input.replyDays);
  const replyDays = Number.isFinite(days) && days > 0 ? Math.min(Math.round(days), 60) : null;
  if (!blurb) return { error: 'Add a short line about your house.' };
  if (about.length < 40) return { error: 'Write a few sentences about your house, at least 40 characters.' };
  return { profile: { blurb, about, site, where, focus, replyDays, updatedAt: new Date().toISOString() } };
}
