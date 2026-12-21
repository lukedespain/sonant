'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { houseBySlug, readHiddenHouses, readMemberships } from '@/lib/houses';
import { cleanRequestName, withHouseRequest } from '@/lib/house-requests';
import { getOrCreateReferralCode, resolveReferrerId } from '@/lib/referral-codes';
import { cleanSource } from '@/lib/signup-source';
import { sendHouseInquiryEmail } from '@/lib/email';
import { siteUrl } from '@/lib/site-url';
import { isSiteAdmin } from '@/lib/admin';
import { staffHouseFor } from '@/lib/house-staff';
import { cleanHouseProfile, writeHouseProfile } from '@/lib/house-profile';

async function signedInUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Add a house to your list, or ask to join one that approves composers. */
export async function setHouseMembership(slug: string, join: boolean): Promise<{ error?: string; status?: 'joined' | 'pending' | null }> {
  const user = await signedInUser();
  if (!user) return { error: 'Sign in to add a house.' };
  const house = houseBySlug(slug);
  if (!house || house.join === 'everyone') return { error: 'That house is not on Sonant.' };

  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(user.id);
  const meta = (data.user?.app_metadata ?? {}) as Record<string, unknown>;
  const houses = { ...readMemberships(meta) };
  // Adding a house un-hides it.
  const hiddenHouses = readHiddenHouses(meta).filter((s) => !(join && s === house.slug));
  if (join) {
    houses[house.slug] = { status: house.join === 'request' ? 'pending' : 'joined', at: new Date().toISOString() };
  } else {
    delete houses[house.slug];
  }
  const { error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...meta, houses, hiddenHouses } });
  if (error) return { error: 'Could not save that. Try again.' };
  revalidatePath('/', 'layout');
  return { status: houses[house.slug]?.status ?? null };
}

/** Hide a house from your requests and alerts, or show it again. Hiding also removes it from your houses. */
export async function setHouseHidden(slug: string, hidden: boolean): Promise<{ error?: string }> {
  const user = await signedInUser();
  if (!user) return { error: 'Sign in first.' };
  const house = houseBySlug(slug);
  if (!house || house.join === 'everyone') return { error: 'That house is not on Sonant.' };

  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(user.id);
  const meta = (data.user?.app_metadata ?? {}) as Record<string, unknown>;
  const houses = { ...readMemberships(meta) };
  const set = new Set(readHiddenHouses(meta));
  if (hidden) {
    set.add(house.slug);
    delete houses[house.slug];
  } else {
    set.delete(house.slug);
  }
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...meta, houses, hiddenHouses: [...set] },
  });
  if (error) return { error: 'Could not save that. Try again.' };
  revalidatePath('/', 'layout');
  return {};
}

/** A composer asks for a house Sonant does not have yet. */
export async function requestHouse(rawName: string): Promise<{ error?: string; shareUrl?: string; name?: string }> {
  const user = await signedInUser();
  if (!user) return { error: 'Sign in to request a house.' };
  const name = cleanRequestName(rawName);
  if (!name) return { error: 'Type the name of the house or library.' };

  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(user.id);
  const { meta, added } = withHouseRequest(data.user?.app_metadata as Record<string, unknown> | undefined, name);
  if (added) {
    const { error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: meta });
    if (error) return { error: 'Could not save that. Try again.' };
  }

  // A link the composer can send to someone at that house.
  let shareUrl = `${siteUrl()}/for-houses?house=${encodeURIComponent(name)}`;
  try {
    const code = await getOrCreateReferralCode(admin, user.id, user.user_metadata?.referral_code);
    shareUrl += `&ref=${code}`;
  } catch (error) {
    console.error('Referral code for house share failed', error);
  }
  return { shareUrl, name };
}

/** A music house asks for a space. Goes to the Sonant inbox. */
export async function sendHouseInquiry(form: {
  houseName: string;
  contactName: string;
  email: string;
  website?: string;
  note?: string;
  ref?: string;
  /** Hidden field. People leave it empty; bots fill it in. */
  company?: string;
}): Promise<{ error?: string }> {
  if (form.company) return {};
  const houseName = form.houseName?.trim().slice(0, 120);
  const contactName = form.contactName?.trim().slice(0, 120);
  const email = form.email?.trim().slice(0, 200);
  if (!houseName || !contactName) return { error: 'Add your name and the name of your house.' };
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Add an email we can reply to.' };

  let referredBy: string | null = null;
  if (form.ref) {
    try {
      const admin = createAdminClient();
      const id = await resolveReferrerId(admin, form.ref);
      if (id) {
        const [{ data: profile }, { data: u }] = await Promise.all([
          admin.from('profiles').select('full_name').eq('id', id).maybeSingle(),
          admin.auth.admin.getUserById(id),
        ]);
        const fullName = (profile as { full_name?: string | null } | null)?.full_name?.trim();
        referredBy = [fullName, u.user?.email].filter(Boolean).join(' · ') || null;
      }
    } catch (error) {
      console.error('House inquiry referrer lookup failed', error);
    }
    // A plain tag, like ?ref=jay on a link someone shared for us.
    if (!referredBy) referredBy = cleanSource(form.ref);
  }

  const result = await sendHouseInquiryEmail({
    houseName,
    contactName,
    email,
    website: form.website?.trim().slice(0, 300),
    note: form.note?.trim().slice(0, 2000),
    referredBy,
  });
  return 'error' in result && result.error ? { error: 'That did not send. Email luke@sonant.ac instead.' } : {};
}

/** House staff (or a Sonant admin) update how their house shows to composers. */
export async function saveHouseProfile(slug: string, input: Record<string, unknown>): Promise<{ error?: string }> {
  const user = await signedInUser();
  const house = houseBySlug(slug);
  if (!user || !house || house.join === 'everyone') return { error: 'That house was not found.' };
  if (!isSiteAdmin(user) && staffHouseFor(user)?.slug !== house.slug) return { error: 'Only the team at this house can edit it.' };
  const cleaned = cleanHouseProfile(input);
  if ('error' in cleaned) return { error: cleaned.error };
  try {
    await writeHouseProfile(createAdminClient(), house.slug, cleaned.profile);
  } catch (error) {
    console.error('House profile save failed', error);
    return { error: 'Could not save. Try again.' };
  }
  revalidatePath('/', 'layout');
  return {};
}
